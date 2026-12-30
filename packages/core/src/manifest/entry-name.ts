import type { CollectionManifest } from './types.ts';

/** Words that end in "s" and are no plural, or whose plural is the same. */
const SAME = new Set(['news', 'series', 'species']);

/**
 * What the studio calls one entry of a collection, mid-sentence: "event",
 * "blog post", "FAQ". The site's own `singular` wins; without it, an English
 * plural label is made singular, and a label that isn't plainly a plural
 * ("People", "News") gives "entry", which is never wrong.
 */
export function entryName(collection: Pick<CollectionManifest, 'label' | 'presentation'>): string {
  const { singular } = collection.presentation;
  if (singular) return lowerFirst(singular);
  const words = collection.label.trim().split(/\s+/);
  const last = singularOf(words.at(-1) ?? '');
  if (last === null) return 'entry';
  return lowerFirst([...words.slice(0, -1), last].join(' '));
}

function singularOf(word: string): string | null {
  const lower = word.toLowerCase();
  if (!/^\p{L}+s$/u.test(word) || SAME.has(lower) || /(ss|us|is)$/.test(lower)) return null;
  if (/[^aeiou]ies$/.test(lower)) return `${word.slice(0, -3)}y`;
  if (/(ch|sh|ss|x)es$/.test(lower)) return word.slice(0, -2);
  return word.slice(0, -1);
}

/** Lower case to start, unless the first word is an acronym or a name such as "iPhone". */
function lowerFirst(text: string): string {
  const [first = ''] = text.split(' ');
  return /\p{Lu}/u.test(first.slice(1)) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}
