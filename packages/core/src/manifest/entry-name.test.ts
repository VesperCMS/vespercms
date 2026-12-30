import { describe, expect, it } from 'vitest';
import { entryName } from './entry-name.ts';

const named = (label: string, singular?: string) =>
  entryName({ label, presentation: singular ? { singular } : {} });

describe('entryName', () => {
  it.each([
    ['Events', 'event'],
    ['Blog posts', 'blog post'],
    ['Event places', 'event place'],
    ['Branches', 'branch'],
    ['Categories', 'category'],
    ['Databases', 'database'],
    ['FAQs', 'FAQ'],
  ])('makes %s singular', (label, name) => {
    expect(named(label)).toBe(name);
  });

  it.each(['People', 'News', 'Event series', 'Campus', 'Press', 'Homepage', ''])(
    'says "entry" for %s, which isn’t plainly a plural',
    (label) => {
      expect(named(label)).toBe('entry');
    },
  );

  it('uses the site’s own word', () => {
    expect(named('People', 'Person')).toBe('person');
  });
});
