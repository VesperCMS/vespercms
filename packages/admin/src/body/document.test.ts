// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { Markdown, type MarkdownManager } from '@tiptap/markdown';
import { DOMParser } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { LineBreak } from './hard-break.ts';
import { PLAIN_BLOCKS } from './plain-blocks.ts';
import { assembleBody, type BodyFormat } from '@vespercms/core';
import { afterEach, describe, expect, it } from 'vitest';
import { playgroundManifest } from '../test/helpers.tsx';
import { catalogOf } from './catalog.ts';
import { insertBlock, newNode } from './commands.ts';
import { bodyItems, buildDocument, snapshot } from './document.ts';
import {
  BlockIndex,
  SourceBlock,
  VesperCard,
  VesperInline,
  VesperTable,
  containerTypes,
} from './nodes.ts';

const BODY =
  [
    'An *intro* with __strong__ text and a [link](/about).',
    '* first\n* second',
    'Setext heading\n==============',
    '<div class="note">Raw HTML</div>',
    '| a | b |\n|---|---|\n| 1 | 2 |',
    '```js\nconst x  =  1;\n```',
    'Last paragraph.',
  ].join('\n\n') + '\n';

let editor: Editor | undefined;
afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

/** The body in an editor with the studio's nodes (no React views), and its save. */
export function open(body: string, format: BodyFormat = 'md', asides = false) {
  const catalog = catalogOf(playgroundManifest, format, asides);
  const containers = containerTypes(catalog);
  editor = new Editor({
    extensions: [
      StarterKit.configure({
        underline: false,
        trailingNode: false,
        hardBreak: false,
        listItem: false,
        blockquote: false,
      }),
      LineBreak,
      ...PLAIN_BLOCKS,
      Image.configure({ inline: true }),
      Markdown,
      BlockIndex,
      SourceBlock,
      VesperCard,
      VesperInline,
      VesperTable,
      ...containers.extensions,
    ],
  });
  const markdown = editor.markdown as MarkdownManager;
  const built = buildDocument(body, {
    format,
    markdown,
    catalog,
    containers,
    asides,
    ...(playgroundManifest.markdoc ? { markdoc: playgroundManifest.markdoc.options } : {}),
  });
  editor.commands.setContent(built.doc, { emitUpdate: false });
  const initial = snapshot(editor.getJSON(), containers);
  const save = () =>
    assembleBody(
      built.parsed,
      bodyItems(editor?.getJSON() ?? {}, initial, {
        markdown,
        containers,
        parsed: built.parsed,
        format,
        ...(playgroundManifest.markdoc ? { markdoc: playgroundManifest.markdoc.options } : {}),
      }),
    );
  return { built, save, editor, containers };
}

/** The position of the first node of `type` whose attributes match. */
function find(
  e: Editor,
  type: string,
  match: (attrs: Record<string, unknown>) => boolean = () => true,
) {
  let found = -1;
  e.state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (node.type.name.startsWith(type) && match(node.attrs)) found = pos;
    return true;
  });
  if (found === -1) throw new Error(`no ${type}`);
  return found;
}

describe('the body document', () => {
  it('makes Markdown blocks editable and protects what the writing view can’t show', () => {
    const { built } = open(BODY);
    expect(built.doc.content?.map((n) => n.type)).toEqual([
      'paragraph',
      'bulletList',
      'heading',
      'sourceBlock',
      'vesperTable',
      'codeBlock',
      'paragraph',
    ]);
  });

  it('keeps a picture on its own line in a paragraph, so text can go beside it', () => {
    const body = '![A pier](./pier.jpg)\n\n- ![](./boat.jpg)\n- two\n\n> ![](./gull.jpg)\n';
    const { built, save, editor: e } = open(body);
    expect(built.doc.content?.map((n) => n.type)).toEqual([
      'paragraph',
      'bulletList',
      'blockquote',
    ]);
    e.state.doc.check();
    expect(save()).toBe(body);
    const pier = find(e, 'image', ({ src }) => src === './pier.jpg');
    e.commands.insertContentAt(pier + 1, ' At dawn.');
    expect(save()).toBe(body.replace('pier.jpg)', 'pier.jpg) At dawn.'));
  });

  it('writes back every byte when nothing changed', () => {
    const { save } = open(BODY);
    expect(save()).toBe(BODY);
  });

  it('rewrites only the edited block', () => {
    const { save, editor: e } = open(BODY);
    // Type at the end of the last paragraph.
    const end = e.state.doc.content.size - 1;
    e.chain().setTextSelection(end).insertContent(' Edited.').run();
    expect(save()).toBe(BODY.replace('Last paragraph.', 'Last paragraph. Edited.'));
  });

  it('keeps an edited block’s neighbours and their spacing exactly', () => {
    const { save, editor: e } = open(BODY);
    // Bold the word "intro" in the first paragraph, which is in a mixed style.
    e.chain().setTextSelection({ from: 5, to: 10 }).toggleBold().run();
    const saved = save();
    const [first, ...rest] = saved.split('\n\n');
    expect(first).not.toBe('An *intro* with __strong__ text and a [link](/about).');
    expect(rest.join('\n\n')).toBe(BODY.split('\n\n').slice(1).join('\n\n'));
  });

  it('adds new paragraphs with a blank line before them', () => {
    const { save, editor: e } = open('One.\n');
    e.chain()
      .setTextSelection(e.state.doc.content.size - 1)
      .splitBlock()
      .insertContent('Two.')
      .run();
    expect(save()).toBe('One.\n\nTwo.\n');
  });

  it('saves a protected block’s text as edited, and only that', () => {
    const { save, editor: e } = open(BODY);
    const pos = find(e, 'sourceBlock');
    e.view.dispatch(
      e.state.tr.setNodeMarkup(pos, undefined, {
        ...e.state.doc.nodeAt(pos)?.attrs,
        text: '<div class="note">Edited HTML</div>',
      }),
    );
    expect(save()).toBe(BODY.replace('Raw HTML', 'Edited HTML'));
  });
});

