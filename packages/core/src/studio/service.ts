import { slug as githubSlug } from 'github-slugger';
import type { BodyIssue } from '../body/validate.ts';
import { defaultEntryId, globMatcher } from '../collections/entries.ts';
import {
  dataFormatOf,
  entryIdOf,
  readCollectionFile,
  readDataFile,
  writeCollectionEntry,
  writeDataFile,
  type DataFormat,
} from '../files/data-file.ts';
import { isPlainObject, type DataObject, type DataValue } from '../files/equal.ts';
import { readEntryFile, writeEntryFile } from '../files/entry-file.ts';
import { SerializationError } from '../files/errors.ts';
import { splitFrontmatter, withRaw } from '../files/frontmatter.ts';
import { decodeUtf8, encodeUtf8 } from '../files/text.ts';
import { readYaml } from '../files/yaml/read.ts';
import { writeYaml } from '../files/yaml/write.ts';
import { canonicalJson } from '../manifest/hash.ts';
import type { CollectionManifest, Manifest } from '../manifest/types.ts';
import { gitBlobSha } from '../storage/git-blob-sha.ts';
import { isCommit } from '../storage/versions.ts';
import {
  entryKey,
  type ChangeSet,
  type FileChange,
  type StorageAdapter,
  type FileVersion,
  type StorageEntry,
  type StoredFile,
} from '../storage/types.ts';
import { DEFAULT_URL_SETTINGS, type UrlSettings } from '../urls/pattern.ts';
import { rewriteBody, rewriteValues } from './links.ts';
import { MEDIA_TYPES, dirOf, extensionOf, mediaNamed } from './media.ts';
import {
  decodeData,
  encodeValue,
  type AddressChange,
  type CollectionSummary,
  type EntryDocument,
  type EntryFormat,
  type EntryHistory,
  type EntryStatus,
  type EntrySummary,
  type EntryVersion,
  type FieldIssue,
  type RemovedEntries,
  type RemovedEntry,
  type ReorderEntryRequest,
  type ReorderEntryResult,
  type RestoreEntryRequest,
  type SaveRequest,
  type SaveResponse,
  type ScheduledChange,
} from './protocol.ts';
import { orderValue, placeAfter } from './order.ts';
import { scheduledEvents } from '../schedule/events.ts';
import { publishWindow } from '../schedule/window.ts';

/*
 * The studio's content operations over any storage adapter: list, read,
 * create, save and delete entries, exactly as Astro's glob() and file()
 * loaders see them. Local mode runs it in the dev server; GitHub mode
 * (Phase 3) runs the same code in the browser over the GitHub adapter.
 *
 * Every save checks the version the editor started from, so an entry that
 * changed underneath it is a conflict, never an overwrite.
 */

/** Checks values against the collection's real schema. Returns no issues when they're valid. */
export type Validator = (collection: string, data: DataObject) => Promise<FieldIssue[]>;

/**
 * Checks a body before it's written (Markdoc tags, MDX props). Issues at
 * `error` level stop the save: the site couldn't be built with them.
 */
export type BodyValidator = (input: {
  collection: string;
  format: 'md' | 'mdx' | 'mdoc';
  body: string;
  /** The entry's file, site-relative, for resolving partials. */
  path: string;
}) => Promise<BodyIssue[]>;

/**
 * Where a new page goes in a tree collection, and what else changes with it
 * (a leaf parent becoming a section, the parent's `_order.yaml`). Provided by
 * `PageService`, which knows the tree; a refusal is a `SaveResponse`.
 */
export type TreeHooks = {
  placeNew: (
    collection: CollectionManifest,
    request: {
      parent: string;
      slug: string;
      data: DataObject;
      /** A copy's original (its entry ID): the copy goes right after it among its siblings. */
      after?: string;
      /** The new file's extension, when it isn't the collection's first format (a copy's). */
      extension?: string;
    },
  ) => Promise<
    { ok: true; relative: string; changes: FileChange[] } | { ok: false; response: SaveResponse }
  >;
  /** Changes that go with deleting an entry (its line in `_order.yaml`). */
  deleteChanges: (collection: CollectionManifest, entry: StoredEntry) => Promise<FileChange[]>;
  /** The entry's address and ID before and after a save of it, or null when both stay (in any collection). */
  addressChange: (
    collection: CollectionManifest,
    before: StoredEntry,
    after: StoredEntry,
  ) => Promise<AddressChange | null>;
  /**
   * What goes with that change: links and references rewritten across the
   * site and a redirect. `bytes` is the entry's own file, when it changed too.
   */
  followAddress: (
    collection: CollectionManifest,
    before: StoredEntry,
    after: StoredEntry,
  ) => Promise<
    | { ok: true; changes: FileChange[]; links: number; references: number; bytes?: Uint8Array }
    | { ok: false; response: SaveResponse }
  >;
};

export type ContentServiceOptions = {
  validate?: Validator;
  validateBody?: BodyValidator;
  now?: () => Date;
  /** Tree collections' placement and order rules (spec §6.15). Without them, trees are plain folders. */
  tree?: () => TreeHooks | undefined;
};

const CONTENT_EXTENSIONS = new Set(['md', 'markdown', 'mdx', 'mdoc']);

type GlobSource = Extract<CollectionManifest['source'], { loader: 'glob' }>;
type FileSource = Extract<CollectionManifest['source'], { loader: 'file' }>;

/** An entry found in storage, with everything a read or a save needs. */
export type StoredEntry = Located;

type Located = {
  id: string;
  path: string;
  file: StoredFile;
  version: string;
  format: EntryFormat;
  status: EntryStatus;
  message?: string;
  data: DataValue;
  body?: string;
  rawFrontmatter?: string;
  modifiedAt?: string;
};

/** The ID an entry of a `file()` collection has once saved: in a list, its own values name it. */
function idAfter(
  collection: CollectionManifest,
  entry: Located,
  bytes: Uint8Array,
  data: DataObject | undefined,
): string {
  const { source } = collection;
  if (source.loader !== 'file' || data === undefined) return entry.id;
  const read = readCollectionFile(bytes, dataFormat(source));
  return read.status === 'editable' && read.shape === 'array'
    ? (entryIdOf(data) ?? entry.id)
    : entry.id;
}

export class ContentService {
  private readonly storage: StorageAdapter;
  private readonly collections: Map<string, CollectionManifest>;
  private readonly validate: Validator | undefined;
  private readonly validateBody: BodyValidator | undefined;
  private readonly srcDir: string;
  private readonly now: () => Date;
  private readonly tree: () => TreeHooks | undefined;
  private readonly urls: UrlSettings;

  constructor(storage: StorageAdapter, manifest: Manifest, options: ContentServiceOptions = {}) {
    this.storage = storage;
    this.collections = new Map(manifest.collections.map((c) => [c.name, c]));
    this.validate = options.validate;
    this.validateBody = options.validateBody;
    this.srcDir = manifest.site.srcDir;
    this.now = options.now ?? (() => new Date());
    this.tree = options.tree ?? (() => undefined);
    this.urls = manifest.site.urls ?? DEFAULT_URL_SETTINGS;
  }

  /** Every entry of a collection as stored: file, version, values and body. */
  async entriesOf(name: string): Promise<StoredEntry[]> {
    return this.locateAll(this.require(name));
  }

