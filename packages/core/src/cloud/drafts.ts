import { gitBlobSha } from '../storage/git-blob-sha.ts';
import { normalizePath } from '../storage/paths.ts';
import { validateChangeSet } from '../storage/validate.ts';
import {
  pathOfKey,
  type ChangeSet,
  type CommitTrailers,
  type Conflict,
  type FileChange,
  type StorageEntry,
  type StoredFile,
} from '../storage/types.ts';
import {
  PUBLISHED_FILES,
  type Draft,
  type DraftFile,
  type PublishedFile,
  type Review,
} from './protocol.ts';

/*
 * Cloud drafts (spec §7.4, D13): changes saved to the cloud, never committed
 * until someone publishes them. The cloud keeps them per site; the studio
 * sees the site through them. Both sides use this file, so "what the site
 * looks like with its drafts" means the same thing in each.
 *
 * A draft holds the exact bytes a save would have written (DECISIONS.md, "A
 * draft is the file the save would write"), with the published version each
 * file started from. Versions are git blob SHAs, as in every storage mode,
 * so a drafted file's version is the SHA of its drafted bytes.
 */

/** A draft as the cloud keeps it: its files' bytes travel with it. */
export type StoredDraft = Draft & { bytes: Record<string, Uint8Array> };

export type DraftState = { version: number; drafts: StoredDraft[] };

export function emptyDraftState(): DraftState {
  return { version: 0, drafts: [] };
}

/** The published site, as the drafts need to read it. */
export type PublishedFiles = {
  read(path: string): Promise<StoredFile | null>;
};

/**
 * A draft's contents in one string: each file, the version drafted and the
 * published one it replaces. The same contents saved again are the same.
 */
export function draftContents(draft: Pick<Draft, 'files'>): string {
  return draft.files
    .map((file) => JSON.stringify([file.path, file.op === 'put' ? file.version : null, file.base]))
    .sort()
    .join('\n');
}

/** Why drafts can't go out when one has changed since its sender last saw it, or null. */
export function changedSince(drafts: readonly Draft[], seen: unknown): string | null {
  if (typeof seen !== 'object' || seen === null) return null;
  const known = new Map<string, unknown>(Object.entries(seen));
  const changed = drafts.find(
    (draft) => known.has(draft.id) && known.get(draft.id) !== draftContents(draft),
  );
  return changed
    ? `${changed.updatedBy.name} changed “${changed.summary}” since you last looked at it. Look at it again, then publish.`
    : null;
}

/** Where a path stands with the drafts applied: a drafted version, deleted, or untouched. */
function draftedFile(
  state: DraftState,
  path: string,
): { draft: StoredDraft; file: DraftFile } | null {
  for (const draft of state.drafts) {
    const file = draft.files.find((f) => f.path === path);
    if (file) return { draft, file };
  }
  return null;
}

