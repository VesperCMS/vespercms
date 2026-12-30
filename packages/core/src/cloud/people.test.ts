import { describe, expect, it } from 'vitest';
import type { Grant } from './grants.ts';
import { describeAccess, givesMore, readAccess, tidyAccess, type PersonAccess } from './people.ts';

const access = (
  role: PersonAccess['role'],
  grants: Grant[] | null = null,
  forms: PersonAccess['forms'] = null,
): PersonAccess => ({ role, grants, forms });
const pages: Grant = { collection: 'pages' };
const admissions: Grant = { collection: 'pages', match: 'admissions/**' };
const visit: Grant = { collection: 'pages', match: 'admissions/visit/**' };

describe('givesMore', () => {
  const more: [string, PersonAccess | null, PersonAccess][] = [
    ['anything to someone new', null, access('viewer')],
    ['a role above', access('contributor'), access('editor')],
    [
      'a role on the site to someone with forms alone',
      access('forms', null, 'all'),
      access('viewer'),
    ],
    ['the whole site after a part', access('editor', [pages]), access('editor')],
    [
      'another part',
      access('editor', [admissions]),
      access('editor', [admissions, { collection: 'blog' }]),
    ],
    ['the folder around theirs', access('editor', [visit]), access('editor', [admissions])],
    [
      'the collection around their folder',
      access('editor', [admissions]),
      access('editor', [pages]),
    ],
    [
      'a folder whose name only starts like theirs',
      access('editor', [admissions]),
      access('editor', [{ collection: 'pages', match: 'admissions-old/**' }]),
    ],
    [
      'publishing without approval',
      access('editor', [{ ...admissions, publish: false }]),
      access('editor', [admissions]),
    ],
    ['a wider part to a lower role', access('editor', [pages]), access('contributor')],
    ['a form', access('viewer', null, ['contact']), access('viewer', null, ['contact', 'jobs'])],
    ['every form', access('viewer', null, ['contact']), access('viewer', null, 'all')],
    [
      'patterns it can’t compare',
      access('editor', [{ collection: 'pages', match: 'a*/**' }]),
      access('editor', [{ collection: 'pages', match: 'ab/**' }]),
    ],
    [
      'a pattern dressed as a folder',
      access('editor', [{ collection: 'pages', match: 'a/**' }]),
      access('editor', [{ collection: 'pages', match: 'a/{b,../c}/**' }]),
    ],
  ];
  it.each(more)('says so of %s', (_name, before, after) => {
    expect(givesMore(before, after)).toBe(true);
  });

  const less: [string, PersonAccess, PersonAccess][] = [
    ['the same', access('editor', [admissions], ['a']), access('editor', [admissions], ['a'])],
    ['anything after an admin', access('admin'), access('editor', null, 'all')],
    ['a part of the whole', access('editor'), access('editor', [admissions])],
    ['a folder inside theirs', access('editor', [admissions]), access('editor', [visit])],
    ['approval first', access('editor', [pages]), access('editor', [{ ...pages, publish: false }])],
    [
      'a contributor’s grant that says it publishes',
      access('editor', [{ ...pages, publish: false }]),
      access('contributor', [pages]),
    ],
    ['a viewer after a narrow editor', access('editor', [visit]), access('viewer')],
    ['fewer forms', access('viewer', null, 'all'), access('viewer', null, ['contact'])],
    ['forms alone', access('viewer', null, ['contact']), access('forms', null, ['contact'])],
  ];
  it.each(less)('doesn’t of %s', (_name, before, after) => {
    expect(givesMore(before, after)).toBe(false);
  });
});

describe('readAccess', () => {
  it('keeps only what the role uses', () => {
    expect(readAccess({ role: 'viewer', grants: [pages], forms: [] })).toEqual({
      ok: true,
      access: access('viewer'),
    });
    expect(tidyAccess(access('admin', [pages], ['contact']))).toEqual(access('admin'));
  });
  it.each([
    [null],
    [{ role: 'owner' }],
    [{ role: 'editor', grants: [] }],
    [{ role: 'editor', grants: 'all' }],
    [{ role: 'editor', grants: [{ collection: '' }] }],
    [{ role: 'editor', grants: [null] }],
    [{ role: 'editor', grants: [{ collection: 'pages', publish: 'no' }] }],
    // Would read backwards where the change is confirmed.
    [{ role: 'editor', grants: [{ collection: 'pages', match: 'a\u202Eb/**' }] }],
    [{ role: 'forms' }],
    [{ role: 'viewer', forms: 'contact' }],
    [{ role: 'viewer', forms: [3] }],
  ])('refuses %j', (value) => {
    expect(readAccess(value).ok).toBe(false);
  });
});

describe('describeAccess', () => {
  it('says all of it in words', () => {
    expect(
      describeAccess(access('editor', [{ ...admissions, publish: false }], ['contact']), null),
    ).toEqual({
      role: 'Editor',
      change: ['pages, in admissions; publishing needs approval'],
      forms: ['contact'],
    });
    expect(describeAccess(access('admin'), null).forms).toEqual(['Every form']);
    expect(describeAccess(access('viewer'), null)).toEqual({
      role: 'Viewer',
      change: ['Nothing'],
      forms: ['No forms'],
    });
  });
});