  /** One entry as stored, or null. */
  async entryOf(name: string, id: string): Promise<StoredEntry | null> {
    return this.locate(this.require(name), id);
  }

  /** Checks values with the collection's real schema, as a save would. */
  async check(collection: string, data: DataObject): Promise<FieldIssue[]> {
    return this.validate ? this.validate(collection, data) : [];
  }

  async summary(): Promise<CollectionSummary[]> {
    const summaries: CollectionSummary[] = [];
    for (const collection of this.collections.values()) {
      const { source } = collection;
      if (source.loader === 'glob') {
        const files = await this.globFiles(source);
        summaries.push({ collection: collection.name, count: files.length, ...newest(files) });
      } else if (source.loader === 'file') {
        const entries = await this.fileLocated(collection, source);
        const listed = (await this.storage.list({ prefix: source.path })).filter(
          (e) => e.path === source.path,
        );
        summaries.push({
          collection: collection.name,
          count: entries?.length ?? 0,
          ...newest(listed),
        });
      } else {
        summaries.push({ collection: collection.name, count: 0 });
      }
    }
    return summaries;
  }

  async listEntries(name: string): Promise<EntrySummary[]> {
    const collection = this.require(name);
    const located = await this.locateAll(collection);
    return located.map((entry) => this.summarize(collection, entry));
  }

  /**
   * Every entry of every collection with the text that holds it: the file's
   * text for glob() entries, the entry's values as JSON for file() entries.
   * The media browser scans it to show where a file is used.
   */
  async scanEntries(): Promise<
    { collection: string; id: string; title: string; path: string; text: string }[]
  > {
    const found: { collection: string; id: string; title: string; path: string; text: string }[] =
      [];
    for (const collection of this.collections.values()) {
      for (const entry of await this.locateAll(collection)) {
        const text =
          collection.source.loader === 'file'
            ? JSON.stringify(encodeValue(entry.data))
            : (decodeUtf8(entry.file.bytes) ?? '');
        found.push({
          collection: collection.name,
          id: entry.id,
          title: titleOf(collection, entry.data, entry.id),
          path: entry.path,
          text,
        });
      }
    }
    return found;
  }

  /**
   * Markdoc and Markdown files under the source folder, site-relative: what a
   * `{% partial file %}` can point at. The studio offers the ones named like
   * partials (`_name.mdoc`, or in a `partials` folder) and checks the rest.
   */
  async listPartials(): Promise<string[]> {
    const prefix = this.srcDir === '.' || this.srcDir === '' ? '' : `${this.srcDir}/`;
    const files = await this.storage.list(prefix ? { prefix } : {});
    return files
      .map((file) => file.path)
      .filter((path) => /\.(mdoc|md)$/.test(path))
      .sort();
  }

  async readEntry(name: string, id: string): Promise<EntryDocument | null> {
    const collection = this.require(name);
    // A link made from a file's path alone (a draft's, in Changes) doesn't know the entry's own `slug`.
    const entry =
      (await this.locate(collection, id)) ?? (await this.locateByPathId(collection, id));
    if (!entry) return null;
    return this.document(collection, entry);
  }

  /**
   * The entries a file's bytes hold, read as the collection reads its own:
   * for comparing two versions of a file that storage doesn't have side by
   * side, such as a draft and what it began from.
   */
  async documentsIn(name: string, file: StoredFile): Promise<EntryDocument[]> {
    const collection = this.require(name);
    const { source } = collection;
    if (source.loader === 'file') {
      const entries = await entriesIn(collection, source, file);
      return entries.map((entry) => this.document(collection, entry));
    }
    if (source.loader !== 'glob') return [];
    const entry = await this.readGlobFile(source, file, file);
    return entry ? [this.document(collection, entry)] : [];
  }

  private document(collection: CollectionManifest, entry: Located): EntryDocument {
    const status: EntryStatus = collection.editable ? entry.status : 'read-only';
    return {
      collection: collection.name,
      id: entry.id,
      path: entry.path,
      version: entry.version,
      format: entry.format,
      status,
      ...(entry.message !== undefined || !collection.editable
        ? { message: entry.message ?? readOnlyMessage(collection) }
        : {}),
      data: encodeValue(entry.data),
      ...(entry.body !== undefined ? { body: entry.body } : {}),
      ...(entry.rawFrontmatter !== undefined ? { rawFrontmatter: entry.rawFrontmatter } : {}),
    };
  }

  async saveEntry(request: SaveRequest): Promise<SaveResponse> {
    const collection = this.collections.get(request.collection);
    if (!collection) return failure(`There's no collection called "${request.collection}".`);
    if (!collection.editable) return failure(readOnlyMessage(collection));

    try {
      // Values from the raw YAML editor are parsed here, so they're validated like any other.
      let data = request.data === undefined ? undefined : decodeData(request.data);
      if (request.rawFrontmatter !== undefined) {
        const read = readYaml(request.rawFrontmatter);
        if (!read.editable) return failure(read.message);
        data = isPlainObject(read.value) ? read.value : {};
      }
      const issues = data === undefined ? [] : await this.check(collection.name, data);
      const kept = request.unfinished === true && this.keepsDrafts;
      if (issues.length > 0 && !kept) return { ok: false, reason: 'invalid', issues };
      const response =
        request.version === null
          ? await this.create(collection, request, data, issues.length > 0)
          : await this.update(collection, request, data, issues.length > 0);
      return response.ok && issues.length > 0 ? { ...response, unfinished: issues } : response;
    } catch (error) {
      if (error instanceof SerializationError) return failure(error.message);
      throw error;
    }
  }

  async deleteEntry(name: string, id: string, version: string): Promise<SaveResponse> {
    const collection = this.collections.get(name);
    if (!collection) return failure(`There's no collection called "${name}".`);
    if (!collection.editable) return failure(readOnlyMessage(collection));
    const entry = await this.locate(collection, id);
    if (!entry) return { ok: false, reason: 'conflict', message: GONE };
    if (entry.version !== version) return { ok: false, reason: 'conflict', message: CHANGED };

    let change: FileChange;
    if (collection.source.loader === 'file') {
      const format = dataFormat(collection.source);
      const next = writeCollectionEntry(entry.file.bytes, format, id, null);
      change = {
        op: 'put',
        path: entry.path,
        bytes: next.bytes,
        expectedVersion: entry.file.version,
      };
    } else {
      change = { op: 'delete', path: entry.path, expectedVersion: entry.file.version };
    }
    const hooks = collection.presentation.tree ? this.tree() : undefined;
    const extra = hooks ? await hooks.deleteChanges(collection, entry) : [];
    return this.commit(
      [change, ...extra],
      `Delete "${titleOf(collection, entry.data, id)}" from ${collection.label}`,
      { id, path: entry.path, version: '', reformatted: false },
      collection.name,
      this.mark(collection, entry.path, id, false),
    );
  }

