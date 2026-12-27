import { isPlainObject, type DataValue } from '@vespercms/core';

/** Every text in an entry's values, by its path joined with dots, as the page's marks name them. */
export function textsOf(values: DataValue): Record<string, string> {
  const found: Record<string, string> = {};
  const visit = (value: DataValue, path: string) => {
    if (typeof value === 'string') found[path] = value;
    else if (Array.isArray(value))
      value.forEach((item, i) => {
        visit(item, path ? `${path}.${String(i)}` : String(i));
      });
    else if (isPlainObject(value))
      for (const [key, item] of Object.entries(value)) visit(item, path ? `${path}.${key}` : key);
  };
  visit(values, '');
  return found;
}

/**
 * Where a block's words are in the body's source. The source has markup
 * between them, so only letters and digits are compared, and a shorter
 * beginning is tried when a link or a tag interrupts a longer one.
 */
export function findInSource(source: string, words: string): number | null {
  const letters: string[] = [];
  const at: number[] = [];
  let offset = 0;
  for (const char of source) {
    if (/[\p{L}\p{N}]/u.test(char)) {
      letters.push(char.toLowerCase());
      at.push(offset);
    }
    offset += char.length;
  }
  const wanted = Array.from(words)
    .filter((c) => /[\p{L}\p{N}]/u.test(c))
    .map((c) => c.toLowerCase());
  // One item per character on both sides, so an index in one is an index in the other.
  // All of a short block first: "Astro 6 or 7" isn't the first "Astro" in the text.
  for (const length of [Math.min(wanted.length, 80), 40, 20, 10, 4]) {
    if (wanted.length < length) continue;
    const part = wanted.slice(0, length);
    if (part.length === 0) return null;
    const last = letters.length - part.length;
    for (let i = 0; i <= last; i++) {
      if (part.every((char, j) => letters[i + j] === char)) return at[i] ?? null;
    }
  }
  return null;
}
