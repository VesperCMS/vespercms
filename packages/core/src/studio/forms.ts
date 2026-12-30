import { readDataFile, writeDataFile } from '../files/data-file.ts';
import { deepEqual, isPlainObject, type DataValue } from '../files/equal.ts';
import { SerializationError } from '../files/errors.ts';
import type { FieldModel } from '../field-model.ts';
import { formLeaves, formTitle } from '../forms/fields.ts';
import {
  formFileData,
  formFileIssues,
  formOfPath,
  formPath,
  formShapeIssues,
  nameFrom,
  readFormFile,
  type FormFile,
} from '../forms/file.ts';
import type { Manifest } from '../manifest/types.ts';
import { childrenFor } from '../schema/variants.ts';
import { gitBlobSha } from '../storage/git-blob-sha.ts';
import type { FileChange, StorageAdapter, StoredFile, VersionAuthor } from '../storage/types.ts';
import type { FieldIssue } from './protocol.ts';
import { cursorOf, newFileBytes, titleOf, type ContentService } from './service.ts';

/*
 * The studio's forms over any storage adapter (DECISIONS.md, "A form made in
 * the studio is a file in the site's repository"): the ones in the site's
 * code, which are read only here and come from the manifest, and the ones
 * made in the studio, each its own file, read as storage has them. In the
 * cloud that's with their drafts, so a form shows as it's being written.
 */

export type FormSummary = {
  name: string;
  title: string;
  questions: number;
  /** `code`: in forms.config.ts. `problem`: a file the builder can't open, which a developer has to fix. */
  source: 'file' | 'code' | 'problem';
  /** Its file, for a form that has one. */
  path?: string;
};

export type FormUse = { collection: string; id: string; title: string };

export type FormDocument = {
  name: string;
  path: string;
  version: string;
  file: FormFile;
  /** The pages and entries whose text or fields name it. */
  usedBy: FormUse[];
};

export type SaveFormRequest = {
  /** Null makes a new form, named from its title. */
  name: string | null;
  /** The version the edit started from; null for a new form. */
  version: string | null;
  file: FormFile;
};

export type SaveFormResult =
  | { ok: true; name: string; path: string; version: string }
  | { ok: false; reason: 'invalid'; issues: FieldIssue[] }
  | { ok: false; reason: 'conflict' | 'error'; message: string };

export type DeleteFormResult =
  | { ok: true }
  | { ok: false; reason: 'used'; usedBy: FormUse[] }
  | { ok: false; reason: 'conflict' | 'error'; message: string };

/** A form as it was published at one time (`EntryVersion`, for a form). */
export type FormVersion = {
  commit: string;
  at: string;
  by: VersionAuthor[];
  summary: string;
  studio: boolean;
  file: FormFile;
  /** What differs from the version before, in the builder's words: "Form name", “Phone number”. */
  changed: string[];
  first: boolean;
  restores?: { commit: string; at: string };
};

export type FormHistory = { versions: FormVersion[]; next?: string };

/** A form that was deleted, as it last was. Its `id` is its name. */
export type RemovedForm = {
  id: string;
  path: string;
  title: string;
  commit: string;
  at: string;
  by: VersionAuthor[];
  file: FormFile;
};

export type RemovedForms = { forms: RemovedForm[]; next?: string };

const CHANGED =
  'This form changed since you opened it. Copy your edits somewhere safe, then reload to see the new version.';
const GONE = 'This form was deleted since you opened it.';
const NO_FOLDER = 'This site can’t keep forms made here yet. It needs a newer version of Vesper.';

export class FormService {
  private readonly storage: StorageAdapter;
  private readonly manifest: Manifest;
  private readonly content: ContentService;

  constructor(storage: StorageAdapter, manifest: Manifest, content: ContentService) {
    this.storage = storage;
    this.manifest = manifest;
    this.content = content;
  }

  /** Every form of the site, by title. */
  async list(): Promise<FormSummary[]> {
    const files = await this.files();
    const found = await Promise.all(
      files.map(async ({ name, path }): Promise<FormSummary> => {
        const read = readForm(await this.storage.read(path));
        // A form in the code by the same name is the one the site draws.
        if (!read.ok || this.inCode().some((form) => form.name === name))
          return { name, title: name, questions: 0, source: 'problem', path };
        return {
          name,
          title: read.file.title.trim() || name,
          questions: read.file.questions.length,
          source: 'file',
          path,
        };
      }),
    );
    const code = this.inCode().map((form): FormSummary => ({
      name: form.name,
      title: formTitle(form),
      questions: formLeaves(form.fields).length,
      source: 'code',
    }));
    return [...found, ...code].sort(
      (a, b) => a.title.localeCompare(b.title) || a.name.localeCompare(b.name),
    );
  }

