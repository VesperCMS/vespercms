import {
  gitBlobSha,
  type CollectionManifest,
  type Draft,
  type DraftFile,
  type FieldModel,
  type Manifest,
} from '@vespercms/core';
import { describe, expect, it } from 'vitest';
import type { CloudStorage } from '../cloud/storage.ts';
import { fakeApi } from '../test/helpers.tsx';
import { changeWords, readChanges } from './load.ts';
import type { Run } from './words.ts';

const field = (path: string[], kind: FieldModel['kind'], more: Partial<FieldModel> = {}) => ({
  path,
  kind,
  required: false,
  label: (path.at(-1) ?? '').replace(/^./, (c) => c.toUpperCase()),
  ...more,
});

const events = {
  name: 'events',
  label: 'Events',
  editable: true,
  source: { loader: 'glob', base: 'src/content/events', pattern: '**/*.md', formats: ['md'] },
  presentation: { url: '/events/:id', entryName: 'event' },
  fields: [
    field(['title'], 'string'),
    field(['starts'], 'date'),
    field(['free'], 'boolean'),
    field(['place'], 'object', {
      children: [field(['place', 'city'], 'string'), field(['place', 'room'], 'string')],
    }),
    field(['picture'], 'image'),
    field(['host'], 'string', { reference: { collection: 'people' } }),
    field(['steps'], 'array', {
      children: [
        field(['steps', '[]'], 'object', {
          children: [
            field(['steps', '[]', 'name'], 'string'),
            field(['steps', '[]', 'text'], 'string'),
          ],
        }),
      ],
    }),
  ],
} as unknown as CollectionManifest;
const people = {
  name: 'people',
  label: 'People',
  editable: true,
  source: { loader: 'file', path: 'src/content/people.yaml', format: 'yaml' },
  presentation: { entryName: 'person' },
  fields: [field(['name'], 'string')],
} as unknown as CollectionManifest;
const manifest = {
  site: { srcDir: 'src', timeZone: 'America/New_York' },
  collections: [events, people],
} as unknown as Manifest;

/** Drafts of these files, each from `before` (null: new) to `after` (null: deleted). */
async function read(files: Record<string, [before: string | null, after: string | null]>) {
  const bytes = new Map<string, Uint8Array>();
  const keep = async (text: string) => {
    const data = new TextEncoder().encode(text);
    const version = await gitBlobSha(data);
    bytes.set(version, data);
    return version;
  };
  const drafted: DraftFile[] = [];
  for (const [path, [before, after]] of Object.entries(files)) {
    const base = before === null ? null : await keep(before);
    if (after !== null)
      drafted.push({ op: 'put', path, version: await keep(after), size: after.length, base });
    else if (base !== null) drafted.push({ op: 'delete', path, base });
  }
  const storage = {
    fileOf: (path: string, version: string) =>
      Promise.resolve({ path, version, bytes: bytes.get(version) ?? new Uint8Array() }),
  } as unknown as CloudStorage;
  const api = fakeApi({
    entries: {
      people: [
        { id: 'ines', title: 'Ines Rowe' },
        { id: 'devon', title: 'Devon Ash' },
      ] as never,
    },
  });
  return readChanges({ api, manifest, storage }, [{ id: 'd_1', files: drafted } as Draft]);
}

const text = (runs: Run[] | null) =>
  runs && runs.map((run) => (run.changed ? `[${run.text}]` : run.text)).join('');
/** One entry's changes, each `[label, [before, after], …]`. */
const said = (changed: Awaited<ReturnType<typeof read>>, at = 0) =>
  changed.items[at]?.fields.map((one) => [
    one.label,
    ...one.parts.map((part) => [text(part.before), text(part.after)]),
  ]);

const event = 'src/content/events/quartet.md';
const entry = (front: string, body = 'Doors open at seven.') => `---\n${front}\n---\n\n${body}\n`;

