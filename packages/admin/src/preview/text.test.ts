import { describe, expect, it } from 'vitest';
import { findInSource, textsOf } from './text.ts';

describe('textsOf', () => {
  it('finds every text by its path', () => {
    expect(
      textsOf({
        title: 'A',
        draft: true,
        when: new Date(0),
        sections: [{ heading: 'B' }],
        tags: ['c'],
      }),
    ).toEqual({ title: 'A', 'sections.0.heading': 'B', 'tags.0': 'c' });
  });
});

describe('findInSource', () => {
  const source =
    '# Welcome\n\nWe are **open** late.\n\nStart with [Nursing](../nursing/), our largest.\n';
  it('finds a block past the markup around its words', () => {
    expect(findInSource(source, 'Welcome')).toBe(source.indexOf('Welcome'));
    expect(findInSource(source, 'We are open late.')).toBe(source.indexOf('We are'));
  });
  it('falls back to a shorter beginning where a link interrupts it', () => {
    expect(findInSource(source, 'Start with Nursing, our largest.')).toBe(source.indexOf('Start'));
  });
  it('looks for all of a short block before its first letters', () => {
    const list = 'In your Astro project:\n\n- Astro 6 or 7\n- Go\n';
    expect(findInSource(list, 'Astro 6 or 7')).toBe(list.indexOf('Astro 6'));
    expect(findInSource(list, 'Go')).toBe(list.indexOf('Go'));
  });
  it('says so when the words aren’t there', () => {
    expect(findInSource(source, 'Something else entirely')).toBeNull();
    expect(findInSource(source, '…')).toBeNull();
  });
  it('counts characters outside the basic plane as the text does', () => {
    const text = '🎉 Party\n\nTonight only';
    expect(findInSource(text, 'Tonight only')).toBe(text.indexOf('Tonight'));
  });
});
