import { describe, expect, it } from 'vitest';
import type { CollectionManifest, Manifest } from '../manifest/types.ts';
import { MemoryStorage } from '../storage/memory.ts';
import { decodeData } from './protocol.ts';
import { ContentService } from './service.ts';

/* An entry's earlier versions, and bringing entries back (DECISIONS.md, "History comes from git in every mode"). */

const pages: CollectionManifest = {
  name: 'pages',
  label: 'Pages',
  editable: true,
  source: {
    loader: 'glob',
    base: 'src/content/pages',
    pattern: '**/*.md',
    generateId: 'default',
    formats: ['md'],
  },
  entryKind: 'content',
  fields: [
    { path: ['title'], kind: 'string', required: true, label: 'Title' },
    { path: ['cover'], kind: 'image', required: false, label: 'Cover' },
  ],
  presentation: {},
};
const people: CollectionManifest = {
  name: 'people',
  label: 'People',
  editable: true,
  source: { loader: 'file', path: 'src/data/people.json', format: 'json', customParser: false },
  entryKind: 'data',
  fields: null,
  presentation: {},
};
const manifest: Manifest = {
  manifestVersion: 1,
  generator: { name: 'test', version: '0' },
  hash: 'x',
  site: { srcDir: 'src' },
  collections: [pages, people],
  forms: [],
  diagnostics: [],
};

const encoder = new TextEncoder();
const page = (title: string, body: string, more = '') =>
  `---\ntitle: ${title} # as printed\n${more}---\n\n${body}\n`;

async function setup(files: Record<string, string>) {
  const storage = await MemoryStorage.create(files);
  const service = new ContentService(storage, manifest, {
    validate: (_name, data) =>
      Promise.resolve(data.title === '' ? [{ path: ['title'], message: 'Needed.' }] : []),
  });
  const put = (path: string, text: string | null) =>
    storage.commit({
      message: { summary: 'Update', trailers: { 'Vesper-Collection': 'pages' } },
      changes: [
        text === null ? { op: 'delete', path } : { op: 'put', path, bytes: encoder.encode(text) },
      ],
    });
  const text = async (path: string) => {
    const file = await storage.read(path);
    return file && new TextDecoder().decode(file.bytes);
  };
  return { storage, service, put, text };
}

const FAIR = 'src/content/pages/fair.md';

describe('an entry’s history', () => {
  it('says what changed in each version, and which are an older one again', async () => {
    const { service, put } = await setup({ [FAIR]: page('Fair', 'One.') });
    await put(FAIR, page('Fair', 'Two.'));
    await put(FAIR, page('Summer fair', 'Two.', 'cover: ./a.png\n'));
    await put(FAIR, page('Fair', 'Two.'));
    const history = await service.history('pages', 'fair');
    expect(history?.next).toBeUndefined();
    expect(
      history?.versions.map((v) => [v.changed, v.bodyChanged, v.first, v.restores?.commit]),
    ).toEqual([
      [['title', 'cover'], false, false, history?.versions[2]?.commit],
      [['title', 'cover'], false, false, undefined],
      [[], true, false, undefined],
      [[], false, true, undefined],
    ]);
    const second = history?.versions[1]?.entry;
    expect(second?.status).toBe('read-only');
    expect(decodeData(second?.data)).toEqual({ title: 'Summer fair', cover: './a.png' });
    expect(second?.body).toContain('Two.');
    expect(await service.history('pages', 'none')).toBeNull();
  });

  it('goes on in pages, and no version is missed or repeated between them', async () => {
    const { service, put } = await setup({ [FAIR]: page('Fair', 'Start.') });
    for (let i = 0; i < 24; i++) await put(FAIR, page('Fair', `Line ${String(i)}.`));
    const one = await service.history('pages', 'fair');
    expect(one?.versions).toHaveLength(19);
    const two = await service.history('pages', 'fair', one?.next);
    expect(two?.next).toBeUndefined();
    const bodies = [...(one?.versions ?? []), ...(two?.versions ?? [])].map((v) =>
      v.entry.body?.trim(),
    );
    expect(bodies).toEqual([
      ...Array.from({ length: 24 }, (_, i) => `Line ${String(23 - i)}.`),
      'Start.',
    ]);
    expect(two?.versions.every((v) => v.first || v.bodyChanged)).toBe(true);
  });

  it('reads a moved page’s pictures from where it is now', async () => {
    const { service, storage } = await setup({
      'src/content/pages/old/fair.md': page(
        'Fair',
        '![Barn](../../../assets/a.png)',
        'cover: ../../../assets/a.png\n',
      ),
    });
    await storage.commit({
      message: { summary: 'Move' },
      changes: [{ op: 'move', from: 'src/content/pages/old/fair.md', to: FAIR }],
    });
    const history = await service.history('pages', 'fair');
    expect(history?.versions.map((v) => [v.moved, v.first])).toEqual([
      [true, false],
      [false, true],
    ]);
    const before = history?.versions[1]?.entry;
    expect(decodeData(before?.data).cover).toBe('../../assets/a.png');
    expect(before?.body).toContain('](../../assets/a.png)');
  });

  it('lists only an entry’s own changes where one file holds many', async () => {
    const file = 'src/data/people.json';
    const list = (ana: string, ben: string | null) =>
      `${JSON.stringify([{ id: 'ana', name: ana }, ...(ben ? [{ id: 'ben', name: ben }] : [])], null, 2)}\n`;
    const { service, put } = await setup({ [file]: list('Ana', 'Ben') });
    await put(file, list('Ana', 'Benjamin'));
    await put(file, list('Ana B', 'Benjamin'));
    await put(file, list('Ana C', null));
    const ana = await service.history('people', 'ana');
    expect(ana?.versions.map((v) => decodeData(v.entry.data).name)).toEqual([
      'Ana C',
      'Ana B',
      'Ana',
    ]);
    const { entries } = await service.removedEntries('people');
    expect(entries.map((e) => [e.id, e.title])).toEqual([['ben', 'Benjamin']]);
    const back = await service.restoreEntry({
      collection: 'people',
      id: 'ben',
      path: file,
      commit: entries[0]?.commit ?? '',
    });
    expect(back).toMatchObject({ ok: true, id: 'ben' });
    const read = await service.readEntry('people', 'ben');
    expect(decodeData(read?.data).name).toBe('Benjamin');
  });
});

