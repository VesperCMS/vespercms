import { describe, expect, it } from 'vitest';
import type { FieldModel } from './field-model.ts';
import {
  findLinks,
  linkFormatProblem,
  linksAsWords,
  writeLink,
  type InlineLink,
} from './inline-links.ts';
import { holdsReference, rewriteValues } from './studio/links.ts';
import { DEFAULT_URL_SETTINGS } from './urls/pattern.ts';

const affiliate: InlineLink = { collection: 'affiliates', saveAs: '[[affiliate:{id}|{text}]]' };
const term: InlineLink = { collection: 'terms', saveAs: '[[term:{id}]]' };
const tag: InlineLink = {
  collection: 'affiliates',
  saveAs: '{% affiliateLink slug="{id}" text="{text}" /%}',
};
const address: InlineLink = { collection: 'people', saveAs: '<<{text}>>(person:{id})' };

const read = (text: string, ...links: InlineLink[]) =>
  findLinks(text, links).map(({ id, text: words }) => [id, words]);

describe('links written in a site’s own shorthand', () => {
  it('finds them, with and without words of their own', () => {
    const text =
      '[[affiliate:whisk]] or [[affiliate:mixing-bowl|a *big* bowl]], and [[term:fold]].';
    expect(read(text, affiliate)).toEqual([
      ['whisk', undefined],
      ['mixing-bowl', 'a *big* bowl'],
    ]);
    expect(read(text, term, affiliate).map(([id]) => id)).toEqual(['whisk', 'mixing-bowl', 'fold']);
    expect(read('[[affiliate:]] [[affiliate:a b]] [[affiliate:x|]]', affiliate)).toEqual([]);
  });

  it.each([affiliate, tag, address])('writes what it reads back: $saveAs', (link) => {
    for (const words of ['a whisk', 'a | b', 'ends ]] early', 'quoted " here', '>> (x)']) {
      const written = writeLink(link, 'pages/whisk-1', words) ?? '';
      const [found] = findLinks(written, [link]);
      expect(found).toMatchObject({ start: 0, end: written.length, id: 'pages/whisk-1' });
      expect(found?.text).toBeTruthy();
    }
  });

  it('leaves the words out with what stands before them', () => {
    expect(writeLink(affiliate, 'whisk')).toBe('[[affiliate:whisk]]');
    expect(writeLink(affiliate, 'whisk', '  ')).toBe('[[affiliate:whisk]]');
    expect(writeLink(tag, 'whisk')).toBe('{% affiliateLink slug="whisk" /%}');
  });

  it('refuses an ID the format can’t hold', () => {
    expect(writeLink(affiliate, 'two words')).toBeNull();
    expect(writeLink(affiliate, 'a]b')).toBeNull();
  });

  it('says what’s wrong with a format', () => {
    expect(linkFormatProblem('[[x]]')).toContain('{id}');
    expect(linkFormatProblem('{id}')).toContain('before and after');
    expect(linkFormatProblem('[[{id}{text}]]')).toContain('between');
    expect(linkFormatProblem(affiliate.saveAs)).toBeNull();
  });

  it('reads as words', () => {
    expect(
      linksAsWords('1 [[affiliate:whisk]], [[affiliate:x|y]]', [affiliate], () => 'Whisk'),
    ).toBe('1 Whisk, y');
  });
});

describe('links to an entry whose ID changes', () => {
  const field: FieldModel = {
    path: ['equipment'],
    label: 'Equipment',
    kind: 'array',
    required: true,
    children: [
      {
        path: ['equipment', '[]'],
        label: 'Item',
        kind: 'string',
        required: true,
        widget: 'markdown',
        widgetOptions: { inline: true, links: [affiliate] },
      },
    ],
  } as unknown as FieldModel;

  it('get the new ID, and nothing else changes', () => {
    const value = {
      equipment: ['[[affiliate:whisk|My whisk]] **or** [[affiliate:bowl]]', 'whisk it', '`x`'],
    };
    const result = rewriteValues(
      value,
      [field],
      {
        settings: DEFAULT_URL_SETTINGS,
        pages: new Map(),
        files: new Map(),
        ids: new Map([['affiliates', new Map([['whisk', 'balloon-whisk']])]]),
      },
      { path: { from: 'a', to: 'a' } },
    );
    expect(result.data).toEqual({
      equipment: [
        '[[affiliate:balloon-whisk|My whisk]] **or** [[affiliate:bowl]]',
        'whisk it',
        '`x`',
      ],
    });
    expect(result.references).toBe(1);
  });

  it('count as references to their collection', () => {
    expect(holdsReference([field], 'affiliates')).toBe(true);
    expect(holdsReference([field], 'people')).toBe(false);
  });
});
