import picomatch from 'picomatch/posix.js';
import type { CollectionManifest, Manifest } from '../manifest/types.ts';
import type { FileChange, StoredFile } from '../storage/types.ts';
import { formOfPath } from '../forms/file.ts';
import { MEDIA_TYPES, extensionOf } from '../studio/media.ts';
import { REDIRECTS_FILE, VERCEL_FILE } from '../studio/pages.ts';
import { InvalidPathError, normalizePath } from '../storage/paths.ts';

/*
 * Who may change what on a cloud site (spec §7.5). The API and the studio
 * both call these functions, so a grant means the same thing on each side:
 * the API refuses what they refuse, and the studio hides it.
 *
 * Grants are matched against file paths, never entry IDs. An entry's ID can
 * come from a `slug` in its own data, so an ID-based grant could be
 * escaped by editing that field; a file's folder can't be changed without a
 * move, and a move needs a grant at both ends (spec §6.15.4).
 */

export type SiteRole = 'admin' | 'editor' | 'contributor' | 'viewer';

/** A grant scopes a member to one collection, optionally to one folder or pattern inside it. */
export type Grant = {
  collection: string;
  /**
   * A glob over entry keys: the file's path inside the collection's folder,
   * without its extension and without a trailing `/index`. `admissions/**`
   * covers the Admissions section page and everything under it.
   */
  match?: string;
  /** `false`: changes need an approver to publish them. */
  publish?: boolean;
};

export type Member = {
  /**
   * `forms`: someone who only handles the forms they were given
   * (`FormsAccess`). They aren't on the site otherwise, and may see and
   * change nothing else of it.
   */
  role: SiteRole | 'forms';
  /** `null` or absent: the whole site. An array: only what the grants cover. */
  grants?: readonly Grant[] | null;
};

export type FileAccess = {
  edit: boolean;
  /** May publish changes to this file without review. */
  publish: boolean;
};

const NONE: FileAccess = { edit: false, publish: false };

/** The roles that change nothing: a viewer sees the site, someone who only handles forms not even that. */
function changesNothing(member: Member): boolean {
  return member.role === 'viewer' || member.role === 'forms';
}

/** Folders where media lives (spec §6.6.1), relative to the site root. */
export function mediaRoots(manifest: Manifest): string[] {
  return [`${manifest.site.srcDir}/assets/`, 'public/'];
}

/** True when the member's grants cover the whole site. */
export function wholeSite(member: Member): boolean {
  if (member.role === 'admin') return true;
  if (changesNothing(member)) return false;
  return member.grants === null || member.grants === undefined;
}

function rolePublishes(member: Member): boolean {
  return member.role === 'admin' || member.role === 'editor';
}

/**
 * The key a grant's `match` is tested against: the path inside the
 * collection's folder, without its extension or a trailing `/index`.
 * `admissions/apply.md` is `admissions/apply`; `admissions/index.md` is
 * `admissions`. An order file stands for its folder.
 */
export function grantKey(relativePath: string): string {
  const slash = relativePath.lastIndexOf('/');
  const name = relativePath.slice(slash + 1);
  const folder = slash === -1 ? '' : relativePath.slice(0, slash);
  if (name === '_order.yaml') return folder;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  if (stem === 'index') return folder;
  return folder ? `${folder}/${stem}` : stem;
}

const matchers = new Map<string, (key: string) => boolean>();

/** `x/**` covers `x` itself as well as everything under it: the section page is part of its branch. */
export function grantMatches(match: string | undefined, key: string): boolean {
  if (match === undefined || match === '' || match === '**') return true;
  let test = matchers.get(match);
  if (!test) {
    const glob = picomatch(match, { dot: true });
    const branch = match.endsWith('/**') ? match.slice(0, -3) : null;
    test = (k) => glob(k) || (branch !== null && k === branch);
    matchers.set(match, test);
  }
  return test(key);
}

