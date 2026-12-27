import type { FieldModel } from '@vespercms/core';
import { afterEach, describe, expect, it } from 'vitest';
import { markPlan } from '../integration/mark-plan.ts';
import { dropMarks, marksToComments } from './preview-html.ts';
import {
  markEntry,
  marking,
  markText,
  newPreviewStore,
  preview,
  withoutMarks,
} from './preview-marks.ts';

const field = (key: string, more: Partial<FieldModel> = {}): FieldModel => ({
  path: [key],
  kind: 'string',
  required: true,
  label: key,
  ...more,
});

const plans = {
  pages: markPlan([
    field('title'),
    field('slug', { widget: 'slug' }),
    field('site', { format: 'url' }),
    field('code', { constraints: { pattern: '^A' } }),
    field('secret', { hidden: true }),
    field('tags', { kind: 'array', children: [field('[]')] }),
    field('hero', { kind: 'image', label: 'Hero' }),
    field('blocks', {
      kind: 'array',
      children: [
        field('[]', {
          kind: 'union',
          discriminator: 'type',
          variants: [{ value: 'text', label: 'Text', children: [field('heading')] }],
        }),
      ],
    }),
  ]),
};
const page = () => ({
  collection: 'pages',
  id: 'about',
  data: {
    title: 'About us',
    slug: 'about',
    site: 'https://example.com',
    code: 'A1',
    secret: 'x',
    tags: ['news'],
    hero: { src: { src: '/a.jpg' }, alt: 'A harbor' },
    blocks: [{ type: 'text', heading: 'Hello' }],
    when: new Date(0),
  },
});

afterEach(() => {
  preview.active = false;
});

describe('marking an entry for the preview', () => {
  it('leaves entries untouched until a preview is asked for', () => {
    const entry = page();
    expect(markEntry(entry, plans)).toBe(entry);
  });

  it('marks only text people read, and only while a preview renders', () => {
    preview.active = true;
    const entry = markEntry(page(), plans);
    // Outside a preview, everything reads as it was, even from an entry made for one.
    expect(entry.data).toEqual(page().data);
    const store = newPreviewStore();
    preview.storage.run(store, () => {
      const { data } = entry;
      expect(data.title).not.toBe('About us');
      expect(dropMarks(data.title)).toBe('About us');
      expect(data.blocks.map((b) => dropMarks(b.heading))).toEqual(['Hello']);
      expect(data.blocks[0]?.heading).not.toBe('Hello');
      expect(data.blocks[0]?.type).toBe('text');
      expect(dropMarks(data.hero.alt)).toBe('A harbor');
      expect(data.hero.src).toEqual({ src: '/a.jpg' });
      expect([data.slug, data.site, data.code, data.secret, data.tags]).toEqual([
        'about',
        'https://example.com',
        'A1',
        'x',
        ['news'],
      ]);
      expect(data.when).toBeInstanceOf(Date);
      // An address is worked out from plain text.
      expect(withoutMarks(() => data.title)).toBe('About us');
      expect(marking()).toBe(store);
    });
    expect(store.fields.map((f) => f.path)).toEqual([
      ['title'],
      ['blocks', 0, 'heading'],
      ['hero', 'alt'],
    ]);
  });

  it('reads a frozen entry', () => {
    preview.active = true;
    const entry = markEntry({ ...page(), data: Object.freeze(page().data) }, plans);
    preview.storage.run(newPreviewStore(), () => {
      expect(dropMarks(entry.data.title)).toBe('About us');
    });
  });
});

describe('marks in text', () => {
  it('go inside Markdown around the words, and survive trimming', () => {
    expect(marksToComments(markText('**Free!** ', 2).trim())).toBe(
      '**<!--vesper:2-->Free<!--/vesper:2-->!**',
    );
    expect(marksToComments(markText('- item', 0))).toBe('- <!--vesper:0-->item<!--/vesper:0-->');
  });

  it.each(['/about/', 'https://x.org', 'America/New_York', 'mailto:a@b.co', '#top', '—', ''])(
    'leave %j alone',
    (text) => {
      expect(markText(text, 1)).toBe(text);
    },
  );

  it('keep accents and scripts whole', () => {
    for (const text of ['Café', '図書館', 'e\u0301tude\u0301'])
      expect(dropMarks(markText(text, 5))).toBe(text);
  });
});

describe('marks in a page', () => {
  const m = markText('Hi', 3);

  it('become comments in text, and go from everywhere else', () => {
    expect(
      marksToComments(
        `<title>${m}</title><meta content="${m}"><h1 id="${m}">${m} &amp; more</h1><script>let a="${m}<b>"</script><a href="/${encodeURIComponent(m)}">x</a><!-- ${m} -->`,
      ),
    ).toBe(
      '<title>Hi</title><meta content="Hi"><h1 id="Hi"><!--vesper:3-->Hi<!--/vesper:3--> &amp; more</h1><script>let a="Hi<b>"</script><a href="/Hi">x</a><!-- Hi -->',
    );
  });

  it('name the picture whose alt text held one', () => {
    expect(marksToComments(`<img src="a.jpg" alt="${m} > there">`)).toBe(
      '<img data-vesper-field="3" src="a.jpg" alt="Hi > there">',
    );
  });
});