  /**
   * Moves an entry of a flat collection to a new place by writing its
   * `orderBy` numbers: usually only its own, sometimes a few below it
   * (`placeAfter`). One change set, each file spliced as a save would be and
   * checked against the schema first.
   */
  async reorderEntry(request: ReorderEntryRequest): Promise<ReorderEntryResult> {
    const collection = this.collections.get(request.collection);
    if (!collection) return refused(`There's no collection called "${request.collection}".`);
    if (!collection.editable) return refused(readOnlyMessage(collection));
    const key = collection.presentation.orderBy;
    if (!key) return refused(`${collection.label} isn’t put in order by a field.`);

    const entries = await this.locateAll(collection);
    const titled = entries.map((entry) => ({
      entry,
      title: titleOf(collection, entry.data, entry.id),
    }));
    const plan = placeAfter(
      titled.map(({ entry, title }) => ({
        id: entry.id,
        title,
        value: orderValue(isPlainObject(entry.data) ? entry.data[key] : undefined),
      })),
      request.id,
      request.after,
    );
    if (!plan) return { ok: false, reason: 'conflict', message: ORDER_CHANGED };
    const position = { index: plan.index + 1, of: plan.order.length };
    if (plan.changes.length === 0) return { ok: true, position, changed: [] };

    // Several entries can share a file (a `file()` collection): each edit builds on the last.
    const files = new Map<string, { entry: Located; bytes: Uint8Array }>();
    const unfinished: Record<string, boolean> = {};
    for (const change of plan.changes) {
      const found = titled.find(({ entry }) => entry.id === change.id);
      if (!found) return { ok: false, reason: 'conflict', message: ORDER_CHANGED };
      const { entry, title } = found;
      if (entry.status !== 'editable' || !isPlainObject(entry.data)) {
        return refused(
          `“${title}” can’t be changed in the studio, so the order wasn’t changed. A developer needs to fix it.`,
        );
      }
      const data = { ...entry.data, [key]: change.value };
      const issues = await this.check(collection.name, data);
      // An unfinished draft can still be put in its place, as long as its number is right.
      if (issues.length > 0 && !(this.keepsDrafts && issues.every((i) => i.path[0] !== key))) {
        return refused(
          `“${title}” can’t take ${String(change.value)} as its ${key}, so the order wasn’t changed: ${issues.map((i) => i.message).join(' ')}`,
        );
      }
      const bytes = files.get(entry.path)?.bytes ?? entry.file.bytes;
      const { source } = collection;
      const result =
        source.loader === 'file'
          ? writeCollectionEntry(bytes, dataFormat(source), entry.id, data)
          : entry.format === 'json' || entry.format === 'yaml'
            ? writeDataFile(bytes, entry.format, data)
            : writeEntryFile(bytes, { data });
      files.set(entry.path, { entry, bytes: result.bytes });
      Object.assign(unfinished, this.mark(collection, entry.path, entry.id, issues.length > 0));
    }

    const moved = titled.find(({ entry }) => entry.id === request.id);
    const response = await this.commit(
      [...files.values()].map(({ entry, bytes }) => ({
        op: 'put' as const,
        path: entry.path,
        bytes,
        expectedVersion: entry.file.version,
      })),
      `Move “${moved?.title ?? request.id}” to a new place in ${collection.label}`,
      { id: request.id, path: moved?.entry.path ?? '', version: '', reformatted: false },
      collection.name,
      this.keepsDrafts ? unfinished : undefined,
    );
    if (response.ok) return { ok: true, position, changed: plan.changes.map((c) => c.id) };
    if (response.reason === 'invalid') return refused(ORDER_CHANGED);
    return response.reason === 'conflict'
      ? { ok: false, reason: 'conflict', message: ORDER_CHANGED }
      : { ok: false, reason: 'error', message: response.message };
  }

  // --- Earlier versions ------------------------------------------------

  /** Whether this storage can say what was there before. */
  get keepsHistory(): boolean {
    return this.storage.history !== undefined && this.storage.readAt !== undefined;
  }

  /**
   * An entry's versions, newest first, a page at a time, or null without the
   * entry. Each says what changed since the one before it, so the oldest of
   * a page waits for the next page, which is where that one is.
   */
  async history(name: string, id: string, cursor?: string): Promise<EntryHistory | null> {
    const collection = this.require(name);
    if (!this.storage.history || !this.storage.readAt) return { versions: [] };
    const entry =
      (await this.locate(collection, id)) ?? (await this.locateByPathId(collection, id));
    if (!entry) return null;
    const start = cursorOf(cursor);
    let path = start?.path ?? entry.path;
    let from = start?.commit;
    const shared = collection.source.loader === 'file';
    const found: { version: FileVersion; past: Located | null; key: string }[] = [];
    let more = true;
    // In a file that holds many entries, most versions are of another one.
    for (let page = 0; more && page < (shared ? SHARED_PAGES : 1); page++) {
      const answer = await this.storage.history(path, from === undefined ? {} : { from });
      more = answer.more;
      // The page after starts with the last one of the page before.
      const versions = answer.versions.slice(page === 0 ? 0 : 1);
      const read = await Promise.all(
        versions.map(async (version) => {
          const past = await this.pastEntry(collection, entry, version);
          return { version, past, key: past ? contentKey(past) : '' };
        }),
      );
      found.push(...read);
      const last = answer.versions.at(-1);
      if (!last) break;
      ({ path, commit: from } = last);
      if (shared && changesIn(found).length > SHARED_WANTED) break;
    }
    const versions: EntryVersion[] = [];
    found.forEach(({ version, past, key }, i) => {
      const before = found[i + 1];
      if (!before && more) return;
      if (!past || (shared && before?.key === key)) return;
      const older = before?.past ?? null;
      const same = found.find((other, at) => at > i + 1 && other.key === key);
      versions.push({
        commit: version.commit,
        at: version.at,
        by: version.by,
        summary: version.summary,
        studio: version.studio,
        entry: { ...this.document(collection, past), id: entry.id, status: 'read-only' },
        ...differences(past, older),
        moved: before !== undefined && before.version.path !== version.path,
        first: older === null,
        ...(same && before?.key !== key
          ? { restores: { commit: same.version.commit, at: same.version.at } }
          : {}),
      });
    });
    return { versions, ...(more && from !== undefined ? { next: `${from}:${path}` } : {}) };
  }

  /** The collection's deleted entries, the latest first, without any that are back. */
  async removedEntries(name: string, cursor?: string): Promise<RemovedEntries> {
    const collection = this.require(name);
    const { source } = collection;
    if (!this.keepsHistory || !collection.editable) return { entries: [] };
    if (source.loader === 'file') return this.removedFromFile(collection, source, cursor);
    if (source.loader !== 'glob' || !this.storage.removed) return { entries: [] };
    const prefix = source.base === '.' ? '' : `${source.base}/`;
    const matches = globMatcher(source.pattern);
    const [{ files, next }, now] = await Promise.all([
      this.storage.removed(prefix, cursor === undefined ? {} : { from: cursor }),
      this.locateAll(collection),
    ]);
    const paths = new Set(now.map((entry) => entry.path));
    const ids = new Set(now.map((entry) => entry.id));
    const gone = files.filter((file) => {
      if (paths.has(file.path) || !matches(file.path.slice(prefix.length))) return false;
      paths.add(file.path);
      return true;
    });
    const entries = await Promise.all(
      gone.map(async (file): Promise<RemovedEntry | null> => {
        const stored = await this.storage.readAt?.(file.path, file.commit);
        const past = stored ? await this.readGlobFile(source, stored, stored) : null;
        // Moved to another file, it's still here under its own name.
        if (!past || ids.has(past.id)) return null;
        return this.removedEntry(collection, past, file);
      }),
    );
    return {
      entries: entries.filter((entry) => entry !== null),
      ...(next ? { next } : {}),
    };
  }

