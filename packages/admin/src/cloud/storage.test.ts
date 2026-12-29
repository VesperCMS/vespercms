import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CloudClient,
  ContentService,
  authorizeUrl,
  createDpopKey,
  createPkce,
  type Manifest,
} from '@vespercms/core';
import { runStorageContract } from '@vespercms/core/testing';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createCloudFake } from '../../../../scripts/cloud-fake.mjs';
import { createGitHubFake } from '../../../../scripts/github-fake.mjs';
import { contentFiles } from './connection.ts';
import { CloudStorage } from './storage.ts';

// The cloud's storage keeps the same contract as every other adapter: a
// draft save is atomic, and a stale version is a conflict.

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

const manifest = {
  version: 1,
  site: { srcDir: 'src', contentConfig: 'src/content.config.ts' },
  collections: [],
} as unknown as Manifest;
const ORIGIN = 'https://site.example';

async function signedIn(initial: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-cloud-storage-'));
  dirs.push(dir);
  const github = createGitHubFake({ dir: join(dir, 'repo.git'), login: 'vesper[bot]' });
  if (Object.keys(initial).length > 0) github.commitFiles(initial, 'Seed');
  const cloud = createCloudFake({
    github,
    manifest,
    site: { id: 'site_test', name: 'Test', origins: [ORIGIN] },
    people: [{ id: 'u_admin', name: 'Ada', email: 'ada@example.edu', role: 'admin' }],
  });
  const { verifier, challenge } = await createPkce();
  const redirectUri = `${ORIGIN}/admin/`;
  const back = await cloud.fetch(
    authorizeUrl(cloud.settings, { redirectUri, state: 'st_test', challenge }),
  );
  const location = back.headers.get('location') ?? '';
  const code = new URLSearchParams(location.slice(location.indexOf('?') + 1)).get('code') ?? '';
  const client = new CloudClient({
    settings: cloud.settings,
    key: await createDpopKey(),
    fetch: cloud.fetch,
  });
  await client.exchangeCode({ code, verifier, redirectUri });
  return { github, cloud, client };
}

runStorageContract(
  'cloud drafts',
  async (initial) => {
    const { client } = await signedIn(initial);
    return new CloudStorage({ client, snapshotTtlMs: 0 });
  },
  {
    describe,
    it,
    equal: (actual, expected, message) => {
      expect(actual, message).toEqual(expected);
    },
  },
);

/** A cache whose answers each come in a task of their own, as IndexedDB's do. */
function slowCache() {
  const kept = new Map<string, Uint8Array>();
  let turn = 0;
  return {
    kept,
    get: (sha: string) =>
      new Promise<Uint8Array | undefined>((resolve) => {
        setTimeout(() => {
          resolve(kept.get(sha));
        }, turn++ % 5);
      }),
    put: (sha: string, bytes: Uint8Array) => {
      kept.set(sha, bytes);
      return Promise.resolve();
    },
  };
}

