import {
  CloudError,
  encodeChange,
  fromBase64,
  overlayEntries,
  type BlobCache,
  type ChangeSet,
  type CloudClient,
  type CommitResult,
  type Draft,
  type FileChange,
  type HistoryPage,
  type PublishedFile,
  type RemovedPage,
  type StorageAdapter,
  type StorageEntry,
  type StoredFile,
} from '@vespercms/core';
import { gitBlobSha } from '@vespercms/core';
import { isNewInDraft } from '../screens/status.tsx';

/*
 * The cloud's storage (spec §7.4): the site as its drafts show it, read
 * through the cloud's git proxy, and every save a draft rather than a
 * commit. Core's services run over it unchanged, so a draft is exactly what
 * a local save would have written (DECISIONS.md, "A draft is the file the
 * save would write").
 *
 * Bytes are read by version (a git blob SHA), from IndexedDB when this
 * browser has them and otherwise in batches from the API. A SHA always means
 * the same bytes, so nothing cached goes stale.
 */

/** The most versions the API answers in one request. */
const BATCH = 100;
/** Requests for bytes in flight at once: a long list needs several, and the site's object answers them all. */
const PARALLEL = 4;
/** What `warm` fetches ahead: content is small text; anything bigger waits until it's opened. */
const WARM_FILE_MAX = 64 * 1024;
const WARM_TOTAL_MAX = 8 * 1024 * 1024;

type Waiter = { resolve: (bytes: Uint8Array | null) => void; reject: (error: unknown) => void };

type Snapshot = {
  commit: string;
  drafts: Draft[];
  draftsVersion: string;
  /** The site as its drafts show it, in order and by path: a list reads every file it names. */
  entries: StorageEntry[];
  byPath: Map<string, StorageEntry>;
  at: number;
};

export type CloudStorageOptions = {
  client: CloudClient;
  cache?: BlobCache;
  /** How long a snapshot of the tree and drafts is trusted. */
  snapshotTtlMs?: number;
  /** Told whenever the drafts change, here or as the API reports them. */
  onDrafts?: (drafts: readonly Draft[], version: string) => void;
  now?: () => number;
};

export class CloudStorage implements StorageAdapter {
  readonly kind = 'cloud' as const;
  private readonly client: CloudClient;
  private readonly cache: BlobCache | undefined;
  private readonly ttl: number;
  private readonly onDrafts: CloudStorageOptions['onDrafts'];
  private readonly now: () => number;
  private snapshotting: Promise<Snapshot> | null = null;
  private current: Snapshot | null = null;
  /** New files waiting for the next save (`ChangeSet.defer`): an upload goes out with its entry. */
  private readonly pending = new Map<string, { bytes: Uint8Array; version: string }>();
  private wanted = new Map<string, Waiter>();
  /** What was published through the cloud and when, as of a commit: a publish makes a new one. */
  private record: { commit: string; files: readonly PublishedFile[] } | null = null;
  /** Bytes on their way, so a list opened while they're fetched ahead waits for the same request. */
  private readonly loading = new Map<string, Promise<Uint8Array | null>>();
  private batch: Promise<void> | null = null;

  constructor(options: CloudStorageOptions) {
    this.client = options.client;
    this.cache = options.cache;
    this.ttl = options.snapshotTtlMs ?? 10_000;
    this.onDrafts = options.onDrafts;
    this.now = options.now ?? (() => Date.now());
  }

  /**
   * Forgets the snapshot, so the next read asks the cloud again. An answer
   * still on its way was asked for before whatever changed, so it's not
   * waited for: trusted, it would put the site back as it was before a save.
   */
  invalidate(): void {
    this.current = null;
    this.snapshotting = null;
  }

  private async snapshot(): Promise<Snapshot> {
    if (this.current && this.now() - this.current.at < this.ttl) return this.current;
    if (this.snapshotting) return this.snapshotting;
    let asked: Promise<Snapshot> | null = null;
    asked = (async () => {
      try {
        // Asked for along with the rest the first time, and then only after a publish.
        const asking = this.record === null ? this.readRecord() : null;
        const [tree, drafts] = await Promise.all([this.client.tree(), this.client.drafts()]);
        if (this.record?.commit !== tree.commit) {
          this.record = { commit: tree.commit, files: await (asking ?? this.readRecord()) };
        }
        const published = new Map(this.record.files.map((file) => [file.path, file.at]));
        const entries = overlayEntries(
          tree.entries.map((entry) => {
            const modifiedAt = published.get(entry.path);
            return modifiedAt === undefined ? entry : { ...entry, modifiedAt };
          }),
          drafts.drafts,
        );
        const next: Snapshot = {
          commit: tree.commit,
          drafts: drafts.drafts,
          draftsVersion: drafts.version,
          entries,
          byPath: new Map(entries.map((entry) => [entry.path, entry])),
          at: this.now(),
        };
        // Something changed while this was on its way: whoever waited for it gets the newer one.
        if (this.snapshotting !== asked) return await this.snapshot();
        const changed = this.current?.draftsVersion !== next.draftsVersion;
        this.current = next;
        if (changed) this.onDrafts?.(next.drafts, next.draftsVersion);
        return next;
      } finally {
        if (this.snapshotting === asked) this.snapshotting = null;
      }
    })();
    this.snapshotting = asked;
    return asked;
  }