  /** What a file of many entries once held and doesn't now. */
  private async removedFromFile(
    collection: CollectionManifest,
    source: FileSource,
    cursor: string | undefined,
  ): Promise<RemovedEntries> {
    const from = cursorOf(cursor);
    const now = new Set((await this.locateAll(collection)).map((entry) => entry.id));
    const page = await this.storage.history?.(
      from?.path ?? source.path,
      from ? { from: from.commit } : {},
    );
    if (!page) return { entries: [] };
    const held = await Promise.all(
      page.versions.map(async (version) => {
        const stored = await this.storage.readAt?.(version.path, version.commit);
        return { version, entries: stored ? await entriesIn(collection, source, stored) : [] };
      }),
    );
    const entries: RemovedEntry[] = [];
    held.forEach(({ entries: before, version: last }, i) => {
      const after = held[i - 1];
      if (!after) return;
      const kept = new Set(after.entries.map((entry) => entry.id));
      for (const past of before) {
        if (kept.has(past.id) || now.has(past.id)) continue;
        now.add(past.id);
        const { at, by } = after.version;
        entries.push(
          this.removedEntry(collection, { ...past, path: source.path }, { ...last, at, by }),
        );
      }
    });
    const last = page.versions.at(-1);
    return { entries, ...(page.more && last ? { next: `${last.commit}:${last.path}` } : {}) };
  }

  private removedEntry(
    collection: CollectionManifest,
    past: Located,
    from: Pick<FileVersion, 'commit' | 'at' | 'by'>,
  ): RemovedEntry {
    return {
      id: past.id,
      path: past.path,
      title: titleOf(collection, past.data, past.id),
      commit: from.commit,
      at: from.at,
      by: from.by,
      entry: { ...this.document(collection, past), status: 'read-only' },
    };
  }

  /**
   * Brings a deleted entry back to its own file, byte for byte, with the
   * pictures it uses. Refused when something else has its place by now.
   */
  async restoreEntry(request: RestoreEntryRequest): Promise<SaveResponse> {
    const collection = this.collections.get(request.collection);
    if (!collection) return failure(`There's no collection called "${request.collection}".`);
    if (!collection.editable) return failure(readOnlyMessage(collection));
    const { source } = collection;
    const stored = await this.storage.readAt?.(request.path, request.commit);
    if (!stored) return failure('That version can’t be found any more.');
    let past: Located | null | undefined;
    if (source.loader === 'glob') {
      const prefix = source.base === '.' ? '' : `${source.base}/`;
      const inside =
        request.path.startsWith(prefix) &&
        globMatcher(source.pattern)(request.path.slice(prefix.length));
      past = inside ? await this.readGlobFile(source, stored, stored) : null;
    } else if (source.loader === 'file') {
      past = (await entriesIn(collection, source, stored)).find((e) => e.id === request.id);
    }
    if (!past) return failure('That version can’t be found any more.');
    const taken =
      (await this.locate(collection, past.id)) ??
      (source.loader === 'glob' ? await this.storage.read(past.path) : null);
    if (taken) {
      return {
        ok: false,
        reason: 'conflict',
        message: 'Something else is in its place now, so it wasn’t restored.',
      };
    }
    const data = isPlainObject(past.data) ? past.data : {};
    const issues = past.status === 'editable' ? await this.check(collection.name, data) : [];
    if (issues.length > 0 && !this.keepsDrafts) return { ok: false, reason: 'invalid', issues };
    if (past.body !== undefined) {
      const refused = await this.checkBody(collection, past.format, past.body, past.path);
      if (refused) return refused;
    }
    let change: FileChange = {
      op: 'put',
      path: past.path,
      bytes: past.file.bytes,
      expectedVersion: null,
    };
    if (source.loader === 'file') {
      const file = await this.storage.read(source.path);
      if (!file) return failure(`${source.path} doesn't exist.`);
      try {
        const next = writeCollectionEntry(file.bytes, dataFormat(source), past.id, past.data);
        change = {
          op: 'put',
          path: source.path,
          bytes: next.bytes,
          expectedVersion: file.version,
        };
      } catch (error) {
        if (error instanceof SerializationError) return failure(error.message);
        throw error;
      }
    }
    const media = await this.missingMedia(request.commit, past.path, past.data, past.body);
    const response = await this.commit(
      [change, ...media],
      `Restore "${titleOf(collection, past.data, past.id)}" to ${collection.label}`,
      { id: past.id, path: change.path, version: '', reformatted: false },
      collection.name,
      this.mark(collection, change.path, past.id, issues.length > 0),
    );
    if (!response.ok) return response;
    const after = await this.locate(collection, past.id);
    return {
      ...response,
      ...(after ? { version: after.version } : {}),
      ...(issues.length > 0 ? { unfinished: issues } : {}),
    };
  }

  /** The entry as a version of its file has it, or null where that version doesn't hold it. */
  private async pastEntry(
    collection: CollectionManifest,
    entry: Located,
    version: FileVersion,
  ): Promise<Located | null> {
    const stored = await this.storage.readAt?.(version.path, version.commit);
    if (!stored) return null;
    const { source } = collection;
    if (source.loader === 'file') {
      return (await entriesIn(collection, source, stored)).find((e) => e.id === entry.id) ?? null;
    }
    if (source.loader !== 'glob') return null;
    const past = await this.readGlobFile(source, stored, stored);
    if (!past || dirOf(version.path) === dirOf(entry.path)) return past;
    // It was in another folder: its paths, as they'd be written from where it is now.
    const context = { settings: this.urls, pages: new Map(), files: new Map() };
    const place = { path: { from: version.path, to: entry.path } };
    const { format, body } = past;
    return {
      ...past,
      data: rewriteValues(past.data, collection.fields, context, place).data,
      ...(body !== undefined && (format === 'md' || format === 'mdx' || format === 'mdoc')
        ? { body: rewriteBody(body, format, context, place).text }
        : {}),
    };
  }

  /** The media an entry names that's gone from the site, as a version of the site had it. */
  private async missingMedia(
    commit: string,
    entryPath: string,
    data: DataValue | undefined,
    body: string | undefined,
  ): Promise<FileChange[]> {
    const { storage } = this;
    if (!storage.readAt) return [];
    const roots = [`${this.srcDir}/assets/`, 'public/'];
    const named = mediaNamed([...stringsIn(data), ...(body ? [body] : [])], entryPath).filter(
      (path) =>
        roots.some((root) => path.startsWith(root)) && MEDIA_TYPES[extensionOf(path)] !== undefined,
    );
    const there = await Promise.all(named.map((path) => this.storage.read(path)));
    const files = await Promise.all(
      named
        .filter((_, i) => !there[i])
        .map(async (path) => (await storage.readAt?.(path, commit)) ?? null),
    );
    return files.flatMap((file): FileChange[] =>
      file ? [{ op: 'put', path: file.path, bytes: file.bytes, expectedVersion: null }] : [],
    );
  }