describe('readChanges', () => {
  it('says each field that changes, in words', async () => {
    const changed = await read({
      [event]: [
        entry(
          'title: The Quartet\nstarts: 2027-02-06\nfree: true\nplace:\n  city: Dublin\n  room: Mill\nhost: ines',
        ),
        entry(
          'title: The Quartet\nstarts: 2027-02-13\nfree: false\nplace:\n  city: Dublin\n  room: Barn\nhost: devon',
          'Doors and the bar open at seven.',
        ),
      ],
    });
    expect(changed.items).toHaveLength(1);
    expect(changed.items[0]).toMatchObject({
      title: 'The Quartet',
      kind: 'Event',
      state: 'changed',
      published: '/events/quartet/',
      route: { screen: 'edit', collection: 'events', id: 'quartet' },
    });
    expect(said(changed)).toEqual([
      ['Starts', ['Sat, February [6], 2027', 'Sat, February [13], 2027']],
      ['Free', ['[Yes]', '[No]']],
      ['Place: Room', ['[Mill]', '[Barn]']],
      ['Host', ['[Ines Rowe]', '[Devon Ash]']],
      ['Body', ['Doors open at seven.', 'Doors [and the bar] open at seven.']],
    ]);
  });

  it('says a time to go live in the site’s zone, and that it changed', async () => {
    const changed = await read({
      [event]: [
        entry('title: A\nstarts: 2027-02-06T14:00:00Z'),
        entry('title: A\nstarts: 2027-02-06T15:00:00Z'),
      ],
    });
    expect(said(changed)?.[0]?.[1]).toEqual([
      expect.stringContaining('[9]:00'),
      expect.stringContaining('[10]:00'),
    ]);
  });

  it('gives a list’s items that differ, whole enough to approve', async () => {
    const steps = (second: string, more = '') =>
      entry(
        `title: A\nsteps:\n  - name: Dig\n    text: Dig a hole.\n  - name: Plant\n    text: ${second}${more}`,
      );
    const changed = await read({
      [event]: [
        steps('Put the bulb in.'),
        steps('Put the big bulb in.', '\n  - name: Wait\n    text: Until spring.'),
      ],
    });
    expect(said(changed)).toEqual([
      [
        'Steps',
        ['Name: Plant\nText: Put the bulb in.', 'Name: Plant\nText: Put the [big] bulb in.'],
        [null, '[Name: Wait\nText: Until spring.]'],
      ],
    ]);
  });

  it('shows both pictures, and says when only the crop differs', async () => {
    const picture = (src: string, more = '') =>
      entry(`title: A\npicture:\n  src: ../../assets/${src}\n  alt: A cello${more}`);
    const other = await read({ [event]: [picture('a.jpg'), picture('b.jpg')] });
    expect(other.items[0]?.fields[0]?.pictures).toEqual({
      before: 'src/assets/a.jpg',
      after: 'src/assets/b.jpg',
    });
    const cropped = await read({
      [event]: [picture('a.jpg'), picture('a.jpg', '\n  focalPoint: { x: 0.1, y: 0.2 }')],
    });
    expect(cropped.items[0]?.fields[0]?.note).toContain('focal point or crop');
  });

  it('never leaves out a value it has no field for', async () => {
    const changed = await read({
      [event]: [entry('title: A'), entry('title: A\nextra:\n  deep: 1')],
    });
    expect(said(changed)).toEqual([['Extra', [null, '[{"deep":1}]']]]);
  });

  it('shows all of a new entry, and none of a deleted one', async () => {
    const changed = await read({
      'src/content/events/new.md': [null, entry('title: New one\nfree: false')],
      [event]: [entry('title: Old one', 'Long gone.'), null],
    });
    // In one draft the two could be a move, but they're nothing alike.
    expect(changed.items.map((item) => [item.title, item.state])).toEqual([
      ['New one', 'new'],
      ['Old one', 'deleted'],
    ]);
    expect(said(changed)).toEqual([
      ['Title', [null, 'New one']],
      ['Free', [null, 'No']],
      ['Body', [null, 'Doors open at seven.']],
    ]);
    expect(changed.items.map(changeWords)).toEqual(['New', 'To be deleted']);
  });

  it('follows an entry to its new address', async () => {
    const changed = await read({
      [event]: [entry('title: A'), null],
      'src/content/events/2027/quartet.md': [null, entry('title: A')],
      'vesper.redirects.yaml': [null, 'redirects: []\n'],
    });
    expect(said(changed)).toEqual([['Address', ['[/events/quartet/]', '[/events/2027/quartet/]']]]);
    expect(changed.others).toEqual(['The site’s redirects']);
  });

  it('finds the entry that changed in a file of many', async () => {
    const file = (last: string) => `ines:\n  name: Ines Rowe\ndevon:\n  name: ${last}\n`;
    const changed = await read({ 'src/content/people.yaml': [file('Devon'), file('Devon Ash')] });
    expect(changed.items).toHaveLength(1);
    expect(said(changed)).toEqual([['Name', ['Devon', 'Devon [Ash]']]]);
  });

  it('names what goes along with an entry', async () => {
    const changed = await read({
      'src/assets/a.jpg': [null, 'x'],
      'src/content/events/_order.yaml': ['a\n', 'b\n'],
    });
    expect(changed.items).toEqual([]);
    expect(changed.others).toEqual(['a.jpg, added', 'The order of Events']);
  });
});