  /** It only adds times and names, so nothing waits or fails for want of it. */
  private async readRecord(): Promise<readonly PublishedFile[]> {
    try {
      return (await this.client.published()).files;
    } catch {
      return [];
    }
  }

  /** The files published through the cloud, each by its last publish, the latest first. */
  async published(): Promise<readonly PublishedFile[]> {
    await this.snapshot();
    return this.record?.files ?? [];
  }

  /** The drafts as of the latest snapshot, asking the cloud when that's old. */
  async drafts(): Promise<{ drafts: Draft[]; version: string; commit: string }> {
    const snap = await this.snapshot();
    return { drafts: snap.drafts, version: snap.draftsVersion, commit: snap.commit };
  }

  /** A draft would create it: nothing at this path is on the site yet. */
  async neverPublished(path: string): Promise<boolean> {
    return isNewInDraft((await this.snapshot()).drafts, path);
  }

  async head(): Promise<{ version: string }> {
    const snap = await this.snapshot();
    return { version: `${snap.commit}:${snap.draftsVersion}` };
  }

  async list(options: { prefix?: string } = {}): Promise<StorageEntry[]> {
    const snap = await this.snapshot();
    const entries = [...snap.entries];
    for (const [path, held] of this.pending) {
      if (!snap.byPath.has(path)) {
        entries.push({ path, version: held.version, size: held.bytes.length });
      }
    }
    const prefix = options.prefix;
    return prefix ? entries.filter((e) => e.path.startsWith(prefix)) : entries;
  }

  async read(path: string): Promise<StoredFile | null> {
    const held = this.pending.get(path);
    if (held) return { path, bytes: held.bytes, version: held.version };
    const entry = (await this.snapshot()).byPath.get(path);
    if (!entry) return null;
    const bytes = await this.bytes(entry.version);
    return bytes ? { path, bytes, version: entry.version } : null;
  }

  /**
   * A file's published versions: a draft isn't one of them. Each page brings
   * its bytes along, so reading the versions asks the cloud for nothing more.
   */
  async history(path: string, options: { from?: string } = {}): Promise<HistoryPage> {
    try {
      const { versions, more, blobs } = await this.client.history(path, options.from);
      await this.keepVersions(versions, blobs);
      return { versions, more };
    } catch (error) {
      // Never published, or not this person's to read.
      if (error instanceof CloudError && error.status === 404) return { versions: [], more: false };
      throw error;
    }
  }

  async readAt(path: string, commit: string): Promise<StoredFile | null> {
    const key = `${commit}:${path}`;
    const known = this.pastFiles.get(key);
    if (known) return known;
    const file = await this.client.version(path, commit);
    if (!file) return null;
    await this.keepVersions([{ path, commit, version: file.version }], {
      [file.version]: file.bytes,
    });
    return this.pastFiles.get(key) ?? null;
  }

  async removed(prefix: string, options: { from?: string } = {}): Promise<RemovedPage> {
    const { files, next, blobs } = await this.client.removed(prefix, options.from);
    await this.keepVersions(files, blobs);
    return { files, ...(next ? { next } : {}) };
  }

  /** Files as past versions have them, by commit and path: neither ever changes. */
  private readonly pastFiles = new Map<string, StoredFile>();

  private async keepVersions(
    files: readonly { path: string; commit: string; version: string }[],
    blobs: Readonly<Record<string, string>>,
  ): Promise<void> {
    await Promise.all(
      files.map(async ({ path, commit, version }) => {
        const text = blobs[version];
        if (text === undefined) return;
        const bytes = fromBase64(text);
        // Only bytes that match their SHA are used, as everywhere here.
        if ((await gitBlobSha(bytes)) === version)
          this.pastFiles.set(`${commit}:${path}`, { path, bytes, version });
      }),
    );
  }

  /**
   * Fetches the site's small text files into the cache, so a list opens
   * without waiting for its files. Only what the cache doesn't have is
   * requested, one batch at a time to leave room for what the editor opens.
   */
  async warm(wanted: (path: string) => boolean): Promise<void> {
    if (!this.cache) return;
    const versions: string[] = [];
    let total = 0;
    for (const entry of await this.list()) {
      if (this.pending.has(entry.path) || entry.size > WARM_FILE_MAX || !wanted(entry.path))
        continue;
      total += entry.size;
      if (total > WARM_TOTAL_MAX) break;
      versions.push(entry.version);
    }
    for (let i = 0; i < versions.length; i += BATCH) {
      await Promise.all(versions.slice(i, i + BATCH).map((version) => this.bytes(version)));
    }
  }