const DOC =
  [
    '{% $product.name %} builds its editor. {% .lead %}',
    '{% if $product.beta %}\nThis is a beta.\n{% else /%}\nStable.\n{% /if %}',
    'The {% abbr title="content management system" %}CMS{% /abbr %} appears.',
    '{% callout type="tip" title="Before you start" %}\nYou’ll need:\n\n- Astro 6 or 7\n- a collection\n{% /callout %}',
    '{% youtube id="VsprDemo001" title="A tour" /%}',
    '{% partial file="_support-hours.mdoc" /%}',
    '{% gallery /%}',
  ].join('\n\n') + '\n';

describe('line breaks', () => {
  /** The end of the paragraph whose text contains `words`. */
  const endOf = (e: Editor, words: string) => {
    let end = -1;
    e.state.doc.descendants((node, pos) => {
      if (node.type.name === 'paragraph' && node.textContent.includes(words))
        end = pos + node.nodeSize - 1;
    });
    return end;
  };

  it('edits a paragraph with two breaks in a row, and writes each as a backslash', () => {
    // A blank line inside a paragraph, as Sanity's text had: two breaks.
    const body = 'Kids 5 and under FREE\\\n\\\nTickets don’t include rides.\n';
    for (const format of ['md', 'mdoc'] as const) {
      const { save, editor: e } = open(body, format);
      expect(e.getJSON().content[0]?.type).toBe('paragraph');
      expect(save()).toBe(body);
      e.chain().setTextSelection(endOf(e, 'rides')).insertContent(' Or food.').run();
      expect(save()).toBe(body.replace('rides.', 'rides. Or food.'));
    }
  });

  it('keeps a wrapped paragraph’s newlines when what’s typed is read back from the page', () => {
    const body = 'Wrapped at eighty\ncolumns, as docs are.\n';
    const { editor: e } = open(body, 'md');
    // As ProseMirror reads a change to the page (its readDOMChange).
    const read = (parser: DOMParser | undefined) =>
      parser?.parse(e.view.dom, { preserveWhitespace: true }).firstChild;
    const parser = e.view.someProp('domParser');
    expect(read(parser)?.childCount).toBe(1);
    expect(read(parser)?.textContent).toBe(body.trimEnd());
    // What it would do by itself: a break nobody typed.
    expect(read(DOMParser.fromSchema(e.schema))?.child(1).type.name).toBe('hardBreak');
  });

  it('writes a new break as a backslash, and drops one at the very end', () => {
    const { save, editor: e } = open('Address\n', 'md');
    e.chain().setTextSelection(endOf(e, 'Address')).setHardBreak().insertContent('Abingdon').run();
    expect(save()).toBe('Address\\\nAbingdon\n');
    e.chain().setTextSelection(endOf(e, 'Abingdon')).setHardBreak().run();
    expect(save()).toBe('Address\\\nAbingdon\n');
  });
});

