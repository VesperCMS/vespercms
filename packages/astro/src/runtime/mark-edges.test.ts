import { describe, expect, it } from 'vitest';
import { markedPart } from './mark-edges.ts';

describe('where a text’s marks go', () => {
  it.each([
    ['A Spirited Book Club!', 'A Spirited Book Club'],
    ['¿Qué pasa?', 'Qué pasa'],
    ['**Free!** ', 'Free'],
    ['Cafe\u0301.', 'Cafe\u0301'],
    ['About us', 'About us'],
    ['—', '—'],
    ['', ''],
  ])('%j is marked around %j', (text, part) => {
    expect(markedPart(text)).toBe(part);
  });
});
