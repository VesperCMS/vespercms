import { fieldChildren } from './schema/variants.ts';
import type { FieldModel } from './field-model.ts';

/*
 * Links to another collection's entries inside a line of text, written the
 * way the site's own code reads them: `[[affiliate:whisk|a small whisk]]`.
 * The site says how (`saveAs`), Vesper finds, writes and renames them, and
 * the studio shows each by name (DECISIONS.md, "Text can link to another
 * collection's entries, in the site's own shorthand").
 */

/** One kind of link a Markdown field takes (`fields.markdown({ links })`). */
export type InlineLink = {
  /** The collection whose entries it offers. */
  collection: string;
  /**
   * How a link is written: `{id}` is the entry's ID, and `{text}`, where the
   * site allows other words than the entry's own, those words. What stands
   * between the two goes when there are none: `[[affiliate:{id}|{text}]]`
   * is then `[[affiliate:whisk]]`.
   */
  saveAs: string;
  /** What the studio calls one, "Affiliate link". Without it, the collection's name for an entry. */
  label?: string;
  /** The entry's top-level field with the words a link shows without its own. Without it, its title. */
  text?: string;
};

/** A link found in text. Offsets are the text's own. */
export type FoundLink = {
  start: number;
  end: number;
  link: InlineLink;
  id: string;
  /** The link's own words; absent when the entry's stand in. */
  text?: string;
};