/** The collection a site file belongs to, and its path inside the collection's folder. */
export function collectionOf(
  manifest: Manifest,
  path: string,
): { collection: CollectionManifest; relative: string | null } | null {
  for (const collection of manifest.collections) {
    const source = collection.source;
    if (source.loader === 'glob') {
      const base = source.base.replace(/\/+$/, '');
      if (path.startsWith(`${base}/`)) return { collection, relative: path.slice(base.length + 1) };
    } else if (source.loader === 'file' && path === source.path) {
      // One file holds every entry, so only a grant for the whole collection reaches it.
      return { collection, relative: null };
    }
  }
  return null;
}

/** Source code: what a build or a page runs, wherever it sits. */
const CODE = /\.(astro|[cm]?[jt]sx?|vue|svelte)$/i;

/** A file under the media folders of a type the studio uploads. */
function isMedia(manifest: Manifest, path: string): boolean {
  return (
    MEDIA_TYPES[extensionOf(path)] !== undefined &&
    mediaRoots(manifest).some((root) => path.startsWith(root))
  );
}

/**
 * What the studio writes: entries and their order files, media, and the
 * redirects. The rest of the repository is the site's code and settings,
 * which only a site admin may change through the cloud.
 */
function isContent(manifest: Manifest, path: string): boolean {
  if (path === REDIRECTS_FILE || path === VERCEL_FILE || isMedia(manifest, path)) return true;
  return collectionOf(manifest, path) !== null && !CODE.test(path);
}

/**
 * Whether a member may read a file of the site through the cloud: everything
 * for a site admin; for everyone else what the studio shows and searches,
 * which is the content, the media folders, and the site's own source, where
 * the media library looks for a picture's uses.
 */
export function mayRead(member: Member, manifest: Manifest, path: string): boolean {
  if (member.role === 'admin') return true;
  if (member.role === 'forms') return false;
  return (
    path.startsWith('public/') ||
    path.startsWith(`${manifest.site.srcDir}/`) ||
    /^astro\.config\.[cm]?[jt]s$/.test(path) ||
    path === REDIRECTS_FILE ||
    path === VERCEL_FILE ||
    collectionOf(manifest, path) !== null
  );
}

/**
 * Why a change set can't touch `vercel.json` as it does, or null. The file
 * holds the site's settings for its host beside the redirects a page's move
 * writes, so only a site admin may change more of it than its `redirects`.
 * `read` answers with the site as its drafts show it.
 */
export async function settingsRefusal(
  member: Member,
  changes: readonly FileChange[],
  read: (path: string) => Promise<StoredFile | null>,
): Promise<{ path: string; message: string } | null> {
  if (member.role === 'admin') return null;
  const touching = changes.filter((change) =>
    (change.op === 'move' ? [change.from, change.to] : [change.path]).some(
      (path) => storedPath(path) === VERCEL_FILE,
    ),
  );
  if (touching.length === 0) return null;
  const refused = {
    path: VERCEL_FILE,
    message: 'Only a site admin can change the site’s hosting settings.',
  };
  const file = await read(VERCEL_FILE);
  const before = file ? settingsBesideRedirects(file.bytes) : '[]';
  for (const change of touching) {
    if (change.op !== 'put' || before === null) return refused;
    if (settingsBesideRedirects(change.bytes) !== before) return refused;
  }
  return null;
}

/** `vercel.json` less its redirects, as text to compare, or null when it can't be read. */
function settingsBesideRedirects(bytes: Uint8Array): string | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    return JSON.stringify(Object.entries(value).filter(([key]) => key !== 'redirects'));
  } catch {
    return null;
  }
}