/** The published entries with the drafts applied: drafted versions, new files, deletions. */
export function overlayEntries(
  published: readonly StorageEntry[],
  drafts: readonly Draft[],
): StorageEntry[] {
  const byPath = new Map(published.map((entry) => [entry.path, entry]));
  for (const draft of drafts) {
    for (const file of draft.files) {
      if (file.op === 'delete') byPath.delete(file.path);
      else
        byPath.set(file.path, {
          path: file.path,
          version: file.version,
          size: file.size,
          modifiedAt: draft.updatedAt,
        });
    }
  }
  return [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** A file as the site with its drafts would read it. */
export async function readOverlay(
  state: DraftState,
  published: PublishedFiles,
  path: string,
): Promise<StoredFile | null> {
  const drafted = draftedFile(state, path);
  if (!drafted) return published.read(path);
  if (drafted.file.op === 'delete') return null;
  const bytes = drafted.draft.bytes[drafted.file.version];
  return bytes ? { path, bytes, version: drafted.file.version } : null;
}

type Pending = { path: string; bytes: Uint8Array | null };

export type SaveResult =
  | {
      ok: true;
      draft: StoredDraft | null;
      /** Drafts this save ended: joined into `draft`, or emptied. What named them follows with `draftsAfter`. */
      gone: string[];
    }
  | { ok: false; reason: 'conflict'; conflicts: Conflict[] }
  | { ok: false; reason: 'rejected'; message: string };

/**
 * Saves a change set as a draft. Paths and expected versions are checked
 * by `validateChangeSet` against the site as its drafts show it, exactly as
 * every storage adapter checks them, so two editors on one entry get a
 * conflict rather than an overwrite.
 *
 * Files already in a draft keep their draft: a save touching files of
 * several drafts joins them into one, since a move and the links it
 * rewrote must publish together. A file drafted back to its published bytes
 * leaves the draft, and an empty draft is gone.
 */
export async function saveDraft(
  state: DraftState,
  published: PublishedFiles,
  changeSet: ChangeSet,
  by: { id: string; name: string },
  options: { now?: Date; newId?: () => string } = {},
): Promise<SaveResult> {
  // The current version of every path the change set names, for the synchronous check.
  const versions = new Map<string, string | null>();
  for (const change of changeSet.changes) {
    for (const raw of change.op === 'move' ? [change.from, change.to] : [change.path]) {
      let path: string;
      try {
        path = normalizePath(raw);
      } catch {
        continue;
      }
      if (!versions.has(path)) {
        versions.set(path, (await readOverlay(state, published, path))?.version ?? null);
      }
    }
  }
  const checked = validateChangeSet(changeSet, (path) => versions.get(path) ?? null);
  if (!checked.ok) {
    const result = checked.result;
    if (result.ok) return { ok: false, reason: 'rejected', message: 'Nothing to save.' };
    return result.reason === 'conflict'
      ? { ok: false, reason: 'conflict', conflicts: result.conflicts }
      : { ok: false, reason: 'rejected', message: result.message };
  }
  const pending: Pending[] = [];
  for (const change of checked.changes) {
    if (change.op === 'put') pending.push({ path: change.path, bytes: change.bytes });
    else if (change.op === 'delete') pending.push({ path: change.path, bytes: null });
    else {
      const bytes = change.bytes ?? (await readOverlay(state, published, change.from))?.bytes;
      if (!bytes)
        return {
          ok: false,
          reason: 'conflict',
          conflicts: [{ path: change.from, expected: null, actual: null }],
        };
      pending.push({ path: change.from, bytes: null }, { path: change.to, bytes });
    }
  }

  // The drafts this save touches become one.
  const touched = new Set(pending.map((p) => p.path));
  const joining = state.drafts.filter((d) => d.files.some((f) => touched.has(f.path)));
  const now = (options.now ?? new Date()).toISOString();
  const target: StoredDraft = joining[0]
    ? {
        ...joining[0],
        files: joining.flatMap((d) => d.files),
        bytes: Object.assign({}, ...joining.map((d) => d.bytes)) as Record<string, Uint8Array>,
      }
    : {
        id: options.newId?.() ?? randomId(),
        summary: changeSet.message.summary,
        files: [],
        bytes: {},
        authors: [],
        updatedBy: by,
        updatedAt: now,
      };
  const review = joining.find((d) => d.review)?.review;

  for (const { path, bytes } of pending) {
    const index = target.files.findIndex((f) => f.path === path);
    const before = index === -1 ? null : target.files[index];
    const base = before ? before.base : ((await published.read(path))?.version ?? null);
    const next: DraftFile | null =
      bytes === null
        ? base === null
          ? null
          : { op: 'delete', path, base }
        : await (async () => {
            const version = await gitBlobSha(bytes);
            if (version === base) return null;
            target.bytes[version] = bytes;
            return { op: 'put', path, version, size: bytes.length, base } as const;
          })();
    if (index === -1) {
      if (next) target.files.push(next);
    } else if (next) target.files[index] = next;
    else target.files.splice(index, 1);
  }
  // Keep only the bytes the draft still points at.
  const live = new Set(target.files.flatMap((f) => (f.op === 'put' ? [f.version] : [])));
  target.bytes = Object.fromEntries(Object.entries(target.bytes).filter(([v]) => live.has(v)));
  const unfinished = unfinishedAfter(
    joining.flatMap((d) => d.unfinished ?? []),
    changeSet,
    checked.changes,
    target.files,
  );
  if (unfinished.length > 0) target.unfinished = unfinished;
  else delete target.unfinished;
  target.summary = changeSet.message.summary;
  const trailers = mergeTrailers([...joining.map((d) => d.trailers), changeSet.message.trailers]);
  if (Object.keys(trailers).length > 0) target.trailers = trailers;
  // The saver keeps their place, under the name they have now.
  target.authors = onceEach([...joining.flatMap((d) => d.authors), by]).map((person) =>
    person.id === by.id ? { id: by.id, name: by.name } : person,
  );
  target.updatedBy = by;
  target.updatedAt = now;
  if (review) target.review = review;

  const others = state.drafts.filter((d) => !joining.includes(d));
  state.drafts = target.files.length > 0 ? [...others, target] : others;
  state.version += 1;
  const kept = target.files.length > 0 ? target : null;
  return {
    ok: true,
    draft: kept,
    gone: joining.map((d) => d.id).filter((id) => id !== kept?.id),
  };
}

/**
 * Which entries of a draft are unfinished once a change set is saved into
 * it: what the save says of the entries it checked, and otherwise what was
 * said before. A move takes it along, and a file that's no longer in the
 * draft, or that it deletes, has nothing left to finish.
 */
function unfinishedAfter(
  before: readonly string[],
  changeSet: ChangeSet,
  changes: readonly FileChange[],
  files: readonly DraftFile[],
): string[] {
  const keys = new Set(before);
  for (const change of changes) {
    if (change.op !== 'move') continue;
    for (const key of [...keys]) {
      if (pathOfKey(key) !== change.from) continue;
      keys.delete(key);
      keys.add(change.to + key.slice(change.from.length));
    }
  }
  for (const [key, isUnfinished] of Object.entries(changeSet.unfinished ?? {})) {
    if (isUnfinished) keys.add(key);
    else keys.delete(key);
  }
  const kept = new Set(files.flatMap((file) => (file.op === 'put' ? [file.path] : [])));
  return [...keys].filter((key) => kept.has(pathOfKey(key)));
}

/**
 * Why some drafts can't be published or scheduled yet, or null: one with an
 * unfinished entry would fail the site's build. The studio offers neither;
 * this is the cloud's own check.
 */
export function unfinishedReason(drafts: readonly Draft[]): string | null {
  const found = drafts.filter((draft) => (draft.unfinished?.length ?? 0) > 0);
  if (found.length === 0) return null;
  return found.length === 1
    ? 'Something in these changes isn’t finished yet. Open it, fill in what’s missing, and publish again.'
    : `${String(found.length)} of these changes aren’t finished yet. Open them, fill in what’s missing, and publish again.`;
}

/**
 * The drafts a review or a schedule names, once some are gone: the ones that
 * were joined into `into` become it, once, and the rest leave. Without this
 * they'd name drafts nobody has, and could be neither published nor answered.
 */
export function draftsAfter(
  ids: readonly string[],
  gone: readonly string[],
  into: string | null = null,
): string[] {
  const left = ids.flatMap((id) => (gone.includes(id) ? (into === null ? [] : [into]) : [id]));
  return [...new Set(left)];
}

/**
 * Reviews once some drafts are gone, or asked about again. A draft is in one
 * review, the one it names, and a review of none is over; the others in a
 * review whose draft was published still wait for their answer.
 */
export function reviewsAfter(
  reviews: readonly Review[],
  state: DraftState,
  gone: readonly string[] = [],
  into: string | null = null,
): Review[] {
  const names = new Map(state.drafts.map((draft) => [draft.id, draft.review]));
  return reviews
    .map((review) => ({
      ...review,
      drafts: draftsAfter(review.drafts, gone, into).filter((id) => names.get(id) === review.id),
    }))
    .filter((review) => review.drafts.length > 0);
}

/** Drops a draft. Its uploads go with it. */
export function discardDraft(state: DraftState, id: string): boolean {
  const before = state.drafts.length;
  state.drafts = state.drafts.filter((d) => d.id !== id);
  if (state.drafts.length === before) return false;
  state.version += 1;
  return true;
}

/**
 * Keeps a draft's files, now based on what's published (spec §7.4's
 * conflict: the editor keeps theirs). A file that now matches what's
 * published leaves the draft.
 */
export async function rebaseDraft(
  state: DraftState,
  published: PublishedFiles,
  id: string,
  paths: readonly string[],
): Promise<boolean> {
  const draft = state.drafts.find((d) => d.id === id);
  if (!draft) return false;
  const files: DraftFile[] = [];
  for (const file of draft.files) {
    if (!paths.includes(file.path)) {
      files.push(file);
      continue;
    }
    const now = (await published.read(file.path))?.version ?? null;
    if (file.op === 'delete') {
      if (now !== null) files.push({ ...file, base: now });
    } else if (file.version !== now) files.push({ ...file, base: now });
  }
  draft.files = files;
  const kept = new Set(files.map((file) => file.path));
  const unfinished = (draft.unfinished ?? []).filter((key) => kept.has(pathOfKey(key)));
  if (unfinished.length > 0) draft.unfinished = unfinished;
  else delete draft.unfinished;
  if (files.length === 0) state.drafts = state.drafts.filter((d) => d.id !== id);
  state.version += 1;
  return true;
}

/**
 * Who publishes, and the domain of the no-reply addresses that name people
 * in the commit (`users.noreply.vespercms.com`): a public repository's
 * history is public forever, so never anyone's email.
 */
export type PublishCredit = { by: { id: string; name: string }; noReplyDomain: string };

/** Trailers only the cloud sets, whatever a draft's own trailers say. */
const CREDIT_TRAILERS = new Set(['vesper-editor', 'co-authored-by']);

/**
 * The commit that publishes some drafts: every file expected at the version
 * its draft started from, so anything published since is a conflict.
 *
 * The commit is the app's bot's, so it names people in trailers: the
 * publisher first, then each draft's authors in the order the drafts are
 * given, each person once, with their IDs in `Vesper-Editor` in the same
 * order (DECISIONS.md, "A publish credits every draft's author").
 */
export function publishChangeSet(
  state: DraftState,
  ids: readonly string[],
  credit: PublishCredit,
): ChangeSet | null {
  const drafts = ids.map((id) => state.drafts.find((d) => d.id === id));
  if (drafts.length === 0 || drafts.some((d) => d === undefined)) return null;
  const chosen = drafts as StoredDraft[];
  const changes: FileChange[] = chosen.flatMap((draft) =>
    draft.files.map((file): FileChange =>
      file.op === 'delete'
        ? { op: 'delete', path: file.path, expectedVersion: file.base }
        : {
            op: 'put',
            path: file.path,
            bytes: draft.bytes[file.version] ?? new Uint8Array(),
            expectedVersion: file.base,
          },
    ),
  );
  const first = chosen[0] as StoredDraft;
  const summary =
    chosen.length === 1
      ? first.summary
      : `${first.summary}, and ${String(chosen.length - 1)} more ${chosen.length === 2 ? 'change' : 'changes'}`;
  const own = Object.entries(mergeTrailers(chosen.map((d) => d.trailers))).filter(
    ([key]) => !CREDIT_TRAILERS.has(key.toLowerCase()),
  );
  const people = onceEach([credit.by, ...chosen.flatMap((d) => d.authors)]);
  return {
    changes,
    message: {
      summary,
      trailers: {
        ...Object.fromEntries(own),
        'Vesper-Editor': people.map((person) => person.id),
        'Co-authored-by': people.map((person) => coAuthor(person, credit.noReplyDomain)),
      },
    },
  };
}

/** `Name <id@domain>`, on one line, with nothing in the name that could end the address early. */
function coAuthor(person: { id: string; name: string }, domain: string): string {
  const name = person.name.replace(/[\s<>]+/g, ' ').trim() || 'Vesper editor';
  return `${name} <${person.id}@${domain}>`;
}

/** People by ID, each once, where they first appear. */
function onceEach<T extends { id: string }>(people: readonly T[]): T[] {
  const seen = new Map<string, T>();
  for (const person of people) if (!seen.has(person.id)) seen.set(person.id, person);
  return [...seen.values()];
}

/**
 * Several saves' trailers as one set: each name's values in the order they
 * came, each once. A name with one value keeps it as a string, as the
 * studio sends it.
 */
function mergeTrailers(sets: readonly (CommitTrailers | undefined)[]): CommitTrailers {
  const merged = new Map<string, string[]>();
  for (const set of sets) {
    for (const [key, value] of Object.entries(set ?? {})) {
      const values = merged.get(key) ?? [];
      for (const one of typeof value === 'string' ? [value] : value) {
        if (!values.includes(one)) values.push(one);
      }
      merged.set(key, values);
    }
  }
  return Object.fromEntries(
    [...merged].map(([key, values]) => [key, values.length === 1 ? (values[0] as string) : values]),
  );
}

/** The files of a site's publishes, given newest first: each by its last one (`GET /published`). */
export function lastPublished(
  publishes: Iterable<{ at: string; by: PublishedFile['by']; paths: readonly string[] }>,
): PublishedFile[] {
  const files = new Map<string, PublishedFile>();
  for (const { at, by, paths } of publishes) {
    for (const path of paths) {
      if (files.size >= PUBLISHED_FILES) return [...files.values()];
      if (!files.has(path)) files.set(path, { path, at, by });
    }
  }
  return [...files.values()];
}

/** Removes published drafts. */
export function clearDrafts(state: DraftState, ids: readonly string[]): void {
  state.drafts = state.drafts.filter((d) => !ids.includes(d.id));
  state.version += 1;
}

/** A draft without its bytes, as the API sends it. */
export function draftForWire(draft: StoredDraft): Draft {
  const { bytes: _bytes, ...rest } = draft;
  return rest;
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return `d_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