  // --- Saves -----------------------------------------------------------

  private async update(
    collection: CollectionManifest,
    request: SaveRequest,
    data: DataObject | undefined,
    isUnfinished: boolean,
  ): Promise<SaveResponse> {
    const entry = await this.locate(collection, request.id);
    if (!entry) return { ok: false, reason: 'conflict', message: GONE };
    if (entry.version !== request.version) {
      return { ok: false, reason: 'conflict', message: CHANGED };
    }
    const mark = this.mark(collection, entry.path, entry.id, isUnfinished);
    if (request.body !== undefined) {
      const refused = await this.checkBody(collection, entry.format, request.body, entry.path);
      if (refused) return refused;
    }

    let result: { bytes: Uint8Array; changed: boolean; reformatted: boolean };
    const { source } = collection;
    if (source.loader === 'file') {
      if (data === undefined) return this.unchanged(entry);
      result = writeCollectionEntry(entry.file.bytes, dataFormat(source), entry.id, data);
    } else if (entry.format === 'json' || entry.format === 'yaml') {
      if (data === undefined) return this.unchanged(entry);
      result = writeDataFile(entry.file.bytes, entry.format, data);
    } else if (request.rawFrontmatter !== undefined) {
      const text = decodeUtf8(entry.file.bytes) ?? '';
      const split = splitFrontmatter(text);
      const withFrontmatter = split.format === null ? text : withRaw(split, request.rawFrontmatter);
      result = writeEntryFile(encodeUtf8(withFrontmatter), {
        ...(request.body !== undefined ? { body: request.body } : {}),
      });
      result = { ...result, changed: result.changed || withFrontmatter !== text };
    } else {
      result = writeEntryFile(entry.file.bytes, {
        ...(data !== undefined ? { data } : {}),
        ...(request.body !== undefined ? { body: request.body } : {}),
      });
    }

    // A draft that's being finished has to hear that it is, even when its words were right already.
    if (!result.changed && !(this.keepsDrafts && request.unfinished === false))
      return this.unchanged(entry);
    const id = entry.id;
    const title = titleOf(collection, data ?? entry.data, id);
    const media =
      request.restoredFrom === undefined
        ? []
        : await this.missingMedia(
            request.restoredFrom,
            entry.path,
            data ?? entry.data,
            request.body ?? entry.body,
          );
    const followed = await this.follow(collection, entry, result.bytes, data, request.address);
    if (!followed.ok) return followed.response;
    const response = await this.commit(
      [
        {
          op: 'put',
          path: entry.path,
          bytes: followed.bytes ?? result.bytes,
          expectedVersion: entry.file.version,
        },
        ...followed.changes,
        ...media,
      ],
      `Update "${title}" in ${collection.label}`,
      { id, path: entry.path, version: '', reformatted: result.reformatted },
      collection.name,
      mark,
    );
    if (!response.ok) return response;
    // The version the editor continues from: re-locate, since a slug edit can change the id.
    const after =
      (await this.locate(collection, idAfter(collection, entry, result.bytes, data))) ??
      (await this.locateByPath(collection, entry.path));
    const rewritten = followed.bytes ? { rewritten: true } : {};
    const brought =
      media.length > 0 ? { brought: media.flatMap((c) => (c.op === 'put' ? [c.path] : [])) } : {};
    return after
      ? { ...response, ...brought, ...rewritten, id: after.id, version: after.version }
      : { ...response, ...brought, ...rewritten };
  }

  /**
   * What goes with a save that changes the entry's address, or the answer
   * that asks first (`SaveRequest.address`).
   */
  private async follow(
    collection: CollectionManifest,
    entry: Located,
    bytes: Uint8Array,
    data: DataObject | undefined,
    wanted: SaveRequest['address'] = 'follow',
  ): Promise<
    { ok: true; changes: FileChange[]; bytes?: Uint8Array } | { ok: false; response: SaveResponse }
  > {
    const none = { ok: true as const, changes: [] };
    const hooks = this.tree();
    if (!hooks || wanted === 'leave') return none;
    const file: StoredFile = { ...entry.file, bytes };
    const { source } = collection;
    const after =
      source.loader === 'glob'
        ? await this.readGlobFile(source, entry, file)
        : {
            ...entry,
            id: idAfter(collection, entry, bytes, data),
            file,
            data: data ?? entry.data,
          };
    if (!after) return none;
    const change = await hooks.addressChange(collection, entry, after);
    if (!change) return none;
    const ask = (asked: AddressChange) => ({
      ok: false as const,
      response: {
        ok: false as const,
        reason: 'address' as const,
        message:
          change.from !== null && change.to !== null
            ? `This changes the page’s address from ${change.from} to ${change.to}.`
            : `This changes the entry’s slug from “${entry.id}” to “${after.id}”.`,
        change: asked,
      },
    });
    if (wanted === 'hold') return ask(change);
    const followed = await hooks.followAddress(collection, entry, after);
    if (!followed.ok) return followed;
    const { links, references } = followed;
    // Nothing on the site knows the old address or ID, so there's nothing to ask about.
    if (wanted === 'ask' && (change.redirect || links + references > 0))
      return ask({ ...change, links, references });
    return followed;
  }