type Format = {
  pattern: RegExp;
  /** Which group holds which. */
  textFirst: boolean;
  /** The character the words can't hold, since it would end them. */
  stop: string;
  write: (id: string, text: string | undefined) => string;
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const classOf = (...chars: string[]) =>
  chars.map((c) => escape(c).replace(/[-^]/g, '\\$&')).join('');

const formats = new Map<string, Format | string>();

/** Why a format can't be used, or null. */
export function linkFormatProblem(saveAs: string): string | null {
  const format = formatOf(saveAs);
  return typeof format === 'string' ? format : null;
}

function formatOf(saveAs: string): Format | string {
  let format = formats.get(saveAs);
  if (format === undefined) {
    format = readFormat(saveAs);
    formats.set(saveAs, format);
  }
  return format;
}

function readFormat(saveAs: string): Format | string {
  if (/[\r\n]/.test(saveAs)) return 'it must be on one line';
  const parts = saveAs.split(/(\{id\}|\{text\})/);
  const ids = parts.filter((part) => part === '{id}').length;
  const texts = parts.filter((part) => part === '{text}').length;
  if (ids !== 1) return 'it needs {id} once';
  if (texts > 1) return 'it can have {text} only once';
  const before = parts[0] ?? '';
  const after = parts.at(-1) ?? '';
  // Without something on both sides, ordinary words would read as links.
  if (!before.trim() || !after.trim())
    return 'it needs characters of its own before and after, such as [[person:{id}]]';
  if (texts === 0) {
    return {
      pattern: new RegExp(
        `${escape(before)}([^\\s${classOf(after.charAt(0))}]+)${escape(after)}`,
        'g',
      ),
      textFirst: false,
      stop: '',
      write: (id) => before + id + after,
    };
  }
  const between = parts[2] ?? '';
  if (!between) return 'it needs something between {id} and {text}';
  const textFirst = parts[1] === '{text}';
  const words = (stop: string) => `([^\\r\\n${classOf(stop)}]+)`;
  if (textFirst) {
    const stop = between.charAt(0);
    return {
      pattern: new RegExp(
        `${escape(before)}${words(stop)}${escape(between)}([^\\s${classOf(after.charAt(0))}]+)${escape(after)}`,
        'g',
      ),
      textFirst,
      stop,
      write: (id, text) => before + (text ?? id) + between + id + after,
    };
  }
  const stop = after.charAt(0);
  return {
    pattern: new RegExp(
      `${escape(before)}([^\\s${classOf(between.charAt(0), stop)}]+)(?:${escape(between)}${words(stop)})?${escape(after)}`,
      'g',
    ),
    textFirst,
    stop,
    write: (id, text) => before + id + (text === undefined ? '' : between + text) + after,
  };
}

/** The links a field takes, from its `links` option. Ones with a format that can't be used are left out. */
export function linksOf(field: FieldModel | undefined): InlineLink[] {
  const links = field?.widget === 'markdown' ? field.widgetOptions?.links : undefined;
  return Array.isArray(links) ? links.filter(isInlineLink) : [];
}

function isInlineLink(value: unknown): value is InlineLink {
  if (typeof value !== 'object' || value === null) return false;
  const { collection, saveAs } = value as Partial<InlineLink>;
  return (
    typeof collection === 'string' &&
    typeof saveAs === 'string' &&
    linkFormatProblem(saveAs) === null
  );
}

/** Every link in a text, in order. Where two formats would overlap, the first one wins. */
export function findLinks(text: string, links: readonly InlineLink[]): FoundLink[] {
  const found: FoundLink[] = [];
  for (const link of links) {
    const format = formatOf(link.saveAs);
    if (typeof format === 'string') continue;
    for (const match of text.matchAll(format.pattern)) {
      const id = match[format.textFirst ? 2 : 1] ?? '';
      const words = match[format.textFirst ? 1 : 2];
      found.push({
        start: match.index,
        end: match.index + match[0].length,
        link,
        id,
        ...(words === undefined ? {} : { text: words }),
      });
    }
  }
  found.sort((a, b) => a.start - b.start);
  let end = 0;
  return found.filter((one) => {
    if (one.start < end) return false;
    end = one.end;
    return true;
  });
}

/**
 * A link as the file holds it. Words that would end it early lose those
 * characters, and words alone that say nothing are left out.
 * Null when the result wouldn't read back as this link: an ID the format can't hold.
 */
export function writeLink(link: InlineLink, id: string, text?: string): string | null {
  const format = formatOf(link.saveAs);
  if (typeof format === 'string') return null;
  const words = text
    ?.replace(/\s+/g, ' ')
    .split('')
    .filter((c) => c !== format.stop)
    .join('')
    .trim();
  const written = format.write(id, words ? words : undefined);
  const [read] = findLinks(written, [link]);
  return read && read.start === 0 && read.end === written.length && read.id === id ? written : null;
}

/** Whether a link's format has room for words of its own. */
export function takesWords(link: InlineLink): boolean {
  return link.saveAs.includes('{text}');
}

/** Text with each link replaced by words: its own, or what `nameOf` calls its entry. */
export function linksAsWords(
  text: string,
  links: readonly InlineLink[],
  nameOf: (link: InlineLink, id: string) => string = (_, id) => id,
): string {
  let out = '';
  let at = 0;
  for (const one of findLinks(text, links)) {
    out += text.slice(at, one.start) + (one.text ?? nameOf(one.link, one.id));
    at = one.end;
  }
  return out + text.slice(at);
}

/** Text whose links to renamed entries have the new IDs, and how many changed. */
export function renameLinks(
  text: string,
  links: readonly InlineLink[],
  ids: ReadonlyMap<string, ReadonlyMap<string, string>>,
): { text: string; count: number } {
  let out = '';
  let at = 0;
  let count = 0;
  for (const one of findLinks(text, links)) {
    const next = ids.get(one.link.collection)?.get(one.id);
    const written = next === undefined ? null : writeLink(one.link, next, one.text);
    if (written === null) continue;
    out += text.slice(at, one.start) + written;
    at = one.end;
    count++;
  }
  return { text: out + text.slice(at), count };
}

/** Every field that takes links, however deep. */
export function fieldsWithLinks(fields: readonly FieldModel[]): FieldModel[] {
  return fields.flatMap((field) => [
    ...(linksOf(field).length > 0 ? [field] : []),
    ...fieldsWithLinks(fieldChildren(field)),
    ...fieldsWithLinks((field.choices ?? []).flatMap((choice) => choice.field ?? [])),
  ]);
}
