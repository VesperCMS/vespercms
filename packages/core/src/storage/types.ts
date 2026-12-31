/**
 * The storage adapter interface (spec §6.7, §6.8, §7.3). Local mode (disk),
 * GitHub mode (Git Data API) and cloud mode (the git proxy) all implement it,
 * so the studio saves the same way everywhere.
 *
 * Paths are POSIX, relative to the site root (`src/content/blog/a.md`).
 *
 * A file's `version` is its git blob SHA-1, the same value git and GitHub
 * use. Every adapter agrees on it, which is what lets a cloud draft remember
 * the version it was based on and detect conflicts later (spec §7.4).
 */
export interface StorageAdapter {
  readonly kind: 'memory' | 'local' | 'github' | 'cloud';
  /** The current state as a whole: a commit SHA, or a hash of the tree. Changes after every successful commit. */
  head(): Promise<{ version: string }>;
  list(options?: { prefix?: string }): Promise<StorageEntry[]>;
  read(path: string): Promise<StoredFile | null>;
  /**
   * Applies every change, or none (spec §6.8: "a multi-file save is one
   * commit"). An expected version that no longer matches is a conflict,
   * not an overwrite.
   */
  commit(changeSet: ChangeSet): Promise<CommitResult>;
  /*
   * What was there before. Only where there's history to read: local mode
   * has it when the site is in a git repository. A studio without these
   * three offers no History.
   */
  /** A file's versions, newest first, followed across moves. `from` is a commit to start at, included. */
  history?(path: string, options?: { from?: string; limit?: number }): Promise<HistoryPage>;
  /** The file as a commit of the site's history has it, or null. */
  readAt?(path: string, commit: string): Promise<StoredFile | null>;
  /** Files deleted under a folder, the latest first. `from` is where the page before said to go on. */
  removed?(prefix: string, options?: { from?: string }): Promise<RemovedPage>;
  /**
   * Whether a file is only in a draft so far, so nobody can have visited its
   * page. Only where saves are drafts; elsewhere a saved file counts as public.
   */
  neverPublished?(path: string): Promise<boolean>;
}

/** Someone who made a version. Names only: an email address never leaves the storage. */
export type VersionAuthor = { name: string; id?: string };

/** A file as one commit left it. */
export type FileVersion = {
  commit: string;
  /** The file's path at that time: a move changes it. */
  path: string;
  /** The git blob SHA of its bytes. */
  version: string;
  /** ISO 8601. */
  at: string;
  /** Whoever published it first, then anyone else whose work was in it. */
  by: VersionAuthor[];
  /** The commit message's first line. */
  summary: string;
  /** Made in the studio, rather than by someone working on the site's files. */
  studio: boolean;
};

export type HistoryPage = {
  versions: FileVersion[];
  /** Whether there are older ones than the last here. */
  more: boolean;
};

/** A deleted file, as it last was. */
export type RemovedFile = {
  path: string;
  /** The last commit that had it, to read it from. */
  commit: string;
  version: string;
  /** When it was deleted, and by whom. */
  at: string;
  by: VersionAuthor[];
};

export type RemovedPage = { files: RemovedFile[]; next?: string };

export type StorageEntry = {
  path: string;
  version: string;
  size: number;
  /** Last change time, ISO 8601, where the adapter knows it cheaply (for "edited 2 hours ago"). */
  modifiedAt?: string;
};

export type StoredFile = { path: string; bytes: Uint8Array; version: string };

export type FileChange =
  | {
      op: 'put';
      path: string;
      bytes: Uint8Array;
      /** Omit to write unconditionally; `null` means the file must not exist yet. */
      expectedVersion?: string | null;
    }
  | { op: 'delete'; path: string; expectedVersion?: string }
  | {
      op: 'move';
      from: string;
      to: string;
      /** New contents for the moved file. Omit to keep its bytes. */
      bytes?: Uint8Array;
      expectedVersion?: string;
    };

/**
 * Git trailers by name. A list writes one trailer per value, in its order:
 * a cloud publish names each author in a `Co-authored-by` of their own.
 */
export type CommitTrailers = Record<string, string | readonly string[]>;

export type ChangeSet = {
  changes: FileChange[];
  /** Plain-language summary. Adapters with history turn it into a commit message. */
  message: { summary: string; trailers?: CommitTrailers };
  /** The `head()` version the changes were prepared against, where the adapter can use it. */
  baseVersion?: string;
  /**
   * New files that may wait for the next change set: an upload from a field
   * goes out with the entry that uses it, as one commit (spec §6.8).
   * Adapters with history hold them and show them in `list` and `read`
   * meanwhile; the others write at once.
   */
  defer?: boolean;
  /**
   * Which entries this leaves unfinished (true) and which it finishes
   * (false), by `entryKey`. Only the cloud's storage takes it, whose saves
   * are drafts; the others are given nothing a build would refuse.
   */
  unfinished?: Readonly<Record<string, boolean>>;
};

/** An entry in a change set: its file, and its ID too where one file holds many. */
export function entryKey(path: string, id?: string): string {
  return id === undefined ? path : `${path}#${id}`;
}

/** The file an `entryKey` names. */
export function pathOfKey(key: string): string {
  const hash = key.indexOf('#');
  return hash === -1 ? key : key.slice(0, hash);
}

export type Conflict = { path: string; expected: string | null; actual: string | null };

export type CommitResult =
  | { ok: true; version: string }
  | { ok: false; reason: 'conflict'; conflicts: Conflict[] }
  | { ok: false; reason: 'rejected'; message: string };
