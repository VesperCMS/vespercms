import { describe, expect, it } from 'vitest';
import { firstText, pageTitle, shorten } from './index.ts';

describe('pageTitle', () => {
  it('adds the site’s name after the page’s title', () => {
    expect(pageTitle('Hours', { siteName: 'City Library' })).toBe('Hours | City Library');
    expect(pageTitle('Hours', { siteName: 'City Library', separator: ' · ' })).toBe(
      'Hours · City Library',
    );
  });

  it('never says the site’s name twice', () => {
    expect(pageTitle('City Library', { siteName: 'City Library' })).toBe('City Library');
    for (const title of [
      'Hours - City Library',
      'City Library: home',
      'City Library, est. 1904',
      'Hours | city library',
    ])
      expect(pageTitle(title, { siteName: 'City Library' })).toBe(title);
  });

  it('still adds it to a title that mentions the site', () => {
    expect(pageTitle('Install Vesper', { siteName: 'Vesper', separator: ' · ' })).toBe(
      'Install Vesper · Vesper',
    );
    expect(pageTitle('Vesperal hymns', { siteName: 'Vesper' })).toBe('Vesperal hymns | Vesper');
  });

  it('does without either', () => {
    expect(pageTitle('Hours')).toBe('Hours');
    expect(pageTitle('  ', { siteName: 'City Library' })).toBe('City Library');
    expect(pageTitle(undefined)).toBe('');
  });
});

describe('firstText', () => {
  it('skips what’s empty or isn’t text, and joins lines', () => {
    expect(firstText(undefined, ' ', 3, 'Open\n  daily')).toBe('Open daily');
    expect(firstText(undefined, '')).toBeUndefined();
  });
});

describe('shorten', () => {
  it('leaves short text alone, and cuts long text at a word', () => {
    expect(shorten('Open daily', 20)).toBe('Open daily');
    expect(shorten('Open daily, with late hours on Tuesday', 13)).toBe('Open daily…');
  });

  it('cuts one long word where it must', () => {
    expect(shorten('a'.repeat(30), 10)).toBe(`${'a'.repeat(10)}…`);
  });
});