describe('Markdoc blocks', () => {
  it('shows tags as containers, cards and chips, and unknown tags as protected blocks', () => {
    const { built } = open(DOC, 'mdoc');
    const types = (built.doc.content ?? []).map((n) =>
      n.type?.replace(/^vesperTag\d+_/, 'container:'),
    );
    expect(types).toEqual([
      'paragraph',
      'container:if',
      'paragraph',
      'container:callout',
      'vesperCard',
      'vesperCard',
      'sourceBlock',
    ]);
    const callout = built.doc.content?.[3];
    expect(callout?.attrs).toMatchObject({
      open: '{% callout type="tip" title="Before you start" %}',
      close: '{% /callout %}',
    });
    expect(callout?.content?.map((n) => n.type)).toEqual(['paragraph', 'bulletList']);
    const chips = built.doc.content?.[0]?.content?.filter((n) => n.type === 'vesperInline');
    expect(chips?.map((c) => c.attrs?.source as unknown)).toEqual([
      '{% $product.name %}',
      '{% .lead %}',
    ]);
  });

  it('writes back every byte when nothing changed', () => {
    expect(open(DOC, 'mdoc').save()).toBe(DOC);
  });

  it('editing text inside a callout rewrites only that paragraph', () => {
    const { save, editor: e } = open(DOC, 'mdoc');
    const callout = find(e, 'vesperTag', (a) => a.name === 'callout');
    // Inside the callout's first paragraph, at its end.
    const paragraph = e.state.doc.nodeAt(callout)?.firstChild;
    e.chain()
      .setTextSelection(callout + 1 + (paragraph?.nodeSize ?? 0) - 1)
      .insertContent(' Bring water.')
      .run();
    expect(save()).toBe(DOC.replace('You’ll need:', 'You’ll need: Bring water.'));
  });

  it('changing an attribute rewrites only the opening tag', () => {
    const { save, editor: e } = open(DOC, 'mdoc');
    const pos = find(e, 'vesperTag', (a) => a.name === 'callout');
    const attrs = e.state.doc.nodeAt(pos)?.attrs;
    e.view.dispatch(
      e.state.tr.setNodeMarkup(pos, undefined, {
        ...attrs,
        open: '{% callout type="warning" title="Before you start" %}',
      }),
    );
    expect(save()).toBe(DOC.replace('type="tip"', 'type="warning"'));
  });

  it('changing an inline tag changes only that tag, even beside Markdown the editor would restyle', () => {
    const body = 'A __strong__ word and the {% abbr title="x" %}CMS{% /abbr %}  \nhere.\n';
    const { save, editor: e } = open(body, 'mdoc');
    const pos = find(e, 'vesperInline');
    e.view.dispatch(
      e.state.tr.setNodeMarkup(pos, undefined, {
        source: '{% abbr title="content system" %}CMS{% /abbr %}',
      }),
    );
    expect(save()).toBe(body.replace('title="x"', 'title="content system"'));
  });

  it('typing next to a chip keeps the chip’s bytes', () => {
    const { save, editor: e } = open(DOC, 'mdoc');
    // The end of the abbr paragraph: after "appears."
    let end = -1;
    e.state.doc.descendants((node, pos) => {
      if (node.type.name === 'paragraph' && node.textContent.includes('appears'))
        end = pos + node.nodeSize - 1;
      return true;
    });
    e.chain().setTextSelection(end).insertContent(' Really.').run();
    expect(save()).toBe(DOC.replace('{% /abbr %} appears.', '{% /abbr %} appears. Really.'));
  });

  it('keeps variables, conditions and annotations byte for byte when their neighbours change', () => {
    const { save, editor: e } = open(DOC, 'mdoc');
    // Edit the text inside the if (a child of a protected-opening container).
    let end = -1;
    e.state.doc.descendants((node, pos) => {
      if (node.type.name === 'paragraph' && node.textContent === 'This is a beta.')
        end = pos + node.nodeSize - 1;
      return true;
    });
    e.chain().setTextSelection(end).insertContent(' Expect bugs.').run();
    // And the first paragraph's plain text, between two chips.
    e.chain().setTextSelection(3).insertContent('!').run();
    const saved = save();
    expect(saved).toContain('{% if $product.beta %}\nThis is a beta. Expect bugs.\n{% else /%}');
    expect(saved).toContain('{% .lead %}');
    expect(saved.startsWith('{% $product.name %}')).toBe(true);
  });

  it('moves and removes whole tags, and their neighbours keep their spacing', () => {
    const { save, editor: e } = open(DOC, 'mdoc');
    const youtube = find(e, 'vesperCard', (a) => a.name === 'youtube');
    const node = e.state.doc.nodeAt(youtube);
    if (!node) throw new Error('no node');
    e.view.dispatch(e.state.tr.delete(youtube, youtube + node.nodeSize));
    expect(save()).toBe(DOC.replace('{% youtube id="VsprDemo001" title="A tour" /%}\n\n', ''));
  });

  it('writes a new tag in house style', () => {
    const { save, editor: e } = open('Intro.\n', 'mdoc');
    e.chain()
      .setTextSelection(e.state.doc.content.size)
      .insertContent({
        type: 'vesperCard',
        attrs: { syntax: 'markdoc', name: 'youtube', source: '{% youtube id="abc" title="T" /%}' },
      })
      .run();
    expect(save()).toBe('Intro.\n\n{% youtube id="abc" title="T" /%}\n');
  });
});

