import { gitBlobSha } from './git-blob-sha.ts';
import { normalizePath } from './paths.ts';
import { validateChangeSet } from './validate.ts';
import { commitMessage } from './github.ts';
import { VERSIONS_PAGE, madeBy } from './versions.ts';
import type {
  ChangeSet,
  CommitResult,
  FileVersion,
  HistoryPage,
  RemovedFile,
  RemovedPage,
  StorageAdapter,
  StorageEntry,
  StoredFile,
} from './types.ts';

type Stored = { bytes: Uint8Array; version: string };

/** The store as one commit left it. */
type State = {
  commit: string;
  at: string;
  message: string;
  files: Map<string, Stored>;
  /** Where moved files were before, by where they went. */
  moved: Map<string, string>;
};

export type MemoryStorageOptions = {
  /** When a commit is made. Without it each is a day after the one before, so tests can tell them apart. */
  now?: () => Date;
  /** Who made a commit that names nobody. */
  author?: string;
  /** What the first state's commit says. */
  message?: string;
};

const encoder = new TextEncoder();

/**
 * An in-memory adapter: the reference implementation of the storage
 * contract, and the store used by tests and the open demo (`apps/demo`).
 * Commits are atomic: every change is checked before any is applied. Each
 * successful commit is kept in `commits` so tests can assert what a save did.
 */
export class MemoryStorage implements StorageAdapter {
  readonly kind = 'memory' as const;
  readonly commits: ChangeSet[] = [];
  private readonly files = new Map<string, Stored>();
  private version = '';
  /** Every state so far, oldest first, for `history`. */
  private readonly states: State[] = [];
  private readonly options: MemoryStorageOptions;

  private constructor(options: MemoryStorageOptions) {
    this.options = options;
  }

  /** Builds a store from `{ path: contents }`. Strings are stored as UTF-8. */
  static async create(
    initial: Record<string, string | Uint8Array> = {},
    options: MemoryStorageOptions = {},
  ): Promise<MemoryStorage> {
    const store = new MemoryStorage(options);
    for (const [path, contents] of Object.entries(initial)) {
      const bytes = typeof contents === 'string' ? encoder.encode(contents) : contents;
      store.files.set(normalizePath(path), { bytes, version: await gitBlobSha(bytes) });
    }
    store.version = await store.treeVersion();
    await store.keep(options.message ?? 'Start\n', new Map());
    return store;
  }

  head(): Promise<{ version: string }> {
    return Promise.resolve({ version: this.version });
  }

  list(options: { prefix?: string } = {}): Promise<StorageEntry[]> {
    const prefix = options.prefix ? normalizePrefix(options.prefix) : '';
    const entries = [...this.files]
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, file]) => ({ path, version: file.version, size: file.bytes.length }))
      .sort((a, b) => (a.path < b.path ? -1 : 1));
    return Promise.resolve(entries);
  }

  read(path: string): Promise<StoredFile | null> {
    const normalized = normalizePath(path);
    const file = this.files.get(normalized);
    return Promise.resolve(
      file ? { path: normalized, bytes: file.bytes.slice(), version: file.version } : null,
    );
  }

  async commit(changeSet: ChangeSet): Promise<CommitResult> {
    const checked = validateChangeSet(changeSet, (path) => this.files.get(path)?.version ?? null);
    if (!checked.ok) return checked.result;

    const next = new Map(this.files);
    for (const change of checked.changes) {
      if (change.op === 'put') {
        next.set(change.path, {
          bytes: change.bytes.slice(),
          version: await gitBlobSha(change.bytes),
        });
      } else if (change.op === 'delete') {
        next.delete(change.path);
      } else {
        const source = next.get(change.from);
        if (!source) throw new Error('validated move lost its source');
        next.delete(change.from);
        const bytes = change.bytes ?? source.bytes;
        next.set(change.to, {
          bytes: bytes.slice(),
          version: change.bytes ? await gitBlobSha(bytes) : source.version,
        });
      }
    }
    this.files.clear();
    for (const [path, file] of next) this.files.set(path, file);
    this.version = await this.treeVersion();
    this.commits.push(changeSet);
    await this.keep(
      commitMessage(changeSet),
      new Map(checked.changes.flatMap((c) => (c.op === 'move' ? [[c.to, c.from]] : []))),
    );
    return { ok: true, version: this.version };
  }

  /** Keeps the store as it is now. Without `now`, the first is of 2026's first noon, and each after it a day later. */
  private async keep(message: string, moved: Map<string, string>): Promise<void> {
    const count = this.states.length;
    this.states.push({
      commit: await gitBlobSha(encoder.encode(`${String(count)} ${this.version}`)),
      at: (this.options.now?.() ?? new Date(Date.UTC(2026, 0, 1 + count, 12))).toISOString(),
      message,
      files: new Map(this.files),
      moved,
    });
  }

  history(path: string, options: { from?: string; limit?: number } = {}): Promise<HistoryPage> {
    const limit = options.limit ?? VERSIONS_PAGE;
    let name = normalizePath(path);
    const versions: FileVersion[] = [];
    for (let i = this.stateAt(options.from); i >= 0; i--) {
      const state = this.states[i] as State;
      const file = state.files.get(name);
      const from = state.moved.get(name);
      if (
        file &&
        (from !== undefined || this.states[i - 1]?.files.get(name)?.version !== file.version)
      ) {
        if (versions.length === limit) return Promise.resolve({ versions, more: true });
        versions.push({
          commit: state.commit,
          path: name,
          version: file.version,
          at: state.at,
          ...madeBy(state.message, this.options.author ?? 'Test'),
        });
      }
      name = from ?? name;
    }
    return Promise.resolve({ versions, more: false });
  }

  readAt(path: string, commit: string): Promise<StoredFile | null> {
    const normalized = normalizePath(path);
    const file = this.states.find((state) => state.commit === commit)?.files.get(normalized);
    return Promise.resolve(
      file ? { path: normalized, bytes: file.bytes.slice(), version: file.version } : null,
    );
  }

  removed(prefix: string, options: { from?: string } = {}): Promise<RemovedPage> {
    const files: RemovedFile[] = [];
    for (let i = this.stateAt(options.from); i > 0; i--) {
      const state = this.states[i] as State;
      const before = this.states[i - 1] as State;
      const moved = new Set(state.moved.values());
      for (const [path, file] of before.files) {
        if (!path.startsWith(prefix) || state.files.has(path) || moved.has(path)) continue;
        files.push({
          path,
          commit: before.commit,
          version: file.version,
          at: state.at,
          by: madeBy(state.message, this.options.author ?? 'Test').by,
        });
      }
    }
    return Promise.resolve({ files });
  }

  private stateAt(commit: string | undefined): number {
    return commit === undefined
      ? this.states.length - 1
      : this.states.findIndex((state) => state.commit === commit);
  }

  private async treeVersion(): Promise<string> {
    const listing = [...this.files]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([path, file]) => `${file.version} ${path}`)
      .join('\n');
    return gitBlobSha(encoder.encode(listing));
  }
}

function normalizePrefix(prefix: string): string {
  return prefix.endsWith('/') ? `${normalizePath(prefix.slice(0, -1))}/` : normalizePath(prefix);
}
