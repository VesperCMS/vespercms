import { execFile } from 'node:child_process';
import {
  isCommit,
  madeBy,
  normalizePath,
  gitBlobSha,
  type FileVersion,
  type RemovedFile,
  type StorageAdapter,
} from '@vespercms/core';

/*
 * Earlier versions in local mode: the site's own git repository, read with
 * the git on this computer (DECISIONS.md, "History comes from git in every
 * mode"). No shell, and every path after `--`. A site with no git has none.
 */

export type GitHistory = Required<Pick<StorageAdapter, 'history' | 'readAt' | 'removed'>>;

/** How many versions, or commits that deleted something, a page holds. */
const PAGE = 20;

/** The history of the site at `root`, or null when it isn't in a git repository. */
export async function gitHistory(root: string): Promise<GitHistory | null> {
  const run = (args: string[]) => git(root, args);
  let prefix: string;
  try {
    prefix = (await run(['rev-parse', '--show-prefix'])).toString('utf8').trim();
  } catch {
    return null;
  }
  const inSite = (path: string) => (path.startsWith(prefix) ? path.slice(prefix.length) : null);

  const log = async (args: string[], from: string | undefined, paths: string[]) => {
    if (from !== undefined && !isCommit(from)) return [];
    try {
      const out = await run([
        '-c',
        'log.showRoot=true',
        'log',
        '--raw',
        '--no-abbrev',
        '-M',
        '-z',
        `--format=${START}%H${FIELD}%P${FIELD}%an${FIELD}%cI${FIELD}%B${FIELD}`,
        ...args,
        ...(from === undefined ? [] : [from]),
        '--',
        ...paths,
      ]);
      return recordsOf(out.toString('utf8'));
    } catch {
      // Nothing committed yet.
      return [];
    }
  };

  return {
    async history(path, options = {}) {
      const limit = options.limit ?? PAGE;
      const name = normalizePath(path);
      const records = await log(
        ['--follow', `--max-count=${String(limit + 1)}`],
        options.from,
        // Literal: a file named `[slug].md` is itself, not a pattern.
        [name],
      );
      const versions = records.flatMap((record): FileVersion[] => {
        const change = record.changes.at(-1);
        const at = change && inSite(change.path);
        if (!change || at === null || at === undefined || change.status === 'D') return [];
        return [
          {
            commit: record.commit,
            path: at,
            version: change.version,
            at: record.at,
            ...madeBy(record.message, record.author),
          },
        ];
      });
      return { versions: versions.slice(0, limit), more: records.length > limit };
    },

    async readAt(path, commit) {
      const name = normalizePath(path);
      if (!isCommit(commit)) return null;
      try {
        const bytes = new Uint8Array(await run(['cat-file', 'blob', `${commit}:${prefix}${name}`]));
        return { path: name, bytes, version: await gitBlobSha(bytes) };
      } catch {
        return null;
      }
    },

    async removed(under, options = {}) {
      const folder = under.replace(/\/+$/, '');
      const records = await log(
        ['--diff-filter=D', `--max-count=${String(PAGE + 1)}`],
        options.from,
        [folder || '.'],
      );
      const files = records.slice(0, PAGE).flatMap((record) =>
        record.changes.flatMap((change): RemovedFile[] => {
          const path = inSite(change.path);
          const [parent] = record.parents;
          if (change.status !== 'D' || path === null || !parent || !path.startsWith(under))
            return [];
          const { by } = madeBy(record.message, record.author);
          return [{ path, commit: parent, version: change.before, at: record.at, by }];
        }),
      );
      const next = records[PAGE]?.commit;
      return { files, ...(next ? { next } : {}) };
    },
  };
}

// Control characters no commit message holds: git's own `-z` ends every field with a NUL.
const START = '%x1e';
const FIELD = '%x1f';

type Change = { status: string; before: string; version: string; path: string };
type Record = {
  commit: string;
  parents: string[];
  author: string;
  at: string;
  message: string;
  changes: Change[];
};

function recordsOf(out: string): Record[] {
  return out
    .split('\x1e')
    .slice(1)
    .map((record) => {
      const [commit = '', parents = '', author = '', at = '', message = '', raw = ''] =
        record.split('\x1f');
      const changes = [
        ...raw.matchAll(
          // eslint-disable-next-line no-control-regex
          /:\d+ \d+ ([0-9a-f]+) ([0-9a-f]+) ([A-Z])\d*\0([^\0]+)\0(?:([^:\0][^\0]*)\0)?/g,
        ),
      ].map(([, before = '', version = '', status = '', from = '', to]): Change => ({
        status,
        before,
        version,
        // A move or a copy names both files; the version is the second's.
        path: (status === 'R' || status === 'C') && to !== undefined ? to : from,
      }));
      return {
        commit,
        parents: parents.split(' ').filter(Boolean),
        author,
        at: new Date(at).toISOString(),
        message,
        changes,
      };
    });
}

function git(cwd: string, args: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      ['--literal-pathspecs', ...args],
      {
        cwd,
        encoding: 'buffer',
        timeout: 20_000,
        maxBuffer: 128 * 1024 * 1024,
        windowsHide: true,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
      },
      (error, stdout) => {
        if (error) reject(new Error(error.message));
        else resolve(stdout);
      },
    );
  });
}