  /** A form made in the studio, or null when there's none by that name that can be opened. */
  async read(name: string): Promise<FormDocument | null> {
    const path = formPath(this.manifest, name);
    if (path === null || formOfPath(this.manifest, path) !== name) return null;
    const stored = await this.storage.read(path);
    const read = readForm(stored);
    if (!stored || !read.ok) return null;
    return {
      name,
      path,
      version: stored.version,
      file: read.file,
      usedBy: await this.usedBy(name),
    };
  }

  /** Saves a form as one file, splicing what changed into the file there is. */
  async save(request: SaveFormRequest): Promise<SaveFormResult> {
    const issues = formFileIssues(request.file);
    if (issues.length > 0) return { ok: false, reason: 'invalid', issues };
    const title = request.file.title.trim();
    if (request.name === null) {
      const names = [
        ...(await this.files()).map((file) => file.name),
        ...this.manifest.forms.map((form) => form.name),
      ];
      const name = nameFrom(title, names, 'form');
      const path = formPath(this.manifest, name);
      if (path === null) return { ok: false, reason: 'error', message: NO_FOLDER };
      const bytes = newFileBytes(path, formFileData(request.file), undefined);
      return this.put(
        name,
        { op: 'put', path, bytes, expectedVersion: null },
        `Add the form “${title}”`,
      );
    }

    const path = formPath(this.manifest, request.name);
    if (path === null || formOfPath(this.manifest, path) !== request.name)
      return { ok: false, reason: 'error', message: NO_FOLDER };
    const stored = await this.storage.read(path);
    if (!stored) return { ok: false, reason: 'conflict', message: GONE };
    if (stored.version !== request.version)
      return { ok: false, reason: 'conflict', message: CHANGED };
    let bytes: Uint8Array;
    try {
      const before = readDataFile(stored.bytes, 'yaml');
      const next = writeDataFile(stored.bytes, 'yaml', formFileData(request.file, before.value));
      if (!next.changed) return { ok: true, name: request.name, path, version: stored.version };
      bytes = next.bytes;
    } catch (error) {
      if (error instanceof SerializationError)
        return { ok: false, reason: 'error', message: error.message };
      throw error;
    }
    return this.put(
      request.name,
      { op: 'put', path, bytes, expectedVersion: stored.version },
      `Edit the form “${title}”`,
    );
  }

  /** Deletes a form, unless something still shows it: the site couldn't be built without it. */
  async remove(name: string, version: string): Promise<DeleteFormResult> {
    const path = formPath(this.manifest, name);
    const stored = path === null ? null : await this.storage.read(path);
    if (path === null || !stored) return { ok: false, reason: 'conflict', message: GONE };
    if (stored.version !== version) return { ok: false, reason: 'conflict', message: CHANGED };
    const usedBy = await this.usedBy(name);
    if (usedBy.length > 0) return { ok: false, reason: 'used', usedBy };
    const read = readForm(stored);
    const result = await this.storage.commit({
      changes: [{ op: 'delete', path, expectedVersion: stored.version }],
      message: { summary: `Delete the form “${(read.ok && read.file.title.trim()) || name}”` },
    });
    if (result.ok) return { ok: true };
    return result.reason === 'conflict'
      ? { ok: false, reason: 'conflict', message: CHANGED }
      : { ok: false, reason: 'error', message: result.message };
  }

