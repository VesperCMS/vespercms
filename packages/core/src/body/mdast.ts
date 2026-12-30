import type { Nodes, Root, RootContent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { directiveFromMarkdown, type ContainerDirective } from 'mdast-util-directive';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { mdxFromMarkdown } from 'mdast-util-mdx';
import { directive } from 'micromark-extension-directive';
import { gfm } from 'micromark-extension-gfm';
import { mdxjs } from 'micromark-extension-mdxjs';
import { readAsideOpening } from './aside-tag.ts';
import { scanTable } from './table.ts';
import { contentIndent, escapeRegExp, wholeBody } from './util.ts';
import type { BodyBlock, InlineChip } from './types.ts';

/*
 * Markdown and MDX bodies as blocks, parsed with micromark as Astro does
 * (GFM, plus the MDX extensions for .mdx). In MDX, JSX elements become tag
 * blocks (containers when laid out on their own lines), and inline JSX and
 * expressions inside a paragraph become chips.
 */

/**
 * Node types the writing view can show and write back faithfully. Anything
 * else makes the whole block a protected source block: flow expressions,
 * imports, raw HTML, footnotes, reference-style links and images, task list
 * items, and links or images with a title. Tables are blocks of their own.
 */
const WRITABLE_TYPES = new Set([
  'paragraph',
  'heading',
  'list',
  'listItem',
  'blockquote',
  'code',
  'thematicBreak',
  'text',
  'emphasis',
  'strong',
  'inlineCode',
  'link',
  'image',
  'break',
  'delete',
  // Inside a list or a quote, an aside is text there, as `:::` always was.
  'containerDirective',
]);

/** Inline MDX the writing view keeps as one chip each. */
const CHIP_TYPES = new Set(['mdxJsxTextElement', 'mdxTextExpression']);

function writable(node: Nodes): boolean {
  if (CHIP_TYPES.has(node.type)) return true;
  if (!WRITABLE_TYPES.has(node.type)) return false;
  if (node.type === 'listItem' && node.checked !== null && node.checked !== undefined) return false;
  if ((node.type === 'link' || node.type === 'image') && node.title) return false;
  return !('children' in node) || (node.children as Nodes[]).every(writable);
}

/**
 * Directives between `:::` lines alone. Starlight prints a stray `:word` or
 * `::word` as it's written, so those stay plain text.
 */
function directiveContainer(): ReturnType<typeof directive> {
  const { flow } = directive();
  const [container] = [flow?.[COLON] ?? []].flat();
  return container ? { flow: { [COLON]: container } } : {};
}

const COLON = 58;

export function parseMdast(body: string, mdx: boolean, asides = false): Root {
  return fromMarkdown(body, {
    extensions: [gfm(), ...(mdx ? [mdxjs()] : []), ...(asides ? [directiveContainer()] : [])],
    mdastExtensions: [
      gfmFromMarkdown(),
      ...(mdx ? [mdxFromMarkdown()] : []),
      ...(asides ? [directiveFromMarkdown()] : []),
    ],
  });
}

export function mdastBlocks(body: string, mdx: boolean, asides = false): BodyBlock[] {
  let tree: Root;
  try {
    tree = parseMdast(body, mdx, asides);
  } catch {
    // MDX that doesn't parse: the whole body is one protected source block.
    return wholeBody(body);
  }
  return blocksOf(tree.children, body);
}

function blocksOf(nodes: readonly RootContent[], body: string): BodyBlock[] {
  return nodes.flatMap((node): BodyBlock[] => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return [];
    if (node.type === 'mdxJsxFlowElement') return [elementBlock(node, start, end, body)];
    if (node.type === 'containerDirective') return [asideBlock(node, start, end, body)];
    if (node.type === 'table') return [tableBlock(node, start, end, body)];
    if (!writable(node)) return [{ start, end, kind: 'source', type: node.type }];
    const chips = chipsOf(node);
    return [
      { start, end, kind: 'markdown', type: node.type, ...(chips.length > 0 ? { chips } : {}) },
    ];
  });
}

function chipsOf(node: Nodes): InlineChip[] {
  if (CHIP_TYPES.has(node.type)) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return [];
    const name = node.type === 'mdxJsxTextElement' ? node.name : null;
    return [
      {
        start,
        end,
        kind: node.type === 'mdxJsxTextElement' ? 'component' : 'expression',
        ...(name ? { name } : {}),
      },
    ];
  }
  return 'children' in node ? (node.children as Nodes[]).flatMap(chipsOf) : [];
}

type Table = Extract<RootContent, { type: 'table' }>;

/**
 * A pipe table as a block the writing view edits cell by cell, when the
 * scanner's cells are exactly micromark's (each cell's content where its
 * children are) and every cell holds only inline Markdown the writing view
 * writes back. Otherwise it's kept as written.
 */