  private async create(
    collection: CollectionManifest,
    request: SaveRequest,
    data: DataObject | undefined,
    isUnfinished: boolean,
  ): Promise<SaveResponse> {
    const values = data ?? {};
    const { source } = collection;
    const slug = slugify(request.slug ?? stringValue(values.title) ?? stringValue(values.name));
    const noName = 'Give the entry a title or a file name first.';

    if (source.loader === 'file') {
      const existing = await this.storage.read(source.path);
      if (!existing) return failure(`${source.path} doesn't exist.`);
      const format = dataFormat(source);
      const file = readCollectionFile(existing.bytes, format);
      if (file.status !== 'editable') return failure(file.message);
      // A list whose items are named by a field of their own (`slug`) needs no
      // `id` beside it: Astro would take that first, and the two could differ.
      const own = file.shape === 'array' ? entryIdOf(values) : null;
      const id = own ?? slug;
      if (!id) return failure(noName);
      if (file.entries.some((e) => e.id === id)) {
        return {
          ok: false,
          reason: 'conflict',
          message: `An entry called "${id}" already exists.`,
        };
      }
      const item = file.shape === 'array' && own === null ? { id, ...values } : values;
      const next = writeCollectionEntry(existing.bytes, format, id, item);
      const response = await this.commit(
        [{ op: 'put', path: source.path, bytes: next.bytes, expectedVersion: existing.version }],
        `Add "${titleOf(collection, values, id)}" to ${collection.label}`,
        { id, path: source.path, version: '', reformatted: next.reformatted },
        collection.name,
        this.mark(collection, source.path, id, isUnfinished),
      );
      if (!response.ok) return response;
      const after = await this.locate(collection, id);
      return after ? { ...response, version: after.version } : response;
    }

    if (!slug) return failure(noName);
    if (source.loader !== 'glob') return failure(readOnlyMessage(collection));
    // A copy (Duplicate) keeps the original's format. If the original has gone
    // since the copy was opened, the copy is saved as any new entry would be.
    const original = request.copyOf ? await this.locate(collection, request.copyOf.id) : null;
    const extension = original
      ? original.path.slice(original.path.lastIndexOf('.') + 1)
      : newEntryExtension(source);
    let relative = `${expandNewEntryPath(collection.presentation.newEntryPath, slug, this.now())}.${extension}`;
    let placement: FileChange[] = [];
    const hooks = collection.presentation.tree ? this.tree() : undefined;
    if (hooks) {
      const placed = await hooks.placeNew(collection, {
        parent: request.parent ?? '',
        slug,
        data: values,
        ...(original ? { after: original.id, extension } : {}),
      });
      if (!placed.ok) return placed.response;
      relative = placed.relative;
      placement = placed.changes;
    }
    const folder = hooks ? '' : (request.folder ?? '');
    if (folder) {
      // Only a folder that's there: this chooses a place, it doesn't make one.
      const inside = `${joinBase(source.base, folder)}/`;
      const held = await this.globFiles(source);
      if (
        !takesFolder(collection) ||
        folder.split('/').some((part) => part === '' || part === '.' || part === '..') ||
        !held.some((file) => file.path.startsWith(inside))
      ) {
        return failure(`There's no folder called "${folder}" here. Choose another one.`);
      }
      relative = `${folder}/${relative}`;
    }
    if (!globMatcher(source.pattern)(relative)) {
      return failure(
        `New entries would be saved as ${relative}, which this collection's pattern (${String(source.pattern)}) doesn't include. Set newEntryPath in vesper.config.ts.`,
      );
    }
    const path = joinBase(source.base, relative);
    const id = defaultEntryId(relative, values);
    if (await this.locate(collection, id)) {
      return { ok: false, reason: 'conflict', message: `An entry called "${id}" already exists.` };
    }
    // The studio writes paths relative to the file (images, imports, partials)
    // from the original's folder, or a new entry's from the collection's own.
    // Landing elsewhere, they're rewritten to the same files, as a move does.
    let copied = values;
    let body = request.body;
    const from = original?.path ?? joinBase(source.base, `new-entry.${extension}`);
    if (dirOf(from) !== dirOf(path)) {
      const context = { settings: this.urls, pages: new Map(), files: new Map() };
      const place = { path: { from, to: path } };
      const rewritten = rewriteValues(values, collection.fields, context, place).data;
      if (isPlainObject(rewritten)) copied = rewritten;
      if (
        body !== undefined &&
        (extension === 'md' || extension === 'mdx' || extension === 'mdoc')
      ) {
        body = rewriteBody(body, extension, context, place).text;
      }
    }
    if (body !== undefined) {
      const refused = await this.checkBody(collection, extension, body, path);
      if (refused) return refused;
    }
    const written = original
      ? copiedFile(original, copied, body)
      : { bytes: newFileBytes(relative, copied, body), reformatted: false };
    const response = await this.commit(
      [...placement, { op: 'put', path, bytes: written.bytes, expectedVersion: null }],
      `Add "${titleOf(collection, values, id)}" to ${collection.label}`,
      { id, path, version: await gitBlobSha(written.bytes), reformatted: written.reformatted },
      collection.name,
      this.mark(collection, path, id, isUnfinished),
    );
    return response;
  }

  /** A save refused for a body the site couldn't be built with, or null to go ahead. */
  private async checkBody(
    collection: CollectionManifest,
    format: string,
    body: string,
    path: string,
  ): Promise<SaveResponse | null> {
    if (!this.validateBody || (format !== 'md' && format !== 'mdx' && format !== 'mdoc'))
      return null;
    const bodyIssues = await this.validateBody({ collection: collection.name, format, body, path });
    if (!bodyIssues.some((issue) => issue.level === 'error')) return null;
    return { ok: false, reason: 'invalid', issues: [], bodyIssues };
  }

  /**
   * Commits a change set, answering in the studio's terms. Adapters with
   * history record the collection as a `Vesper-Collection` trailer.
   */
  async commit(
    changes: FileChange[],
    summary: string,
    success: { id: string; path: string; version: string; reformatted: boolean },
    collection?: string,
    unfinished?: ChangeSet['unfinished'],
  ): Promise<SaveResponse> {
    const result = await this.storage.commit({
      changes,
      ...(unfinished ? { unfinished } : {}),
      message: {
        summary,
        ...(collection ? { trailers: { 'Vesper-Collection': collection } } : {}),
      },
    });
    if (result.ok) {
      const put = changes.find(
        (c): c is Extract<FileChange, { op: 'put' }> => c.op === 'put' && c.path === success.path,
      );
      const version = success.version || (put ? await gitBlobSha(put.bytes) : '');
      return { ok: true, ...success, version };
    }
    if (result.reason === 'conflict') {
      const exists = result.conflicts.some((c) => c.expected === null && c.actual !== null);
      return {
        ok: false,
        reason: 'conflict',
        message: exists ? 'A file with that name already exists.' : CHANGED,
      };
    }
    return failure(result.message);
  }

  /** Whether saves are the cloud's drafts, which may be unfinished: everywhere else a save can be built at once. */
  private get keepsDrafts(): boolean {
    return this.storage.kind === 'cloud';
  }

  /** What a save's checks found of one entry, for the draft that takes it. */
  private mark(
    collection: CollectionManifest,
    path: string,
    id: string,
    isUnfinished: boolean,
  ): ChangeSet['unfinished'] {
    if (!this.keepsDrafts) return undefined;
    return { [entryKey(path, collection.source.loader === 'file' ? id : undefined)]: isUnfinished };
  }

  private unchanged(entry: Located): SaveResponse {
    return { ok: true, id: entry.id, path: entry.path, version: entry.version, reformatted: false };
  }

  // --- Finding entries -------------------------------------------------

  private require(name: string): CollectionManifest {
    const collection = this.collections.get(name);
    if (!collection) throw new Error(`There's no collection called "${name}".`);
    return collection;
  }

  private async globFiles(source: GlobSource): Promise<StorageEntry[]> {
    const prefix = source.base === '.' ? '' : `${source.base}/`;
    const matches = globMatcher(source.pattern);
    const files = await this.storage.list(prefix ? { prefix } : {});
    return files.filter((file) => matches(file.path.slice(prefix.length)));
  }

  private async locateAll(collection: CollectionManifest): Promise<Located[]> {
    const { source } = collection;
    if (source.loader === 'glob') {
      // Asked for together, never one after another: the cloud answers many files in one
      // request, and a list of 346 events took a request each, over a minute (December 2026).
      const files = await this.globFiles(source);
      const located = await Promise.all(files.map((entry) => this.readGlobFile(source, entry)));
      return located.filter((entry) => entry !== null);
    }
    if (source.loader === 'file') {
      return (await this.fileLocated(collection, source)) ?? [];
    }
    return [];
  }

  private async locate(collection: CollectionManifest, id: string): Promise<Located | null> {
    const { source } = collection;
    if (source.loader === 'glob') {
      // Most IDs are their path: try the files an ID can come from before reading every entry.
      for (const relative of candidatePaths(id, source.formats)) {
        const entry = await this.storage.read(joinBase(source.base, relative));
        if (!entry || !globMatcher(source.pattern)(relative)) continue;
        const located = await this.readGlobFile(source, { path: entry.path }, entry);
        if (located?.id === id) return located;
      }
    }
    return (await this.locateAll(collection)).find((entry) => entry.id === id) ?? null;
  }

