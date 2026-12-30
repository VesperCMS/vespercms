/*
 * The opening line of an aside, a note or tip box as Starlight writes them:
 * `:::tip[Did you know?]{icon="star"}`. Three colons or more, its kind, a
 * title in brackets and attributes in braces, both optional. As with tags,
 * an edit changes the part it's about and keeps the rest.
 */

/** The kinds of aside Starlight draws. Any other name between colons isn't one. */
export const ASIDE_KINDS = ['note', 'tip', 'caution', 'danger'] as const;

export type AsideOpening = {
  /** The run of colons; the closing line has at least as many. */
  colons: string;
  type: string;
  /** The title as Markdown, without escapes on its brackets. Empty when there's none. */
  title: string;
  /** `{…}` as written, or empty. */
  attributes: string;
};

/** An aside's opening line, or null when it isn't one. */
export function readAsideOpening(line: string): AsideOpening | null {
  const start = /^(:{3,})([A-Za-z][\w-]*)/.exec(line);
  if (!start || !(ASIDE_KINDS as readonly string[]).includes(start[2] ?? '')) return null;
  const [whole, colons = '', type = ''] = start;
  let rest = line.slice(whole.length);
  let title = '';
  if (rest.startsWith('[')) {
    const end = labelEnd(rest);
    if (end === null) return null;
    title = rest.slice(1, end).replace(/\\([[\]])/g, '$1');
    rest = rest.slice(end + 1);
  }
  const attributes = rest.trimEnd();
  if (attributes !== '' && !/^\{[^\n]*\}$/.test(attributes)) return null;
  return { colons, type, title, attributes };
}

/** Where the bracket that closes the one at 0 is: brackets inside balance, or are escaped. */
function labelEnd(text: string): number | null {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') return null;
    if (c === '\\') i++;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return i;
  }
  return null;
}

/** A new aside's opening line. */
export function asideOpening(attributes: Readonly<Record<string, unknown>>): string {
  const type = typeof attributes.type === 'string' ? attributes.type : ASIDE_KINDS[0];
  return `:::${type}${label(typeof attributes.title === 'string' ? attributes.title : '')}`;
}

export const ASIDE_CLOSING = ':::';

function label(title: string): string {
  if (title.trim() === '') return '';
  const written = `[${title}]`;
  return labelEnd(written) === written.length - 1
    ? written
    : `[${title.replace(/[[\]]/g, (bracket) => `\\${bracket}`)}]`;
}

/**
 * Changes an opening line's `type` or `title` and nothing else, as
 * `editMarkdocTag` does a tag's attributes. Null when the result wouldn't
 * read back as meant.
 */
export function editAsideOpening(
  text: string,
  changes: readonly (readonly [string, unknown])[],
): string | null {
  let out = text;
  for (const [key, value] of changes) {
    const now = readAsideOpening(out);
    if (!now) return null;
    const written = typeof value === 'string' ? value : '';
    const nameEnd = now.colons.length + now.type.length;
    if (key === 'type') out = now.colons + written + out.slice(nameEnd);
    else if (key === 'title') {
      const labelled = out[nameEnd] === '[' ? (labelEnd(out.slice(nameEnd)) ?? 0) + 1 : 0;
      out = out.slice(0, nameEnd) + label(written) + out.slice(nameEnd + labelled);
    } else return null;
    const after = readAsideOpening(out);
    const meant = key === 'title' && written.trim() === '' ? '' : written;
    if (after?.[key] !== meant) return null;
  }
  return out;
}

/** The longest line of nothing but colons, which would close an aside around it. MDX lets it be indented further. */
export function longestAsideFence(text: string, mdx = false): number {
  let longest = 0;
  const lines = mdx ? /^[ \t]*(:{3,})[ \t]*$/gm : /^ {0,3}(:{3,})[ \t]*$/gm;
  for (const [, colons = ''] of text.matchAll(lines)) longest = Math.max(longest, colons.length);
  return longest;
}

/** An aside's opening and closing with enough colons that nothing inside closes it. */
export function widenAside(
  open: string,
  close: string,
  inside: number,
): { open: string; close: string } {
  const colons = /^:*/.exec(open)?.[0].length ?? 0;
  if (inside < colons) return { open, close };
  const fence = ':'.repeat(inside + 1);
  return { open: open.replace(/^:+/, fence), close: close.replace(/:+/, fence) };
}