  /**
   * A form's versions, newest first, a page at a time, or null without the
   * form. The oldest of a page waits for the next, as an entry's does.
   */
  async history(name: string, cursor?: string): Promise<FormHistory | null> {
    const current = formPath(this.manifest, name);
    if (current === null || formOfPath(this.manifest, current) !== name) return null;
    const { storage } = this;
    if (!storage.history || !storage.readAt) return { versions: [] };
    const start = cursorOf(cursor);
    const page = await storage.history(start?.path ?? current, start ? { from: start.commit } : {});
    if (page.versions.length === 0) return null;
    const found = await Promise.all(
      page.versions.map(async (version) => {
        const read = readForm((await storage.readAt?.(version.path, version.commit)) ?? null);
        return { version, file: read.ok ? read.file : null };
      }),
    );
    const versions = found.flatMap(({ version, file }, i): FormVersion[] => {
      const before = found[i + 1];
      // A version the builder can't read is a developer's half-way state: nothing to show or restore.
      if ((!before && page.more) || !file) return [];
      const same = found.find(
        (other, at) => at > i + 1 && other.file && deepEqual(other.file, file),
      )?.version;
      const { commit, at, by, summary, studio } = version;
      return [
        {
          commit,
          at,
          by,
          summary,
          studio,
          file,
          changed: before?.file ? formDifferences(before.file, file) : [],
          first: !before,
          ...(same && !deepEqual(before?.file, file)
            ? { restores: { commit: same.commit, at: same.at } }
            : {}),
        },
      ];
    });
    const last = page.versions.at(-1);
    return {
      versions,
      ...(page.more && last ? { next: `${last.commit}:${last.path}` } : {}),
    };
  }

  /** The forms that were deleted, the latest first, without any that are back. */
  async removed(cursor?: string): Promise<RemovedForms> {
    const folder = this.manifest.site.formsFolder;
    const { storage } = this;
    if (folder === undefined || !storage.removed || !storage.readAt) return { forms: [] };
    const [{ files, next }, now] = await Promise.all([
      storage.removed(`${folder}/`, cursor === undefined ? {} : { from: cursor }),
      this.files(),
    ]);
    const names = new Set([...now, ...this.inCode()].map((form) => form.name));
    const gone = files.flatMap((file) => {
      const name = formOfPath(this.manifest, file.path);
      if (name === null || names.has(name)) return [];
      names.add(name);
      return [{ ...file, name }];
    });
    const forms = await Promise.all(
      gone.map(async ({ name, path, commit, at, by }): Promise<RemovedForm[]> => {
        const read = readForm((await storage.readAt?.(path, commit)) ?? null);
        if (!read.ok) return [];
        const { file } = read;
        return [{ id: name, path, title: file.title.trim() || name, commit, at, by, file }];
      }),
    );
    return { forms: forms.flat(), ...(next ? { next } : {}) };
  }

  /** Brings a deleted form back to its own file, under the name its answers are stored by. */
  async restore({ name, commit }: { name: string; commit: string }): Promise<SaveFormResult> {
    const path = formPath(this.manifest, name);
    if (path === null || formOfPath(this.manifest, path) !== name)
      return { ok: false, reason: 'error', message: NO_FOLDER };
    const stored = (await this.storage.readAt?.(path, commit)) ?? null;
    const read = readForm(stored);
    if (!stored || !read.ok)
      return { ok: false, reason: 'error', message: 'That version can’t be found any more.' };
    if (this.inCode().some((form) => form.name === name) || (await this.storage.read(path)))
      return {
        ok: false,
        reason: 'conflict',
        message: 'Another form has its name now, so it wasn’t restored.',
      };
    return this.put(
      name,
      { op: 'put', path, bytes: stored.bytes, expectedVersion: null },
      `Restore the form “${read.file.title.trim() || name}”`,
    );
  }

  /** The entries that show a form: a tag or component in the body, or a field that chooses it. */
  async usedBy(name: string): Promise<FormUse[]> {
    const inBody = bodyTest(this.manifest, name);
    const all = await Promise.all(
      this.manifest.collections.map(async (collection) => {
        const fields = collection.fields ?? [];
        if (collection.source.loader === 'other') return [];
        if (!inBody && !fields.some(mayChooseForm)) return [];
        return (await this.content.entriesOf(collection.name)).flatMap((entry): FormUse[] =>
          (entry.body !== undefined && inBody?.test(entry.body)) ||
          chooses(fields, entry.data, name)
            ? [
                {
                  collection: collection.name,
                  id: entry.id,
                  title: titleOf(collection, entry.data, entry.id),
                },
              ]
            : [],
        );
      }),
    );
    return all.flat();
  }

  private inCode() {
    return this.manifest.forms.filter((form) => form.fromFile !== true);
  }

  private async files(): Promise<{ name: string; path: string }[]> {
    const folder = this.manifest.site.formsFolder;
    if (folder === undefined) return [];
    return (await this.storage.list({ prefix: `${folder}/` })).flatMap(({ path }) => {
      const name = formOfPath(this.manifest, path);
      return name === null ? [] : [{ name, path }];
    });
  }

