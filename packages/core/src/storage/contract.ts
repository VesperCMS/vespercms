import { gitBlobSha } from './git-blob-sha.ts';
import type { StorageAdapter } from './types.ts';

/**
 * The behavior every storage adapter must share, as a reusable test suite.
 * Local, GitHub and cloud adapters all run it, so "a save is atomic" and
 * "a stale version is a conflict" mean the same thing in every mode.
 *
 * The test framework is passed in, so core imports none.
 */
export type ContractHarness = {
  describe: (name: string, body: () => void) => void;
  it: (name: string, body: () => Promise<void>) => void;
  equal: (actual: unknown, expected: unknown, message?: string) => void;
};

export type AdapterFactory = (initial: Record<string, string>) => Promise<StorageAdapter>;

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const bytes = (text: string) => encoder.encode(text);
const message = { summary: 'Test save' };

export function runStorageContract(name: string, create: AdapterFactory, t: ContractHarness): void {
  const { describe, it, equal } = t;
  const initial = {
    'src/content/blog/a.md': '---\ntitle: A\n---\n',
    'src/content/blog/b.md': '---\ntitle: B\n---\n',
    'src/data/authors.json': '[]\n',
  };

  describe(`storage contract: ${name}`, () => {
    it('reads files with their git blob SHA as version', async () => {
      const store = await create(initial);
      const file = await store.read('src/content/blog/a.md');
      equal(file && decoder.decode(file.bytes), initial['src/content/blog/a.md']);
      equal(file?.version, await gitBlobSha(bytes(initial['src/content/blog/a.md'])));
      equal(await store.read('src/content/blog/missing.md'), null);
    });

    it('lists files sorted, optionally under a prefix', async () => {
      const store = await create(initial);
      equal(
        (await store.list()).map((entry) => entry.path),
        ['src/content/blog/a.md', 'src/content/blog/b.md', 'src/data/authors.json'],
      );
      equal(
        (await store.list({ prefix: 'src/content/' })).map((entry) => entry.path),
        ['src/content/blog/a.md', 'src/content/blog/b.md'],
      );
    });

    it('commits several files at once and moves head', async () => {
      const store = await create(initial);
      const before = await store.head();
      const result = await store.commit({
        message,
        changes: [
          { op: 'put', path: 'src/content/blog/a.md', bytes: bytes('changed\n') },
          {
            op: 'put',
            path: 'src/content/blog/c.md',
            bytes: bytes('new\n'),
            expectedVersion: null,
          },
          { op: 'delete', path: 'src/content/blog/b.md' },
        ],
      });
      equal(result.ok, true);
      equal((await store.head()).version === before.version, false);
      equal(
        (await store.list({ prefix: 'src/content/' })).map((e) => e.path),
        ['src/content/blog/a.md', 'src/content/blog/c.md'],
      );
      const changed = await store.read('src/content/blog/a.md');
      equal(changed?.version, await gitBlobSha(bytes('changed\n')));
    });

    it('reports a stale expected version as a conflict and writes nothing', async () => {
      const store = await create(initial);
      const before = await store.head();
      const result = await store.commit({
        message,
        changes: [
          { op: 'put', path: 'src/content/blog/b.md', bytes: bytes('fine\n') },
          {
            op: 'put',
            path: 'src/content/blog/a.md',
            bytes: bytes('x\n'),
            expectedVersion: 'not-the-version',
          },
        ],
      });
      equal(result.ok, false);
      equal(result.ok ? null : result.reason, 'conflict');
      equal((await store.head()).version, before.version);
      const untouched = await store.read('src/content/blog/b.md');
      equal(untouched && decoder.decode(untouched.bytes), initial['src/content/blog/b.md']);
    });

    it('refuses to create a file that already exists when told it must not', async () => {
      const store = await create(initial);
      const result = await store.commit({
        message,
        changes: [
          { op: 'put', path: 'src/content/blog/a.md', bytes: bytes('x'), expectedVersion: null },
        ],
      });
      equal(result.ok ? null : result.reason, 'conflict');
    });

    it('treats deleting a missing file as a conflict', async () => {
      const store = await create(initial);
      const result = await store.commit({
        message,
        changes: [{ op: 'delete', path: 'src/content/blog/zzz.md' }],
      });
      equal(result.ok ? null : result.reason, 'conflict');
    });

    it('moves a file, optionally with new contents, and refuses to overwrite', async () => {
      const store = await create(initial);
      const version = (await store.read('src/content/blog/a.md'))?.version;
      const moved = await store.commit({
        message,
        changes: [
          {
            op: 'move',
            from: 'src/content/blog/a.md',
            to: 'src/content/blog/2026/a.md',
            expectedVersion: version,
          },
        ],
      });
      equal(moved.ok, true);
      equal(await store.read('src/content/blog/a.md'), null);
      equal((await store.read('src/content/blog/2026/a.md'))?.version, version);

      const rewritten = await store.commit({
        message,
        changes: [
          {
            op: 'move',
            from: 'src/content/blog/2026/a.md',
            to: 'src/content/blog/a.md',
            bytes: bytes('moved\n'),
          },
        ],
      });
      equal(rewritten.ok, true);
      const back = await store.read('src/content/blog/a.md');
      equal(back && decoder.decode(back.bytes), 'moved\n');

      const blocked = await store.commit({
        message,
        changes: [{ op: 'move', from: 'src/content/blog/a.md', to: 'src/content/blog/b.md' }],
      });
      equal(blocked.ok ? null : blocked.reason, 'conflict');
    });

    it('lists a file’s versions newest first, across a move, a page at a time', async () => {
      const store = await create(initial);
      // Only where a save makes a version: local mode's git and the cloud's drafts have their own tests.
      if (!store.history || !store.readAt || store.kind === 'cloud') return;
      const page = `---\ntitle: A\n---\n${'A line that stays as it is.\n'.repeat(8)}`;
      const put = (path: string, text: string) => ({
        op: 'put' as const,
        path,
        bytes: bytes(text),
      });
      const save = (summary: string, changes: Parameters<typeof store.commit>[0]['changes']) =>
        store.commit({
          message: { summary, trailers: { 'Vesper-Collection': 'blog' } },
          changes,
        });
      await save('One', [put('src/content/blog/a.md', page)]);
      await save('Other', [put('src/content/blog/b.md', 'b\n')]);
      await save('Move', [
        {
          op: 'move',
          from: 'src/content/blog/a.md',
          to: 'src/content/blog/2026/a.md',
          bytes: bytes(`${page}After a move.\n`),
        },
      ]);
      await save('Two', [put('src/content/blog/2026/a.md', `${page}Later.\n`)]);
      const { versions, more } = await store.history('src/content/blog/2026/a.md');
      equal(
        versions.map((v) => [v.path, v.summary, v.studio]),
        [
          ['src/content/blog/2026/a.md', 'Two', true],
          ['src/content/blog/2026/a.md', 'Move', true],
          ['src/content/blog/a.md', 'One', true],
          ['src/content/blog/a.md', versions[3]?.summary, false],
        ],
        'every version, under the name it had, and none of another file’s',
      );
      equal(more, false);
      const at = async (i: number) => {
        const version = versions[i];
        const file = version ? await store.readAt?.(version.path, version.commit) : null;
        equal(file?.version, version?.version, 'the version is its bytes’ blob SHA');
        return file && decoder.decode(file.bytes);
      };
      equal(await at(0), `${page}Later.\n`);
      equal(await at(2), page);
      equal(await at(3), initial['src/content/blog/a.md']);

      const first = await store.history('src/content/blog/2026/a.md', { limit: 2 });
      equal([first.versions.length, first.more], [2, true]);
      const last = first.versions[1];
      const rest = await store.history(last?.path ?? '', { from: last?.commit ?? '' });
      equal(
        rest.versions.map((v) => v.summary),
        versions.slice(1).map((v) => v.summary),
        'going on from a version starts with it',
      );
      equal((await store.history('src/content/blog/none.md')).versions, []);
      equal(await store.readAt('src/content/blog/a.md', '0'.repeat(40)), null);
    });

    it('lists deleted files, and reads them as they last were', async () => {
      const store = await create(initial);
      if (!store.removed || !store.readAt || store.kind === 'cloud') return;
      await store.commit({
        message,
        changes: [{ op: 'delete', path: 'src/content/blog/b.md' }],
      });
      await store.commit({
        message,
        changes: [{ op: 'delete', path: 'src/data/authors.json' }],
      });
      await store.commit({
        message,
        changes: [{ op: 'move', from: 'src/content/blog/a.md', to: 'src/content/blog/c.md' }],
      });
      const { files, next } = await store.removed('src/content/blog/');
      equal(
        files.map((file) => file.path),
        ['src/content/blog/b.md'],
        'under the folder asked for, and nothing that only moved',
      );
      equal(next, undefined);
      const [file] = files;
      const read = file ? await store.readAt(file.path, file.commit) : null;
      equal(read && decoder.decode(read.bytes), initial['src/content/blog/b.md']);
      equal(read?.version, file?.version);
    });

    it('rejects invalid paths and paths repeated in one save', async () => {
      const store = await create(initial);
      for (const path of ['../outside.md', '/abs.md', 'src\\win.md', 'src//double.md', 'C:/x.md']) {
        const result = await store.commit({
          message,
          changes: [{ op: 'put', path, bytes: bytes('x') }],
        });
        equal(result.ok ? null : result.reason, 'rejected', path);
      }
      const repeated = await store.commit({
        message,
        changes: [
          { op: 'put', path: 'src/x.md', bytes: bytes('1') },
          { op: 'delete', path: 'src/x.md' },
        ],
      });
      equal(repeated.ok ? null : repeated.reason, 'rejected');
    });
  });
}
