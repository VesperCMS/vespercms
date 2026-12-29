import { readDataFile, writeDataFile } from '../files/data-file.ts';
import { isPlainObject, type DataValue } from '../files/equal.ts';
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
import type { FileChange, StorageAdapter, StoredFile } from '../storage/types.ts';
import type { FieldIssue } from './protocol.ts';
import { newFileBytes, titleOf, type ContentService } from './service.ts';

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
