import { describe, expect, it } from 'vitest';
import { differencesIn, type Run } from './words.ts';

/** `[gone]` or `[new]` around what's marked. */
const said = (runs: Run[] | null) =>
  runs && runs.map((run) => (run.changed ? `[${run.text}]` : run.text)).join('');
const compare = (before: string, after: string) =>
  differencesIn(before, after).map((one) => [said(one.before), said(one.after)]);

describe('differencesIn', () => {
  it('marks the words that differ', () => {
    expect(
      compare('A talk before the music starts.', 'A talk and a glass of wine before it starts.'),
    ).toEqual([
      ['A talk before [the music] starts.', 'A talk [and a glass of wine] before [it] starts.'],
    ]);
    expect(compare('Open 10 to 6.', 'Open 10 to 8.')).toEqual([
      ['Open 10 to [6].', 'Open 10 to [8].'],
    ]);
  });

  it('gives only the paragraphs that differ', () => {
    expect(
      compare('One.\n\nTwo is here today.\n\nThree.', 'One.\n\nTwo is here now.\n\nThree.'),
    ).toEqual([['Two is here [today].', 'Two is here [now].']]);
  });

  it('says what was added and what was taken out on its own', () => {
    expect(compare('One.\n\nThree.', 'One.\n\nTwo.\n\nThree.')).toEqual([[null, '[Two.]']]);
    expect(compare('One.\n\nTwo.\n\nThree.', 'Two.')).toEqual([
      ['[One.]', null],
      ['[Three.]', null],
    ]);
  });

  it('marks a rewritten passage whole', () => {
    expect(compare('Doors open at seven.', 'The café is closed on Mondays.')).toEqual([
      ['[Doors open at seven.]', '[The café is closed on Mondays.]'],
    ]);
  });

  it('finds nothing in the same text, or where only blank lines differ', () => {
    expect(compare('Same.', 'Same.')).toEqual([]);
    expect(compare('One.\n\nTwo.\n', 'One.\n\n\nTwo.')).toEqual([]);
  });

  it('stays quick with a very long text rewritten throughout', () => {
    const long = (word: string) =>
      Array.from({ length: 9000 }, (_, i) => `${word}${String(i)}`).join(' ');
    expect(differencesIn(long('a'), long('b'))).toHaveLength(1);
  });
});
