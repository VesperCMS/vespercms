import type { JSONContent } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

/*
 * An earlier version's body, marked with what the entry says now
 * (DECISIONS.md, "History comes from git in every mode"). Whole blocks are
 * compared, in order: one that differs says its words now, one that's gone
 * says so, and what was written since shows where it stands.
 */

export type BodyNote = {
  /** After this many of the old version's blocks. */
  after: number;
  kind: 'now' | 'gone' | 'added';
  text: string;
};

/** Above this many blocks times blocks, comparing would be slow, and a page that long is told apart by its start. */
const MOST = 1_000_000;

/** A block's content, without the place in the body each node carries. */
function contentKey(node: JSONContent): string {
  return JSON.stringify(node, (key, value: unknown) => (key === 'vesperBlock' ? undefined : value));
}

/** The pairs of blocks that are the same in both, in order (longest common subsequence). */
function sameBlocks(before: readonly string[], after: readonly string[]): [number, number][] {
  const [n, m] = [before.length, after.length];
  let start = 0;
  while (start < n && start < m && before[start] === after[start]) start++;
  let end = 0;
  while (end < n - start && end < m - start && before[n - 1 - end] === after[m - 1 - end]) end++;
  const pairs: [number, number][] = [];
  for (let i = 0; i < start; i++) pairs.push([i, i]);
  const [rows, columns] = [n - start - end, m - start - end];
  if (rows * columns > 0 && rows * columns <= MOST) {
    const length = Array.from({ length: rows + 1 }, () => new Uint32Array(columns + 1));
    const at = (i: number, j: number) => length[i]?.[j] ?? 0;
    for (let i = rows - 1; i >= 0; i--)
      for (let j = columns - 1; j >= 0; j--) {
        const row = length[i];
        if (row)
          row[j] =
            before[start + i] === after[start + j]
              ? at(i + 1, j + 1) + 1
              : Math.max(at(i + 1, j), at(i, j + 1));
      }
    let [i, j] = [0, 0];
    while (i < rows && j < columns) {
      if (before[start + i] === after[start + j]) pairs.push([start + i++, start + j++]);
      else if (at(i + 1, j) >= at(i, j + 1)) i++;
      else j++;
    }
  }
  for (let i = end; i > 0; i--) pairs.push([n - i, m - i]);
  return pairs;
}

/** What to say beside the blocks of `before` for someone who knows `after`. */
export function bodyNotes(
  before: readonly JSONContent[],
  after: readonly JSONContent[],
  textOf: (node: JSONContent) => string,
): BodyNote[] {
  const notes: BodyNote[] = [];
  let [i, j] = [0, 0];
  const pairs = sameBlocks(before.map(contentKey), after.map(contentKey));
  for (const [oldAt, newAt] of [...pairs, [before.length, after.length] as const]) {
    // Between two blocks that stayed: the changed ones in turn, then what's left over on either side.
    while (i < oldAt && j < newAt) {
      notes.push({ after: ++i, kind: 'now', text: textOf(after[j++] ?? {}) });
    }
    while (i < oldAt) notes.push({ after: ++i, kind: 'gone', text: '' });
    while (j < newAt) notes.push({ after: i, kind: 'added', text: textOf(after[j++] ?? {}) });
    [i, j] = [oldAt + 1, newAt + 1];
  }
  return notes;
}

const WORDS = { now: 'Now: ', gone: 'No longer there.', added: 'Added since: ' };

/** The notes as lines between the document's blocks. */
export function noteDecorations(doc: Node, notes: readonly BodyNote[]): DecorationSet {
  const ends = [0];
  doc.forEach((node, offset) => ends.push(offset + node.nodeSize));
  return DecorationSet.create(
    doc,
    notes.map((note, index) =>
      Decoration.widget(
        ends[note.after] ?? doc.content.size,
        () => {
          const line = document.createElement('p');
          line.dataset.versionNote = note.kind;
          line.className =
            'mt-1 mb-3 border-l border-border-strong pl-3 text-small text-content-muted';
          line.append(WORDS[note.kind]);
          if (note.kind !== 'gone') {
            const words = document.createElement('span');
            words.className = 'font-semibold text-content';
            words.textContent = note.text;
            line.append(words);
          }
          return line;
        },
        { side: index + 1, key: `${note.kind}:${String(note.after)}:${note.text}` },
      ),
    ),
  );
}