describe('MDX blocks', () => {
  const MDX =
    [
      "import Gallery from '../../components/Gallery.astro';",
      'Campus is busiest on weekday afternoons.',
      '<Callout type="tip" title="Visiting?">\n  Tours leave the welcome center every weekday at 10 and 2.\n</Callout>',
      "<Gallery caption=\"A year\" items={['a', 'b']} />",
    ].join('\n\n') + '\n';

  it('shows declared components as blocks and undeclared ones as protected blocks', () => {
    const { built, save } = open(MDX, 'mdx');
    expect(
      (built.doc.content ?? []).map((n) => n.type?.replace(/^vesperTag\d+_/, 'container:')),
    ).toEqual(['sourceBlock', 'paragraph', 'container:Callout', 'sourceBlock']);
    expect(save()).toBe(MDX);
  });

  it('keeps the indentation of a component’s children when one is edited', () => {
    const { save, editor: e } = open(MDX, 'mdx');
    let end = -1;
    e.state.doc.descendants((node, pos) => {
      if (node.type.name === 'paragraph' && node.textContent.startsWith('Tours'))
        end = pos + node.nodeSize - 1;
      return true;
    });
    e.chain().setTextSelection(end).insertContent(' Book ahead.').run();
    expect(save()).toBe(MDX.replace('at 10 and 2.', 'at 10 and 2. Book ahead.'));
  });
});

describe('asides', () => {
  const BODY = 'Before.\n\n:::tip[Did *you* know?]\nSome __text__.\n:::\n\nAfter.\n';

  it('open as frames, and save only what changed inside', () => {
    const { built, save, editor: e } = open(BODY, 'md', true);
    expect(built.doc.content?.[1]?.attrs).toMatchObject({ syntax: 'aside', close: ':::' });
    expect(save()).toBe(BODY);
    e.commands.insertContentAt(find(e, 'paragraph', (a) => a.vesperBlock === '1.0') + 1, 'Now. ');
    expect(save()).toBe(BODY.replace('Some __text__', 'Now. Some **text**'));
  });

  it('get more colons when an aside goes inside, or a line that would close them', () => {
    const { save, editor: e, containers } = open(BODY, 'md', true);
    const kind = catalogOf(playgroundManifest, 'md', true).find('aside', 'aside');
    if (!kind) throw new Error('no asides');
    const inside = find(e, 'paragraph', (a) => a.vesperBlock === '1.0');
    e.commands.insertContentAt(inside, newNode(kind, 'container', containers, { type: 'danger' }));
    expect(save()).toBe(
      BODY.replace(
        ':::tip[Did *you* know?]\nSome __text__.\n:::',
        '::::tip[Did *you* know?]\n:::danger\n:::\n\nSome __text__.\n::::',
      ),
    );
  });
});

describe('a block inserted in a list or a quote', () => {
  const kind = catalogOf(playgroundManifest, 'mdoc').find('markdoc', 'callout');
  if (!kind) throw new Error('no callout');

  it.each([
    ['a list', '- one\n  - deep\n- two\n', 'deep'],
    ['a quote', '> one\n>\n> two\n', 'one'],
  ])('goes after the whole of %s, which is kept as written', (_, body, word) => {
    const { save, editor: e, containers } = open(body, 'mdoc');
    let at = 0;
    e.state.doc.descendants((node, pos) => {
      if (node.text === word) at = pos + 1;
    });
    e.commands.setTextSelection(at);
    expect(insertBlock(e, kind, 'container', containers)).not.toBeNull();
    e.commands.insertContent('In the box');
    expect(save()).toBe(`${body}\n{% callout %}\nIn the box\n{% /callout %}\n`);
  });

  it('is never let inside one, where saving would lose it', () => {
    const { editor: e, containers } = open('- one\n', 'mdoc');
    const { listItem } = e.schema.nodes;
    const frame = e.schema.nodeFromJSON(newNode(kind, 'container', containers));
    expect(listItem?.contentMatch.matchType(frame.type)).toBeFalsy();
    expect(e.state.doc.nodeAt(1)?.canReplaceWith(1, 1, frame.type)).toBe(false);
  });
});