  /** The entry whose file would have this ID if it had no `slug` of its own. */
  private async locateByPathId(
    collection: CollectionManifest,
    id: string,
  ): Promise<Located | null> {
    const { source } = collection;
    if (source.loader !== 'glob') return null;
    const prefix = source.base === '.' ? '' : `${source.base}/`;
    const file = (await this.globFiles(source)).find(
      (entry) => defaultEntryId(entry.path.slice(prefix.length)) === id,
    );
    return file ? this.readGlobFile(source, file) : null;
  }

  private async locateByPath(
    collection: CollectionManifest,
    path: string,
  ): Promise<Located | null> {
    return (await this.locateAll(collection)).find((entry) => entry.path === path) ?? null;
  }

  private async readGlobFile(
    source: GlobSource,
    entry: Pick<StorageEntry, 'path'> & { modifiedAt?: string },
    file?: StoredFile,
  ): Promise<Located | null> {
    const stored = file ?? (await this.storage.read(entry.path));
    if (!stored) return null;
    const prefix = source.base === '.' ? '' : `${source.base}/`;
    const relative = stored.path.slice(prefix.length);
    const extension = relative.slice(relative.lastIndexOf('.') + 1).toLowerCase();
    const common = {
      path: stored.path,
      file: stored,
      version: stored.version,
      ...(entry.modifiedAt !== undefined ? { modifiedAt: entry.modifiedAt } : {}),
    };

    if (CONTENT_EXTENSIONS.has(extension)) {
      const format: EntryFormat =
        extension === 'mdx' ? 'mdx' : extension === 'mdoc' ? 'mdoc' : 'md';
      const read = readEntryFile(stored.bytes);
      if (read.status === 'read-only') {
        return {
          ...common,
          id: defaultEntryId(relative),
          format,
          status: 'read-only',
          message: read.message,
          data: {},
        };
      }
      const data = read.data;
      const id = defaultEntryId(relative, isPlainObject(data) ? data : null);
      return {
        ...common,
        id,
        format,
        status: read.status,
        ...(read.status === 'source-only'
          ? { message: read.message, rawFrontmatter: read.split.raw }
          : {}),
        data,
        body: read.body,
      };
    }

    const dataFormatName = dataFormatOf(relative);
    if (dataFormatName === 'json' || dataFormatName === 'yaml') {
      const read = readDataFile(stored.bytes, dataFormatName);
      const data = read.value;
      return {
        ...common,
        id: defaultEntryId(relative, isPlainObject(data) ? data : null),
        format: dataFormatName,
        status: read.status,
        ...(read.status !== 'editable' ? { message: read.message } : {}),
        data,
      };
    }
    return {
      ...common,
      id: defaultEntryId(relative),
      format: 'yaml',
      status: 'read-only',
      message: 'TOML files can be read but not edited yet.',
      data: {},
    };
  }

  private async fileLocated(
    collection: CollectionManifest,
    source: FileSource,
  ): Promise<Located[] | null> {
    const stored = await this.storage.read(source.path);
    if (!stored) return null;
    const entries = await entriesIn(collection, source, stored);
    if (entries.length === 0) return [];
    const [listed] = (await this.storage.list({ prefix: source.path })).filter(
      (e) => e.path === source.path,
    );
    return listed?.modifiedAt === undefined
      ? entries
      : entries.map((entry) => ({ ...entry, modifiedAt: listed.modifiedAt as string }));
  }

  private summarize(collection: CollectionManifest, entry: Located): EntrySummary {
    const data = isPlainObject(entry.data) ? entry.data : {};
    const fields: Record<string, unknown> = {};
    // The order and date fields too, which the list sorts by even when they aren't columns, and
    // the words that links to the entry show.
    const { listFields = [], orderBy, listDate, linkText = [] } = collection.presentation;
    for (const key of [...listFields, orderBy, listDate?.field, ...linkText]) {
      if (key === undefined) continue;
      if (data[key] !== undefined) fields[key] = encodeValue(data[key]);
    }
    const { publishAt, unpublishAt } = publishWindow(collection.presentation.schedule, data);
    return {
      id: entry.id,
      path: entry.path,
      title: titleOf(collection, data, entry.id),
      status: collection.editable ? entry.status : 'read-only',
      fields,
      ...(entry.modifiedAt !== undefined ? { updatedAt: entry.modifiedAt } : {}),
      ...(data.draft === true ? { draft: true } : {}),
      ...(publishAt || unpublishAt
        ? {
            schedule: {
              ...(publishAt ? { publishAt: publishAt.toISOString() } : {}),
              ...(unpublishAt ? { unpublishAt: unpublishAt.toISOString() } : {}),
            },
          }
        : {}),
    };
  }

  /**
   * Every change still to come after `now` in the site's scheduled
   * collections, soonest first, with each entry's title (spec §6.17): the
   * studio's Scheduled view, read from the files in every mode.
   */
  async scheduledChanges(now: Date): Promise<ScheduledChange[]> {
    const titles = new Map<string, string>();
    const entries = [];
    for (const collection of this.collections.values()) {
      if (!collection.presentation.schedule) continue;
      for (const entry of await this.locateAll(collection)) {
        titles.set(`${collection.name}/${entry.id}`, titleOf(collection, entry.data, entry.id));
        entries.push({
          collection: collection.name,
          id: entry.id,
          path: entry.path,
          data: entry.data,
        });
      }
    }
    return scheduledEvents([...this.collections.values()], entries, now).map((event) => ({
      ...event,
      at: event.at.toISOString(),
      title: titles.get(`${event.collection}/${event.id}`) ?? event.id,
    }));
  }
}

const CHANGED =
  'This entry changed since you opened it. Copy your edits somewhere safe, then reload to see the new version.';
const GONE = 'This entry was deleted or renamed since you opened it.';
const ORDER_CHANGED =
  'The list changed since it was loaded, so the order wasn’t changed. Try again in the list as it is now.';

function failure(message: string): SaveResponse {
  return { ok: false, reason: 'error', message };
}

function refused(message: string): ReorderEntryResult {
  return { ok: false, reason: 'error', message };
}

function readOnlyMessage(collection: CollectionManifest): string {
  switch (collection.readOnlyReason) {
    case 'custom-loader':
      return `${collection.label} uses a custom loader, so Vesper can't tell where its entries are saved.`;
    case 'unsupported-format':
      return `${collection.label} is stored in a format Vesper can read but not edit yet.`;
    case 'config-error':
      return `${collection.label} couldn't be loaded from the content config. A developer needs to fix it.`;
    default:
      return `${collection.label} is read only.`;
  }
}

function dataFormat(source: FileSource): DataFormat {
  if (source.format === 'json' || source.format === 'yaml') return source.format;
  throw new SerializationError('unsupported', `${source.path} can be read but not edited yet.`);
}

/** A file() entry's version: the git blob SHA of its canonical JSON, so edits to other entries in the same file don't conflict. */
async function entryVersion(data: DataValue): Promise<string> {
  return `entry:${await gitBlobSha(encodeUtf8(canonicalJson(encodeValue(data))))}`;
}