describe('a long list', () => {
  const events = Object.fromEntries(
    Array.from({ length: 230 }, (_, i) => [
      `src/content/events/e${String(i)}.md`,
      `---\ntitle: Event ${String(i)}\n---\n`,
    ]),
  );
  const site = {
    ...manifest,
    collections: [
      {
        name: 'events',
        label: 'Events',
        editable: true,
        source: {
          loader: 'glob',
          base: 'src/content/events',
          pattern: '**/*.md',
          formats: ['md'],
        },
        fields: [],
        presentation: {},
      },
    ],
  } as unknown as Manifest;

  it('is read 100 files to a request, not one by one', async () => {
    const { client } = await signedIn(events);
    const asked = vi.spyOn(client, 'blobs');
    const storage = new CloudStorage({ client, cache: slowCache() });
    const content = new ContentService(storage, site);
    expect(await content.listEntries('events')).toHaveLength(230);
    expect(asked.mock.calls.map(([versions]) => versions.length)).toEqual([100, 100, 30]);
    // Kept in the browser, the next visit asks for nothing.
    await content.listEntries('events');
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it('opened while its files are fetched ahead waits for the same requests', async () => {
    const { client } = await signedIn({ ...events, 'src/pages/index.astro': '<p>Hi</p>' });
    const asked = vi.spyOn(client, 'blobs');
    const cache = slowCache();
    const storage = new CloudStorage({ client, cache });
    const warming = storage.warm(contentFiles(site));
    const list = await new ContentService(storage, site).listEntries('events');
    await warming;
    expect(list).toHaveLength(230);
    const versions = asked.mock.calls.flatMap(([batch]) => batch);
    expect(new Set(versions).size).toBe(versions.length);
    expect(asked.mock.calls.length).toBeLessThanOrEqual(4);
    // Only the entries' own files, never the site's code.
    expect(cache.kept.size).toBe(230);
  });

  it('fails when the cloud can’t send its files, rather than leaving them out', async () => {
    const { client } = await signedIn(events);
    const asked = vi.spyOn(client, 'blobs').mockRejectedValueOnce(new Error('down'));
    const content = new ContentService(new CloudStorage({ client, cache: slowCache() }), site);
    await expect(content.listEntries('events')).rejects.toThrow('down');
    asked.mockRestore();
    expect(await content.listEntries('events')).toHaveLength(230);
  });
});

describe('cloud storage', () => {
  it('keeps saves as drafts the published site doesn’t see', async () => {
    const { github, client } = await signedIn({ 'src/content/blog/a.md': 'A\n' });
    const storage = new CloudStorage({ client, snapshotTtlMs: 0 });
    const file = await storage.read('src/content/blog/a.md');
    const result = await storage.commit({
      changes: [
        {
          op: 'put',
          path: 'src/content/blog/a.md',
          bytes: new TextEncoder().encode('A2\n'),
          expectedVersion: file?.version ?? null,
        },
      ],
      message: { summary: 'Update A' },
    });
    expect(result.ok).toBe(true);
    const read = await storage.read('src/content/blog/a.md');
    expect(new TextDecoder().decode(read?.bytes)).toBe('A2\n');
    expect(new TextDecoder().decode(github.files()['src/content/blog/a.md'])).toBe('A\n');
    expect((await storage.drafts()).drafts.map((d) => d.summary)).toEqual(['Update A']);
  });

  it('sends a held upload with the next save, as one draft', async () => {
    const { client } = await signedIn({ 'src/content/blog/a.md': 'A\n' });
    const storage = new CloudStorage({ client, snapshotTtlMs: 0 });
    await storage.commit({
      changes: [
        {
          op: 'put',
          path: 'src/assets/blog/a.jpg',
          bytes: new Uint8Array([1, 2]),
          expectedVersion: null,
        },
      ],
      message: { summary: 'Add a.jpg' },
      defer: true,
    });
    expect((await storage.drafts()).drafts).toEqual([]);
    expect((await storage.read('src/assets/blog/a.jpg'))?.bytes).toEqual(new Uint8Array([1, 2]));
    await storage.commit({
      changes: [
        { op: 'put', path: 'src/content/blog/a.md', bytes: new TextEncoder().encode('A2\n') },
      ],
      message: { summary: 'Update A' },
    });
    const { drafts } = await storage.drafts();
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.files.map((f) => f.path).sort()).toEqual([
      'src/assets/blog/a.jpg',
      'src/content/blog/a.md',
    ]);
  });

  it('fails a read when the cloud can’t be reached, rather than calling the file missing', async () => {
    const { cloud, client } = await signedIn({ 'src/content/blog/a.md': 'A\n' });
    const storage = new CloudStorage({ client, snapshotTtlMs: 60_000 });
    await storage.list();
    const original = cloud.handle;
    cloud.state.down = true;
    const down = new CloudStorage({
      client: new CloudClient({
        settings: cloud.settings,
        key: await createDpopKey(),
        fetch: () => Promise.reject(new TypeError('Failed to fetch')),
        tokens: { access: 'a', refresh: 'r', expiresAt: Date.now() + 600_000 },
      }),
    });
    await expect(down.read('src/content/blog/a.md')).rejects.toThrow('Failed to fetch');
    expect(original).toBe(cloud.handle);
  });
});

describe('a save with something else under way', () => {
  const path = 'src/content/blog/a.md';
  const upload = 'src/assets/a.png';
  const bytes = (value: string) => new TextEncoder().encode(value);
  const edit = (value: string) => ({
    changes: [{ op: 'put' as const, path, bytes: bytes(value) }],
    message: { summary: 'Edit' },
  });

  it('is seen at once, though the drafts were being read as it was made', async () => {
    const { client } = await signedIn({ [path]: 'one' });
    const storage = new CloudStorage({ client });
    // Read before the save, and answered after it: what the studio asks as someone else saves.
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const drafts = client.drafts.bind(client);
    vi.spyOn(client, 'drafts').mockImplementationOnce(async () => {
      const before = await drafts();
      await held;
      return before;
    });
    const reading = storage.drafts();
    const saved = storage.commit(edit('two'));
    await vi.waitFor(async () => {
      expect((await drafts()).drafts).toHaveLength(1);
    });
    setTimeout(answer, 20);
    expect(await saved).toMatchObject({ ok: true });
    await reading;
    const read = await storage.read(path);
    expect(new TextDecoder().decode(read?.bytes)).toBe('two');
  });

  it('keeps an upload chosen meanwhile for the next save', async () => {
    const { client } = await signedIn({ [path]: 'one' });
    const storage = new CloudStorage({ client });
    const saving = storage.commit(edit('two'));
    await storage.commit({
      changes: [{ op: 'put', path: upload, bytes: bytes('png') }],
      message: { summary: 'Upload' },
      defer: true,
    });
    await saving;
    expect(await storage.read(upload)).not.toBeNull();
    await storage.commit(edit('three'));
    const { drafts } = await client.drafts();
    expect(drafts.flatMap((d) => d.files.map((f) => f.path)).sort()).toEqual([upload, path].sort());
  });
});