function tableBlock(node: Table, start: number, end: number, body: string): BodyBlock {
  const fallback: BodyBlock = { start, end, kind: 'source', type: 'table' };
  const table = scanTable(body, start, end, 'micromark');
  if (!table || node.children.length !== table.rows.length + 1) return fallback;
  if (table.align.some((a, i) => a !== (node.align?.[i] ?? null))) return fallback;
  const lines = [table.header, ...table.rows];
  for (const [r, row] of node.children.entries()) {
    const cells = lines[r]?.cells;
    if (!cells || row.children.length !== cells.length) return fallback;
    for (const [c, tableCell] of row.children.entries()) {
      const scanned = cells[c];
      if (!scanned || !tableCell.children.every(writable)) return fallback;
      const first = tableCell.children[0]?.position?.start.offset ?? scanned.contentStart;
      const last = tableCell.children.at(-1)?.position?.end.offset ?? scanned.contentStart;
      if (first !== scanned.contentStart || last !== scanned.contentEnd) return fallback;
      const chips = chipsOf(tableCell);
      if (chips.length > 0) scanned.chips = chips;
    }
  }
  return { start, end, kind: 'table', type: 'table', table };
}

type FlowElement = Extract<RootContent, { type: 'mdxJsxFlowElement' }>;

/**
 * A JSX element as a block. Fragments and elements whose opening can't be
 * located exactly are kept as written. An element with children gets them as
 * blocks when its opening ends its line and its closing starts its own.
 */
function elementBlock(node: FlowElement, start: number, end: number, body: string): BodyBlock {
  const fallback: BodyBlock = { start, end, kind: 'source', type: node.type };
  const { name } = node;
  if (!name) return fallback;
  const nameAt = body.indexOf(name, start);
  if (nameAt === -1 || body.slice(start + 1, nameAt).trim() !== '') return fallback;
  let cursor = nameAt + name.length;
  for (const attribute of node.attributes) {
    const attributeEnd = attribute.position?.end.offset;
    if (attributeEnd === undefined) return fallback;
    cursor = Math.max(cursor, attributeEnd);
  }
  while (/\s/.test(body[cursor] ?? '')) cursor++;
  if (body.startsWith('/>', cursor)) {
    const openEnd = cursor + 2;
    if (openEnd !== end) return fallback;
    return {
      start,
      end,
      kind: 'tag',
      type: node.type,
      tag: { syntax: 'mdx', name, openEnd, selfClosing: true },
    };
  }
  if (body[cursor] !== '>') return fallback;
  const openEnd = cursor + 1;
  const whole: BodyBlock = {
    start,
    end,
    kind: 'tag',
    type: node.type,
    tag: { syntax: 'mdx', name, openEnd, selfClosing: false },
  };

  const closeStart = body.lastIndexOf('</', end - 1);
  if (closeStart < openEnd) return whole;
  if (!new RegExp(`^</\\s*${escapeRegExp(name)}\\s*>$`).test(body.slice(closeStart, end))) {
    return whole;
  }
  // The opening ends its line, and the closing starts its own.
  const afterOpen = body.slice(
    openEnd,
    body.indexOf('\n', openEnd) === -1 ? end : body.indexOf('\n', openEnd),
  );
  const beforeClose = body.slice(body.lastIndexOf('\n', closeStart - 1) + 1, closeStart);
  if (
    afterOpen.trim() !== '' ||
    beforeClose.trim() !== '' ||
    !body.slice(openEnd, closeStart).includes('\n')
  ) {
    return whole;
  }
  const children = blocksOf(node.children, body);
  if (!covers(children, openEnd, closeStart, body)) return whole;
  return {
    ...whole,
    tag: {
      syntax: 'mdx',
      name,
      openEnd,
      selfClosing: false,
      closeStart,
      children,
      indent: contentIndent(body, openEnd, closeStart, children),
    },
  };
}

/** Whether the blocks are all there is between two offsets, whitespace aside. */
function covers(blocks: readonly BodyBlock[], from: number, to: number, body: string): boolean {
  let at = from;
  for (const block of blocks) {
    if (block.start < at || body.slice(at, block.start).trim() !== '') return false;
    at = block.end;
  }
  return body.slice(at, to).trim() === '';
}

/**
 * An aside as a container. One of a name the site doesn't draw, or with no
 * closing line of its own, is kept as written.
 */
function asideBlock(node: ContainerDirective, start: number, end: number, body: string): BodyBlock {
  const fallback: BodyBlock = { start, end, kind: 'source', type: node.type };
  const lineEnd = body.indexOf('\n', start);
  if (lineEnd === -1 || lineEnd >= end) return fallback;
  const openEnd = body[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd;
  const opening = readAsideOpening(body.slice(start, openEnd));
  if (opening?.type !== node.name) return fallback;
  const lastLine = body.lastIndexOf('\n', end - 1) + 1;
  const fence = /^[ \t]*(:+)[ \t]*$/.exec(body.slice(lastLine, end));
  const closeStart = end - (body.slice(lastLine, end).trimStart().length || 0);
  if (!fence?.[1] || fence[1].length < opening.colons.length || lastLine <= start) return fallback;
  const [first] = node.children;
  const labelled = first?.type === 'paragraph' && first.data?.directiveLabel === true;
  const children = blocksOf(labelled ? node.children.slice(1) : node.children, body);
  if (!covers(children, openEnd, closeStart, body)) return fallback;
  return {
    start,
    end,
    kind: 'tag',
    type: node.type,
    tag: {
      syntax: 'aside',
      name: 'aside',
      openEnd,
      selfClosing: false,
      closeStart,
      children,
      indent: contentIndent(body, openEnd, closeStart, children),
    },
  };
}
