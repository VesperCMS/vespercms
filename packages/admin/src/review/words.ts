/*
 * What changed between two texts, for someone deciding whether it may go on
 * the site. Only the paragraphs that differ are given, each with its own
 * changed words marked: a page's body can be long, and the rest of it is the
 * same.
 */

/** A run of text, and whether it's only on this side. */
export type Run = { text: string; changed: boolean };

/** One place where the texts differ. `null`: there's nothing there on that side. */
export type Difference = { before: Run[] | null; after: Run[] | null };

/** Past this many comparisons a passage is given whole, as removed and added, rather than keep anyone waiting. */
const MOST = 4_000_000;
/** Past this many pairs of differing paragraphs, they're given as they are. */
const MOST_PAIRS = 10_000;
/** With less than this share of its words in common, a paragraph was rewritten, and marking all but the odd "the" only confuses. */
const ALIKE = 0.3;

export function differencesIn(before: string, after: string): Difference[] {
  const was = paragraphs(before);
  const is = paragraphs(after);
  return gaps(was, is).flatMap(({ a, b }) => passages(was.slice(...a), is.slice(...b)));
}

/** Differing paragraphs, each beside the one it became; what's left over was added or taken out. */
function passages(was: readonly string[], is: readonly string[]): Difference[] {
  const found: Difference[] = [];
  const add = (from: readonly string[], to: readonly string[]) => {
    const [before, after] = [from, to].map((some) =>
      some.length === 0 ? null : [{ text: some.join('\n\n'), changed: true }],
    ) as [Run[] | null, Run[] | null];
    if (before || after) found.push({ before, after });
  };
  // With a great many of them, looking for each one's match takes too long.
  const many = was.length * is.length > MOST_PAIRS;
  let [i, j] = [0, 0];
  was.forEach((from, at) => {
    const to = many ? -1 : is.findIndex((one, k) => k >= j && alike(from, one));
    if (to === -1) return;
    add(was.slice(i, at), is.slice(j, to));
    found.push(wordsIn(from, is[to] ?? ''));
    [i, j] = [at + 1, to + 1];
  });
  add(was.slice(i), is.slice(j));
  return found;
}

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** Whether one paragraph could be the other, edited: enough of the same words. */
function alike(a: string, b: string): boolean {
  const [from, to] = [wordsOf(a), wordsOf(b)];
  const left = new Map<string, number>();
  for (const word of from) left.set(word, (left.get(word) ?? 0) + 1);
  let same = 0;
  for (const word of to) {
    const count = left.get(word) ?? 0;
    if (count > 0) same++;
    left.set(word, count - 1);
  }
  return same >= Math.max(from.length, to.length) * ALIKE && same > 0;
}

const paragraphs = (text: string): string[] =>
  text
    .replace(/\r\n/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((one) => one.replace(/^\n+|\s+$/g, ''))
    .filter((one) => one !== '');

function wordsIn(from: string, to: string): Difference {
  // A space goes with the word before it: on their own, spaces matched up where no word did.
  const words = (text: string) => text.match(/(?:[\p{L}\p{M}\p{N}’'_-]+|\S)\s*|^\s+/gu) ?? [];
  const [a, b] = [words(from), words(to)];
  const bare = (some: readonly string[]) => some.map((word) => word.trim());
  const found = gaps(bare(a), bare(b));
  return {
    before: runs(
      a,
      found.map((gap) => gap.a),
    ),
    after: runs(
      b,
      found.map((gap) => gap.b),
    ),
  };
}

/** The words as runs, the space after a changed one left unmarked. */
function runs(words: readonly string[], changed: readonly Span[]): Run[] {
  const out: Run[] = [];
  const add = (text: string, mark: boolean) => {
    const last = out.at(-1);
    if (text === '') return;
    if (last?.changed === mark) last.text += text;
    else out.push({ text, changed: mark });
  };
  let at = 0;
  for (const [start, end] of changed) {
    add(words.slice(at, start).join(''), false);
    const text = words.slice(start, end).join('');
    const said = text.trimEnd();
    add(said, true);
    add(text.slice(said.length), false);
    at = end;
  }
  add(words.slice(at).join(''), false);
  return out;
}

type Span = [start: number, end: number];
type Gap = { a: Span; b: Span };

/** Where two lists differ, around the longest run of items they share in order. */
function gaps(a: readonly string[], b: readonly string[]): Gap[] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  if (endA === start && endB === start) return [];
  const rows = endA - start;
  const columns = endB - start;
  if (rows * columns > MOST) return [{ a: [start, endA], b: [start, endB] }];
  // The length of the longest shared run from each pair of places on.
  const width = columns + 1;
  const shared = new Uint32Array((rows + 1) * width);
  const at = (i: number, j: number) => shared[i * width + j] ?? 0;
  for (let i = rows - 1; i >= 0; i--)
    for (let j = columns - 1; j >= 0; j--)
      shared[i * width + j] =
        a[start + i] === b[start + j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const found: Gap[] = [];
  let [i, j] = [0, 0];
  while (i < rows || j < columns) {
    if (i < rows && j < columns && a[start + i] === b[start + j]) {
      i++;
      j++;
      continue;
    }
    const from: [number, number] = [i, j];
    while (
      (i < rows || j < columns) &&
      !(i < rows && j < columns && a[start + i] === b[start + j])
    ) {
      if (j >= columns || (i < rows && at(i + 1, j) >= at(i, j + 1))) i++;
      else j++;
    }
    found.push({ a: [start + from[0], start + i], b: [start + from[1], start + j] });
  }
  return found;
}