/** What a member may do to one file of the site. */
export function fileAccess(member: Member, manifest: Manifest, path: string): FileAccess {
  if (changesNothing(member)) return NONE;
  // Forms decide what's asked of the public, so they're an admin's to make (DECISIONS.md).
  if (member.role !== 'admin' && formOfPath(manifest, path) !== null) return NONE;
  if (member.role !== 'admin' && !isContent(manifest, path)) return NONE;
  if (wholeSite(member)) return { edit: true, publish: rolePublishes(member) };
  const owner = collectionOf(manifest, path);
  // Outside every collection (the redirects file, settings, media): the whole site's to change.
  if (!owner) return NONE;
  let access: FileAccess = NONE;
  for (const grant of member.grants ?? []) {
    if (grant.collection !== owner.collection.name) continue;
    const covered =
      owner.relative === null
        ? grant.match === undefined || grant.match === '' || grant.match === '**'
        : grantMatches(grant.match, grantKey(owner.relative));
    if (!covered) continue;
    const publish = rolePublishes(member) && grant.publish !== false;
    access = { edit: true, publish: access.publish || publish };
  }
  return access;
}

/** True when the member may edit at least one thing, which is what a new upload needs. */
export function editsAnything(member: Member): boolean {
  if (changesNothing(member)) return false;
  return wholeSite(member) || (member.grants?.length ?? 0) > 0;
}

/** True when some of what the member edits may be published without review. */
function publishesAnything(member: Member): boolean {
  if (!rolePublishes(member)) return false;
  return wholeSite(member) || (member.grants ?? []).some((g) => g.publish !== false);
}

/** True when the member may change some entry in the collection. */
export function editsInCollection(member: Member, collection: string): boolean {
  if (changesNothing(member)) return false;
  return wholeSite(member) || (member.grants ?? []).some((g) => g.collection === collection);
}

export type ChangeAccess =
  { ok: true; publish: boolean } | { ok: false; path: string; message: string };

/**
 * Whether a member may make a whole change set, and whether they may
 * publish it without review. One file outside their grants refuses all of it.
 *
 * A new file under the media folders is allowed to anyone who can edit
 * something, since editors add images to their own pages. Changing or
 * removing an existing media file, or anything else outside the
 * collections (the redirects file among them), needs the whole site. A form's file
 * needs a site admin.
 */
export function changeAccess(
  member: Member,
  manifest: Manifest,
  changes: readonly FileChange[],
): ChangeAccess {
  if (changesNothing(member)) {
    return {
      ok: false,
      path: firstPath(changes),
      message:
        member.role === 'forms'
          ? 'You can handle this site’s forms, not change its pages.'
          : 'You can view this site, not change it.',
    };
  }
  let publish = rolePublishes(member);
  for (const change of changes) {
    const paths = change.op === 'move' ? [change.from, change.to] : [change.path];
    for (const given of paths) {
      // Checked as storage will write it: `./x` and `x` are one file.
      const path = storedPath(given);
      if (path === null) return refuse(manifest, given);
      if (change.op === 'put' && change.expectedVersion === null && isMedia(manifest, path)) {
        if (!editsAnything(member)) return refuse(manifest, path);
        publish &&= publishesAnything(member);
        continue;
      }
      const access = fileAccess(member, manifest, path);
      if (!access.edit) return refuse(manifest, path);
      publish &&= access.publish;
    }
  }
  return { ok: true, publish };
}

/** The path storage will use, or `null` for one it won't take. */
function storedPath(path: string): string | null {
  try {
    return normalizePath(path);
  } catch (error) {
    if (error instanceof InvalidPathError) return null;
    throw error;
  }
}

function refuse(manifest: Manifest, path: string): ChangeAccess {
  return {
    ok: false,
    path,
    message:
      path === REDIRECTS_FILE
        ? 'Moving pages changes the site’s redirects, which needs access to the whole site. Ask a site admin.'
        : formOfPath(manifest, path) !== null
          ? 'Only a site admin can change this site’s forms.'
          : 'This is outside what you can edit on this site. Ask a site admin.',
  };
}

function firstPath(changes: readonly FileChange[]): string {
  const first = changes[0];
  if (!first) return '';
  return first.op === 'move' ? first.from : first.path;
}