  /** A file as a version of it has it: what a draft holds, or what it began from. */
  async fileOf(path: string, version: string): Promise<StoredFile | null> {
    const bytes = await this.bytes(version);
    return bytes ? { path, bytes, version } : null;
  }

  /** Bytes by version: the cache first, then batched requests to the API. */
  private bytes(version: string): Promise<Uint8Array | null> {
    let loading = this.loading.get(version);
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        this.wanted.set(version, { resolve, reject });
      });
      this.loading.set(version, loading);
      const done = () => this.loading.delete(version);
      loading.then(done, done);
      this.batch ??= Promise.resolve().then(() => this.fetchWanted());
    }
    return loading;
  }

  /**
   * Answers every read asked for together. The cache is asked here, after
   * they're gathered: asked one by one, its answers come back apart, and each
   * file then became a request of its own.
   */
  private async fetchWanted(): Promise<void> {
    const wanted = this.wanted;
    this.wanted = new Map();
    this.batch = null;
    const missing: string[] = [];
    await Promise.all(
      [...wanted].map(async ([version, waiter]) => {
        const cached = await this.cache?.get(version).catch(() => undefined);
        if (cached) waiter.resolve(cached);
        else missing.push(version);
      }),
    );
    const chunks: string[][] = [];
    for (let i = 0; i < missing.length; i += BATCH) chunks.push(missing.slice(i, i + BATCH));
    const next = async (): Promise<void> => {
      for (let chunk = chunks.shift(); chunk; chunk = chunks.shift()) {
        await this.fetchChunk(chunk, wanted);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, next));
  }

  private async fetchChunk(
    versions: readonly string[],
    wanted: ReadonlyMap<string, Waiter>,
  ): Promise<void> {
    try {
      const { blobs } = await this.client.blobs(versions);
      await Promise.all(
        versions.map(async (version) => {
          const text = blobs[version];
          const bytes = text === undefined ? null : fromBase64(text);
          // Only bytes that match their SHA are used or kept.
          const verified = bytes && (await gitBlobSha(bytes)) === version ? bytes : null;
          if (verified) await this.cache?.put(version, verified).catch(() => undefined);
          wanted.get(version)?.resolve(verified);
        }),
      );
    } catch (error) {
      // A file the cloud couldn't send isn't a missing file: every read waiting on it fails.
      for (const version of versions) wanted.get(version)?.reject(error);
    }
  }

  async commit(changeSet: ChangeSet): Promise<CommitResult> {
    if (changeSet.defer) {
      for (const change of changeSet.changes) {
        if (change.op === 'put') {
          this.pending.set(change.path, {
            bytes: change.bytes,
            version: await gitBlobSha(change.bytes),
          });
        }
      }
      return { ok: true, version: (await this.head()).version };
    }
    // Held uploads go out with this save, unless it deletes them.
    const deleted = new Set(
      changeSet.changes.flatMap((c) =>
        c.op === 'delete' ? [c.path] : c.op === 'move' ? [c.from] : [],
      ),
    );
    const waiting = [...this.pending];
    const held: FileChange[] = waiting
      .filter(([path]) => !deleted.has(path))
      .map(([path, file]) => ({ op: 'put', path, bytes: file.bytes, expectedVersion: null }));
    const changes = [
      ...held,
      ...changeSet.changes.filter((c) => !(c.op === 'delete' && this.pending.has(c.path))),
    ];
    const answer = await this.client.saveDraft({
      changes: changes.map(encodeChange),
      message: changeSet.message,
      ...(changeSet.unfinished ? { unfinished: changeSet.unfinished } : {}),
    });
    if (!answer.ok) {
      // Refused for what the snapshot doesn't show yet: whoever reads next has to see it.
      this.invalidate();
      if (answer.reason === 'conflict')
        return { ok: false, reason: 'conflict', conflicts: answer.conflicts };
      return { ok: false, reason: 'rejected', message: answer.message };
    }
    // Only what went: an upload chosen while this was saving waits for the next one.
    for (const [path, file] of waiting) {
      if (this.pending.get(path) === file) this.pending.delete(path);
    }
    for (const change of changes) {
      if (change.op === 'put') await this.cache?.put(await gitBlobSha(change.bytes), change.bytes);
    }
    this.invalidate();
    const snap = await this.snapshot();
    return { ok: true, version: `${snap.commit}:${snap.draftsVersion}` };
  }
}