describe('restoring', () => {
  it('brings back the pictures a restored version uses, in the same save', async () => {
    const { service, storage, put } = await setup({
      [FAIR]: page('Fair', '![Barn](../../assets/b%20c.png)', 'cover: ../../assets/a.png\n'),
      'src/assets/a.png': 'A',
      'src/assets/b c.png': 'B',
      'src/secret.ts': 'code',
    });
    await put(FAIR, page('Fair', 'Nothing.'));
    await put('src/assets/a.png', null);
    await put('src/assets/b c.png', null);
    const old = (await service.history('pages', 'fair'))?.versions[1];
    const now = await service.readEntry('pages', 'fair');
    const saved = await service.saveEntry({
      collection: 'pages',
      id: 'fair',
      version: now?.version ?? '',
      data: old?.entry.data,
      body: old?.entry.body ?? '',
      restoredFrom: old?.commit ?? '',
    });
    expect(saved.ok).toBe(true);
    expect((await storage.list({ prefix: 'src/assets/' })).map((f) => f.path)).toEqual([
      'src/assets/a.png',
      'src/assets/b c.png',
    ]);
    expect(storage.commits.at(-1)?.changes).toHaveLength(3);
  });

  it('brings a deleted entry back to its place, byte for byte', async () => {
    const { service, put, text } = await setup({
      [FAIR]: page('Fair', '![A](../../assets/a.png)'),
      'src/content/pages/kept.md': page('Kept', 'K'),
      'src/assets/a.png': 'A',
    });
    const before = await text(FAIR);
    await put(FAIR, null);
    await put('src/assets/a.png', null);
    await put('src/content/pages/kept.md', null);
    await put('src/content/pages/kept.md', page('Kept', 'K'));
    const { entries, next } = await service.removedEntries('pages');
    expect(next).toBeUndefined();
    expect(entries.map((e) => [e.id, e.title, e.entry.status])).toEqual([
      ['fair', 'Fair', 'read-only'],
    ]);
    const request = {
      collection: 'pages',
      id: 'fair',
      path: FAIR,
      commit: entries[0]?.commit ?? '',
    };
    expect(await service.restoreEntry(request)).toMatchObject({ ok: true, id: 'fair', path: FAIR });
    expect(await text(FAIR)).toBe(before);
    expect(await text('src/assets/a.png')).toBe('A');
    expect((await service.removedEntries('pages')).entries).toEqual([]);
    expect(await service.restoreEntry(request)).toMatchObject({ ok: false, reason: 'conflict' });
    expect(await service.restoreEntry({ ...request, path: 'src/assets/a.png' })).toMatchObject({
      ok: false,
    });
  });

  it('refuses a deleted entry that the site couldn’t be built with', async () => {
    const { service, put, text } = await setup({ [FAIR]: "---\ntitle: ''\n---\n" });
    await put(FAIR, null);
    const { entries } = await service.removedEntries('pages');
    const back = await service.restoreEntry({
      collection: 'pages',
      id: 'fair',
      path: FAIR,
      commit: entries[0]?.commit ?? '',
    });
    expect(back).toMatchObject({ ok: false, reason: 'invalid' });
    expect(await text(FAIR)).toBeNull();
  });
});
