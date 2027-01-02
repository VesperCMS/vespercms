import {
  entryName,
  findLinks,
  linksOf,
  takesWords,
  writeLink,
  type CollectionManifest,
  type EntrySummary,
  type FieldModel,
  type FoundLink,
  type InlineLink,
} from '@vespercms/core';
import type { EditorState } from '@tiptap/pm/state';
import type { EntryList } from '../app/entry-lists.ts';

/*
 * What a text field's links are called and offer, and where in the text one
 * is being typed (DECISIONS.md, "Text can link to another collection's
 * entries, in the site's own shorthand").
 */

/** One kind of link the field takes, as the studio says it. */
export type LinkKind = {
  link: InlineLink;
  /** "Affiliate link". */
  label: string;
  /** Absent when the site has no such collection. */
  collection: CollectionManifest | undefined;
};

const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

export function linkKinds(
  field: FieldModel,
  find: (name: string) => CollectionManifest | undefined,
): LinkKind[] {
  return linksOf(field).map((link) => {
    const collection = find(link.collection);
    return {
      link,
      label: link.label ?? capital(collection ? entryName(collection) : 'link'),
      collection,
    };
  });
}

/** "an affiliate link" */
export function oneOf(kinds: readonly LinkKind[]): string {
  const [only, ...others] = kinds;
  if (!only || others.length > 0) return 'a link';
  // An acronym or a name keeps its capitals.
  const name = /^\p{Lu}\p{Ll}/u.test(only.label)
    ? only.label.charAt(0).toLocaleLowerCase() + only.label.slice(1)
    : only.label;
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/** The words a link to this entry shows when it has none of its own. */
export function wordsOf(link: InlineLink, entry: EntrySummary): string {
  const own = link.text === undefined ? undefined : entry.fields[link.text];
  return typeof own === 'string' && own.trim() ? own.trim() : entry.title;
}

/** One whole link, or undefined: what a chip in the text holds. */
export function readLink(source: string, links: readonly InlineLink[]): FoundLink | undefined {
  const [found] = findLinks(source, links);
  return found && found.start === 0 && found.end === source.length ? found : undefined;
}

/** A link's source, with `words` left out where the entry says the same. */
export function sourceFor(link: InlineLink, entry: EntrySummary, words?: string): string | null {
  const own = words?.trim();
  return writeLink(
    link,
    entry.id,
    own && takesWords(link) && own !== wordsOf(link, entry) ? own : undefined,
  );
}

export type Choice = { kind: LinkKind; entry: EntrySummary };

/** Rows offered at once: enough to browse, few enough to draw on every key. */
const MOST = 50;

/** The entries a search finds: those that start with it, then those that hold it, then by short name. */
export function choicesFor(
  kinds: readonly LinkKind[],
  lists: ReadonlyMap<string, EntryList>,
  query: string,
): Choice[] {
  const needle = query.trim().toLowerCase();
  const ranks: Choice[][] = [[], [], [], []];
  for (const kind of kinds) {
    for (const entry of lists.get(kind.link.collection)?.entries ?? []) {
      const names = [entry.title.toLowerCase(), wordsOf(kind.link, entry).toLowerCase()];
      const rank = names.some((name) => name.startsWith(needle))
        ? 0
        : names.some((name) => name.includes(` ${needle}`))
          ? 1
          : names.some((name) => name.includes(needle))
            ? 2
            : entry.id.toLowerCase().includes(needle)
              ? 3
              : -1;
      // One whose ID the site's shorthand can't hold is never offered.
      if (rank !== -1 && writeLink(kind.link, entry.id) !== null)
        ranks[rank]?.push({ kind, entry });
    }
  }
  return ranks.flat().slice(0, MOST);
}

/** Text being typed to find an entry: after an "@", or the shorthand's own brackets. */
export type Typed = { from: number; to: number; query: string; kinds: readonly LinkKind[] };

/** Stands for a link or a line break in the text before the cursor: one character, as they count. */
const LEAF = '\ufffc';

export function typedAt(state: EditorState, kinds: readonly LinkKind[]): Typed | null {
  const { selection } = state;
  const { $from } = selection;
  if (kinds.length === 0 || !selection.empty || !$from.parent.isTextblock) return null;
  if ((state.storedMarks ?? $from.marks()).some((mark) => mark.type.spec.code)) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, LEAF);
  const to = $from.pos;
  // An "@" inside a word is an email address.
  const at = /(?:^|[\s(\ufffc])@((?! )[^@\n\ufffc]{0,40})$/.exec(before)?.[1];
  if (at !== undefined) return { from: to - at.length - 1, to, query: at, kinds };
  const typed = /\[\[([^[\]\n\ufffc]{0,60})$/.exec(before)?.[1];
  if (typed === undefined) return null;
  const from = to - typed.length - 2;
  for (const kind of kinds) {
    const opening = kind.link.saveAs.slice(0, kind.link.saveAs.indexOf('{'));
    if (opening.length > 2 && `[[${typed}`.startsWith(opening))
      return { from, to, query: typed.slice(opening.length - 2), kinds: [kind] };
  }
  const own = kinds.filter((kind) => kind.link.saveAs.startsWith('[['));
  // Still typing the shorthand's own start: everything it could be is offered.
  const starting = own.some((kind) => kind.link.saveAs.startsWith(`[[${typed}`));
  return own.length > 0 ? { from, to, query: starting ? '' : typed, kinds: own } : null;
}