/** The entries a stored `file()` file holds, or none where it can't be read as one. */
async function entriesIn(
  collection: CollectionManifest,
  source: FileSource,
  stored: StoredFile,
): Promise<Located[]> {
  const { format } = source;
  if (format !== 'json' && format !== 'yaml') return [];
  const file = readCollectionFile(stored.bytes, format);
  if (file.status !== 'editable') return [];
  return Promise.all(
    file.entries.map(async (entry) => ({
      id: entry.id,
      path: source.path,
      file: stored,
      version: await entryVersion(entry.data),
      format,
      status: collection.editable ? ('editable' as const) : ('read-only' as const),
      data: entry.data,
    })),
  );
}

/** How many of a shared file's versions are looked through for one entry's, and how many of its own are enough. */
const SHARED_PAGES = 5;
const SHARED_WANTED = 10;

/** `<commit>:<path>`: where a page of history goes on, or undefined for the start. */
/** Where a page of history goes on from. */
export function cursorOf(cursor: string | undefined): { commit: string; path: string } | undefined {
  const colon = cursor?.indexOf(':') ?? -1;
  if (cursor === undefined || colon === -1) return undefined;
  const commit = cursor.slice(0, colon);
  return isCommit(commit) ? { commit, path: cursor.slice(colon + 1) } : undefined;
}

/** All an editor could change of an entry, as text to compare. */
function contentKey(entry: Located): string {
  return JSON.stringify([
    canonicalJson(encodeValue(entry.data)),
    entry.body ?? null,
    entry.rawFrontmatter ?? null,
  ]);
}

/** The versions in which the entry itself changed. */
function changesIn<T extends { key: string }>(found: readonly T[]): T[] {
  return found.filter((one, i) => one.key !== '' && one.key !== found[i + 1]?.key);
}

function differences(
  now: Located,
  before: Located | null,
): Pick<EntryVersion, 'changed' | 'bodyChanged'> {
  if (!before) return { changed: [], bodyChanged: false };
  const [a, b] = [now, before].map(({ data }) => (isPlainObject(data) ? data : {})) as [
    DataObject,
    DataObject,
  ];
  const text = (value: DataValue) => (value === undefined ? '' : canonicalJson(encodeValue(value)));
  return {
    changed: [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
      (key) => text(a[key]) !== text(b[key]),
    ),
    bodyChanged: (now.body ?? '') !== (before.body ?? ''),
  };
}

/** Every string in a value, however deep. */
function stringsIn(value: DataValue | undefined): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsIn);
  return isPlainObject(value) ? Object.values(value).flatMap(stringsIn) : [];
}

function newest(files: { modifiedAt?: string }[]): { updatedAt?: string } {
  const times = files.map((f) => f.modifiedAt).filter((t): t is string => t !== undefined);
  if (times.length === 0) return {};
  return { updatedAt: times.reduce((a, b) => (a > b ? a : b)) };
}

/** The entry's display title: its title-like field, else its first list field, else its ID. */
export function titleOf(collection: CollectionManifest, data: DataValue, id: string): string {
  if (!isPlainObject(data)) return id;
  const keys = [
    ...(collection.fields ?? [])
      .filter((f) => f.path.length === 1 && f.kind === 'string')
      .map((f) => f.path[0] as string)
      .filter((key) => ['title', 'name', 'label', 'heading'].includes(key)),
    'title',
    'name',
    ...(collection.presentation.listFields ?? []).slice(0, 1),
  ];
  for (const key of keys) {
    const value = stringValue(data[key]) ?? dayInWords(data[key]);
    if (value) return value;
  }
  return id;
}

/** "June 23, 2026" for a calendar date, which titles entries that have nothing else, such as meetings. */
function dayInWords(value: DataValue): string | undefined {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return undefined;
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(value);
}

function stringValue(value: DataValue): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** Lower-case, dash-separated, safe in any file system. Slashes keep nesting. */
export function slugify(input: string | undefined): string {
  if (!input) return '';
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split('/')
    .map((segment) => githubSlug(segment).replace(/-{2,}/g, '-').replace(/^-|-$/g, ''))
    .filter(Boolean)
    .join('/');
}

/**
 * Whether a new entry's folder is the editor's to choose: a tree puts it
 * under its parent, and `newEntryPath` is the site saying where.
 */
export function takesFolder(collection: CollectionManifest): boolean {
  const { source, presentation } = collection;
  return source.loader === 'glob' && !presentation.tree && presentation.newEntryPath === undefined;
}

/** `newEntryPath` tokens (spec §6.5): `:slug`, `:year`, `:month`, `:day`. Defaults to `:slug`. */
export function expandNewEntryPath(pattern: string | undefined, slug: string, now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (pattern ?? ':slug')
    .replace(/^\/+|\/+$/g, '')
    .replaceAll(':slug', slug)
    .replaceAll(':year', String(now.getFullYear()))
    .replaceAll(':month', pad(now.getMonth() + 1))
    .replaceAll(':day', pad(now.getDate()));
}

/**
 * A copy's file: the original's text with the copy's values and body spliced
 * in, through the same writers as a save. The values are complete, so what
 * the original holds now doesn't leak into the copy.
 */
function copiedFile(
  original: Located,
  data: DataObject,
  body: string | undefined,
): { bytes: Uint8Array; reformatted: boolean } {
  if (original.format === 'json' || original.format === 'yaml') {
    return writeDataFile(original.file.bytes, original.format, data);
  }
  return writeEntryFile(original.file.bytes, { data, ...(body !== undefined ? { body } : {}) });
}

function newEntryExtension(source: GlobSource): string {
  return source.formats.find((ext) => ext !== 'toml') ?? 'md';
}

function joinBase(base: string, relative: string): string {
  return base === '.' || base === '' ? relative : `${base}/${relative}`;
}

/** Files an entry ID could have come from, most likely first. */
function candidatePaths(id: string, formats: readonly string[]): string[] {
  const extensions = formats.length > 0 ? formats : ['md'];
  return extensions.flatMap((ext) => [`${id}.${ext}`, `${id}/index.${ext}`]);
}

/** A new entry file's bytes: frontmatter (or a data file) in the house style, plus an optional body. */
export function newFileBytes(
  relative: string,
  data: DataObject,
  body: string | undefined,
): Uint8Array {
  const extension = relative.slice(relative.lastIndexOf('.') + 1).toLowerCase();
  if (CONTENT_EXTENSIONS.has(extension)) {
    const text =
      body === undefined || body === '' ? '\n' : body.startsWith('\n') ? body : `\n${body}`;
    return writeEntryFile(encodeUtf8(text), { data }).bytes;
  }
  if (extension === 'json') {
    return encodeUtf8(`${JSON.stringify(encodeJson(data), null, 2)}\n`);
  }
  // Block style: starting from `{}` would keep the flow map.
  const yaml = writeYaml('', data, { expect: 'any' }).text;
  return encodeUtf8(yaml.endsWith('\n') ? yaml : `${yaml}\n`);
}

/** JSON has no dates: write them as ISO strings, as a JSON data file would hold them. */
function encodeJson(value: DataValue): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(encodeJson);
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, encodeJson(v)]),
    );
  }
  return value;
}