  private async put(
    name: string,
    change: Extract<FileChange, { op: 'put' }>,
    summary: string,
  ): Promise<SaveFormResult> {
    const result = await this.storage.commit({ changes: [change], message: { summary } });
    if (result.ok)
      return { ok: true, name, path: change.path, version: await gitBlobSha(change.bytes) };
    return result.reason === 'conflict'
      ? {
          ok: false,
          reason: 'conflict',
          message:
            change.expectedVersion === null ? 'A form with that name already exists.' : CHANGED,
        }
      : { ok: false, reason: 'error', message: result.message };
  }
}

/** What differs between two versions of a form: its own settings, then each question, by its words. */
export function formDifferences(before: FormFile, after: FormFile): string[] {
  const found: string[] = [];
  if (before.title !== after.title) found.push('Form name');
  const was = new Map(before.questions.map((one) => [one.name, one]));
  const is = new Map(after.questions.map((one) => [one.name, one]));
  for (const one of [...after.questions, ...before.questions.filter((q) => !is.has(q.name))])
    if (!deepEqual(was.get(one.name), is.get(one.name))) found.push(`“${one.label}”`);
  const order = (from: FormFile, other: ReadonlyMap<string, unknown>) =>
    from.questions.map((one) => one.name).filter((name) => other.has(name));
  if (!deepEqual(order(before, is), order(after, was))) found.push('Order of questions');
  if (before.successMessage !== after.successMessage) found.push('Message after sending');
  if (before.submitLabel !== after.submitLabel) found.push('Button text');
  if (!deepEqual(before.confirmation, after.confirmation)) found.push('Confirmation email');
  return found;
}

function readForm(stored: StoredFile | null): { ok: true; file: FormFile } | { ok: false } {
  if (!stored) return { ok: false };
  const data = readDataFile(stored.bytes, 'yaml');
  if (data.status !== 'editable' || formShapeIssues(data.value).length > 0) return { ok: false };
  return { ok: true, file: readFormFile(data.value) };
}

/** Whether the site has anywhere an editor can put a form: a tag, a component or a field that chooses one. */
export function offersForms(manifest: Manifest): boolean {
  return [
    ...manifest.collections.map((collection) => collection.fields),
    ...(manifest.markdoc?.tags ?? []).map((tag) => tag.fields),
    ...(manifest.mdx?.components ?? []).map((component) => component.fields),
  ].some((fields) => (fields ?? []).some(mayChooseForm));
}

function mayChooseForm(field: FieldModel): boolean {
  return (
    field.choosesForm === true ||
    (field.children ?? []).some(mayChooseForm) ||
    (field.variants ?? []).some((variant) => variant.children.some(mayChooseForm))
  );
}

/** Whether a field that chooses a form holds this one, at any depth. */
function chooses(fields: readonly FieldModel[], value: DataValue, name: string): boolean {
  if (!isPlainObject(value)) return false;
  return fields.some((field) => holds(field, value[field.path.at(-1) ?? ''], name));
}

function holds(field: FieldModel, value: DataValue, name: string): boolean {
  if (field.choosesForm === true) return value === name;
  if (Array.isArray(value)) {
    const item = field.children?.[0];
    return item !== undefined && value.some((one) => holds(item, one, name));
  }
  return chooses(childrenFor(field, value), value, name);
}

/** Finds a tag or component that shows the form in a body's text; null when the site has none that could. */
function bodyTest(manifest: Manifest, name: string): RegExp | null {
  const places = [
    ...(manifest.markdoc?.tags ?? []).map((tag) => ({
      open: '\\{%\\s*',
      tag: tag.name,
      fields: tag.fields,
    })),
    ...(manifest.mdx?.components ?? []).map((one) => ({
      open: '<\\s*',
      tag: one.name,
      fields: one.fields ?? [],
    })),
  ].flatMap(({ open, tag, fields }) =>
    fields
      .filter((field) => field.choosesForm === true)
      .map(
        (field) =>
          `${open}${literal(tag)}\\b[^>]*?\\b${literal(String(field.path.at(-1)))}\\s*=\\s*\\{?\\s*["']${literal(name)}["']`,
      ),
  );
  return places.length === 0 ? null : new RegExp(places.join('|'));
}

const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
