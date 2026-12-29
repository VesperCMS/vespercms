import { describe, expect, it } from 'vitest';
import type { FieldModel } from '../field-model.ts';
import { mergeValues } from './merge.ts';

const field = (path: string, extra: Partial<FieldModel> = {}): FieldModel => ({
  path: path.split('.'),
  label: path,
  kind: 'string',
  widget: 'text',
  required: false,
  ...extra,
});

const group = (path: string, children: FieldModel[], widget = 'group') =>
  field(path, { kind: 'object', widget, children });

const fields = [
  field('title'),
  field('summary'),
  group('seo', [field('seo.title'), field('seo.description')]),
  group('place', [field('place.lat'), field('place.lng')], 'geo'),
  field('hero', { kind: 'image', widget: 'image' }),
  field('tags', { kind: 'array', widget: 'tags' }),
];

const base = { title: 'A', summary: 'S', tags: ['one'] };

describe('mergeValues', () => {
  it('keeps edits to different fields', () => {
    expect(
      mergeValues(fields, base, { ...base, summary: 'Mine' }, { ...base, title: 'Theirs' }),
    ).toEqual({
      values: { title: 'Theirs', summary: 'Mine', tags: ['one'] },
      taken: ['title'],
      clashes: [],
    });
  });

  it('reports a field both changed, and keeps mine until it’s settled', () => {
    const merged = mergeValues(fields, base, { ...base, title: 'M' }, { ...base, title: 'T' });
    expect(merged.values.title).toBe('M');
    expect(merged.taken).toEqual([]);
    expect(merged.clashes).toEqual([{ path: ['title'], mine: 'M', theirs: 'T' }]);
  });

  it('settles the same change made twice', () => {
    const same = { ...base, title: 'Same' };
    expect(mergeValues(fields, base, same, { ...same }).clashes).toEqual([]);
  });

  it('takes a field they added or emptied, and clashes when one emptied what the other changed', () => {
    const { summary: _, ...without } = base;
    const emptied = mergeValues(fields, base, { ...base, title: 'M' }, { ...without, hero: 'x' });
    expect(emptied.values).toEqual({ title: 'M', tags: ['one'], hero: 'x' });
    expect(emptied.taken.sort()).toEqual(['hero', 'summary']);
    expect(mergeValues(fields, base, without, { ...base, summary: 'T' }).clashes).toEqual([
      { path: ['summary'], mine: undefined, theirs: 'T' },
    ]);
  });

  it('merges inside a group, naming the field inside it', () => {
    const from = { seo: { title: 'A', description: 'D' } };
    expect(
      mergeValues(
        fields,
        from,
        { seo: { title: 'M', description: 'D' } },
        { seo: { title: 'A', description: 'T' } },
      ),
    ).toEqual({ values: { seo: { title: 'M', description: 'T' } }, taken: ['seo'], clashes: [] });
    expect(
      mergeValues(fields, from, { seo: { title: 'M' } }, { seo: { title: 'T', description: 'D' } })
        .clashes,
    ).toEqual([{ path: ['seo', 'title'], mine: 'M', theirs: 'T' }]);
  });

  it('never mixes the parts of an image, a list, or a group that is one value', () => {
    const clash = (from: object, mine: object, theirs: object) =>
      mergeValues(fields, from as never, mine as never, theirs as never).clashes.map((c) => c.path);
    expect(
      clash(
        { hero: { src: 'a', alt: 'A' } },
        { hero: { src: 'b', alt: 'A' } },
        { hero: { src: 'a', alt: 'T' } },
      ),
    ).toEqual([['hero']]);
    expect(clash({ tags: ['a'] }, { tags: ['a', 'm'] }, { tags: ['a', 't'] })).toEqual([['tags']]);
    expect(
      clash(
        { place: { lat: 1, lng: 1 } },
        { place: { lat: 2, lng: 1 } },
        { place: { lat: 1, lng: 2 } },
      ),
    ).toEqual([['place']]);
    const conditional = [
      group('repeat', [
        field('repeat.every'),
        field('repeat.days', { showWhen: { field: 'every', equals: 'week' } }),
      ]),
    ];
    expect(
      mergeValues(
        conditional,
        { repeat: { every: 'week', days: 'mon' } },
        { repeat: { every: 'month', days: 'mon' } },
        { repeat: { every: 'week', days: 'tue' } },
      ).clashes,
    ).toHaveLength(1);
  });
});
