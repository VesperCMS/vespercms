import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { gitHistory } from '../src/node/git-history.ts';

/* Local mode's history over a real git repository, with the site in a folder of it. */

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

function repository() {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-history-'));
  dirs.push(dir);
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: dir,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Ada',
        GIT_AUTHOR_EMAIL: 'ada@example.com',
        GIT_COMMITTER_NAME: 'Ada',
        GIT_COMMITTER_EMAIL: 'ada@example.com',
      },
    });
  git('init', '--quiet');
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const commit = (message: string) => {
    git('add', '-A');
    git('commit', '--quiet', '-m', message);
  };
  return { dir, write, commit, site: join(dir, 'site') };
}

const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

describe('history in local mode', () => {
  it('has none outside a git repository', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vesper-no-git-'));
    dirs.push(dir);
    expect(await gitHistory(dir)).toBeNull();
  });

  it('follows a file across a move, and reads each version', async () => {
    const { dir, write, commit, site } = repository();
    const page = 'A line that stays.\n'.repeat(8);
    write('site/src/[a].md', page);
    write('site/src/a.md', 'Matched by the pattern [a].md\n');
    write('outside.md', 'Not the site’s\n');
    commit('One');
    write('site/src/[a].md', `${page}Two\n`);
    commit('Two\n\nMore about it.');
    mkdirSync(join(site, 'src/new'));
    renameSync(join(site, 'src/[a].md'), join(site, 'src/new/a.md'));
    commit('Moved');
    write('site/src/a.md', 'Another file\n');
    commit('Other');
    const history = await gitHistory(site);
    const page1 = await history?.history('src/new/a.md');
    expect(page1?.more).toBe(false);
    expect(page1?.versions.map((v) => [v.path, v.summary, v.by, v.studio])).toEqual([
      ['src/new/a.md', 'Moved', [{ name: 'Ada' }], false],
      ['src/[a].md', 'Two', [{ name: 'Ada' }], false],
      ['src/[a].md', 'One', [{ name: 'Ada' }], false],
    ]);
    const oldest = page1?.versions[2];
    const read = await history?.readAt('src/[a].md', oldest?.commit ?? '');
    expect(text(read?.bytes)).toBe(page);
    expect(read?.version).toBe(oldest?.version);
    const first = await history?.history('src/new/a.md', { limit: 2 });
    expect([first?.versions.length, first?.more]).toEqual([2, true]);
    const last = first?.versions[1];
    const rest = await history?.history(last?.path ?? '', { from: last?.commit ?? '' });
    expect(rest?.versions.map((v) => v.summary)).toEqual(['Two', 'One']);
    expect(await history?.readAt('src/a.md', '--help')).toBeNull();
    await expect(history?.readAt('../outside.md', oldest?.commit ?? '')).rejects.toThrow();
    expect(dir).toBeTruthy();
  });

  it('lists what was deleted, as it last was', async () => {
    const { dir, write, commit, site } = repository();
    write('site/src/blog/a.md', 'A\n');
    write('site/src/blog/b.md', 'B\n');
    write('site/src/other.md', 'O\n');
    commit('Start');
    rmSync(join(dir, 'site/src/blog/a.md'));
    rmSync(join(dir, 'site/src/other.md'));
    commit('Delete');
    const history = await gitHistory(site);
    const { files, next } = (await history?.removed('src/blog/')) ?? { files: [] };
    expect(files.map((file) => file.path)).toEqual(['src/blog/a.md']);
    expect(next).toBeUndefined();
    const read = await history?.readAt('src/blog/a.md', files[0]?.commit ?? '');
    expect(text(read?.bytes)).toBe('A\n');
    expect(read?.version).toBe(files[0]?.version);
  });
});
