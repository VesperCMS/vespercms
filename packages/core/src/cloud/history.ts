import type { Manifest } from '../manifest/types.ts';
import type { FileVersion, RemovedFile, StorageAdapter } from '../storage/types.ts';
import { InvalidPathError, normalizePath } from '../storage/paths.ts';
import { toBase64 } from '../storage/github.ts';
import { mayRead, type Member } from './grants.ts';
import type { HistoryResponse, RemovedResponse, VersionResponse } from './protocol.ts';

/*
 * What the API answers about earlier versions, for the fake cloud and the
 * real one alike: what `mayRead` allows of the published site, and nothing
 * by a version's SHA alone, which could name any file the repository ever
 * had. Null is a file this person may not read, or that isn't there.
 */

/** Bytes sent along with a page. What's over it is asked for one by one, when it's opened. */
const PAGE_BYTES = 4 * 1024 * 1024;

/** The published site, and who asks. */
export type HistoryReader = {
  storage: StorageAdapter;
  member: Member;
  manifest: Manifest;
};

export async function readHistory(
  { storage, member, manifest }: HistoryReader,
  query: URLSearchParams,
): Promise<HistoryResponse | null> {
  const path = sitePath(query.get('path'));
  if (path === null || !mayRead(member, manifest, path) || !storage.history) return null;
  const from = query.get('from');
  const page = await storage.history(path, from === null ? {} : { from });
  // A file can have come from where this person may not look: its history then starts here.
  const hidden = page.versions.findIndex((v) => !mayRead(member, manifest, v.path));
  const versions = hidden === -1 ? page.versions : page.versions.slice(0, hidden);
  return {
    versions,
    more: page.more && hidden === -1,
    blobs: await blobsOf(storage, versions),
  };
}

export async function readVersion(
  { storage, member, manifest }: HistoryReader,
  commit: string,
  query: URLSearchParams,
): Promise<VersionResponse | null> {
  const path = sitePath(query.get('path'));
  if (path === null || !mayRead(member, manifest, path)) return null;
  const file = await storage.readAt?.(path, commit);
  return file ? { path, version: file.version, bytes: toBase64(file.bytes) } : null;
}

export async function readRemoved(
  { storage, member, manifest }: HistoryReader,
  query: URLSearchParams,
): Promise<RemovedResponse> {
  const from = query.get('from');
  const page = await storage.removed?.(query.get('prefix') ?? '', from === null ? {} : { from });
  const files = (page?.files ?? []).filter((file) => mayRead(member, manifest, file.path));
  return {
    files,
    ...(page?.next ? { next: page.next } : {}),
    blobs: await blobsOf(storage, files),
  };
}

async function blobsOf(
  storage: StorageAdapter,
  files: readonly (FileVersion | RemovedFile)[],
): Promise<Record<string, string>> {
  const read = await Promise.all(
    files.map(async (file) => (await storage.readAt?.(file.path, file.commit)) ?? null),
  );
  const blobs: Record<string, string> = {};
  let total = 0;
  for (const file of read) {
    if (!file || blobs[file.version] !== undefined) continue;
    total += file.bytes.length;
    if (total > PAGE_BYTES) break;
    blobs[file.version] = toBase64(file.bytes);
  }
  return blobs;
}

/** A path inside the site, or null. */
function sitePath(value: string | null): string | null {
  try {
    return value === null ? null : normalizePath(value);
  } catch (error) {
    if (error instanceof InvalidPathError) return null;
    throw error;
  }
}
