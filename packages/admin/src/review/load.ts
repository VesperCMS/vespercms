import {
  MEDIA_TYPES,
  ContentService,
  ORDER_FILE,
  REDIRECTS_FILE,
  collectionOf,
  deepEqual,
  extensionOf,
  fieldChildren,
  formDifferences,
  isPlainObject,
  linksOf,
  readDataFile,
  titleOf,
  type CollectionManifest,
  type DataObject,
  type Draft,
  type DraftFile,
  type EntryDocument,
  type FieldModel,
  type Manifest,
  type StoredFile,
} from '@vespercms/core';
import { formOfPath, readFormFile, type FormFile } from '@vespercms/core/forms';
import type { StudioApi } from '../app/api.ts';
import { kindOf } from '../app/file-names.ts';
import { pageUrl } from '../app/page-url.ts';
import type { KnownRoute } from '../app/router.ts';
import type { CloudStorage } from '../cloud/storage.ts';
import { formStateOf, type FormState } from '../editor/reconcile.ts';
import { siteZone } from '../schedule/times.ts';
import { changedFields, type ChangedField, type Words } from './differences.ts';
import { differencesIn } from './words.ts';

/*
 * What drafts would do to the site, read from the drafts themselves: each
 * file names the version it began from, so both sides come from storage and
 * nothing is asked of the cloud but their bytes.
 */

/** An entry or a form that drafts change. */
export type ChangedItem = {
  key: string;
  title: string;
  /** "Event". */
  kind: string;
  state: 'changed' | 'new' | 'deleted';
  fields: ChangedField[];
  /** Where it's edited, or null once it's deleted. */
  route: KnownRoute | null;
  /** Its page, for the preview beside it. */
  page: { collection: string; id: string; url: string | null; values: DataObject } | null;
  /** Where it's on the site now, when it has a page there. */
  published: string | null;
};

/** What drafts change: the entries and forms, then whatever else goes with them, in words. */
export type Changed = { items: ChangedItem[]; others: string[] };

type Source = { api: StudioApi; manifest: Manifest; storage: CloudStorage };
type Entry = { file: StoredFile; doc: EntryDocument };

export async function readChanges(
  { api, manifest, storage }: Source,
  drafts: readonly Draft[],
): Promise<Changed> {
  const files = drafts.flatMap((draft) => draft.files);
  // It only reads the bytes it's given, so the storage behind it is never asked.
  const content = new ContentService(storage, manifest);
  const read = async (path: string, version: string | null) => {
    if (version === null) return null;
    const file = await storage.fileOf(path, version);
    if (!file) throw new Error('Part of this change couldn’t be read. Try again.');
    return file;
  };
  const sides = await Promise.all(
    files
      .filter((file) => isText(manifest, file.path))
      .map(async (file) => {
        const [before, after] = await Promise.all([
          read(file.path, file.base),
          file.op === 'put' ? read(file.path, file.version) : null,
        ]);
        return { path: file.path, before, after };
      }),
  );

  const forms = sides.flatMap(({ path, before, after }) => {
    const name = formOfPath(manifest, path);
    return name === null ? [] : [formItem(name, before, after)];
  });

  const byCollection = new Map<CollectionManifest, { before: Entry[]; after: Entry[] }>();
  for (const { path, before, after } of sides) {
    const owner = collectionOf(manifest, path)?.collection;
    if (!owner || formOfPath(manifest, path) !== null) continue;
    const held = byCollection.get(owner) ?? { before: [], after: [] };
    byCollection.set(owner, held);
    for (const [side, file] of [
      ['before', before],
      ['after', after],
    ] as const) {
      if (!file) continue;
      for (const doc of await content.documentsIn(owner.name, file)) held[side].push({ file, doc });
    }
  }
  const pairs = [...byCollection].flatMap(([collection, { before, after }]) =>
    pairsOf(before, after).map((pair) => ({ collection, ...pair })),
  );

  // Linked entries are said by their titles, read once for each collection that's linked to.
  const linked = new Set(pairs.flatMap(({ collection }) => linkedBy(collection.fields ?? [])));
  const titles = new Map(
    await Promise.all(
      [...linked].map(async (name) => {
        const entries = await api.listEntries(name).catch(() => []);
        return [name, new Map(entries.map((entry) => [entry.id, entry.title]))] as const;
      }),
    ),
  );
  const { zone } = siteZone(manifest);
  const entries = pairs.map(({ collection, before, after }) =>
    entryItem(manifest, collection, before, after, {
      titles,
      zone,
      path: (after ?? before)?.doc.path ?? '',
    }),
  );
  return {
    items: [...entries, ...forms].filter((item) => item !== null),
    others: othersIn(manifest, files),
  };
}

function isText(manifest: Manifest, path: string): boolean {
  // A page tree's order is in its collection's folder, and isn't one of its entries.
  if (path.endsWith(`/${ORDER_FILE}`)) return false;
  return formOfPath(manifest, path) !== null || collectionOf(manifest, path) !== null;
}

/** Each entry as it was with itself as it will be. One that moved is the same entry somewhere else. */
function pairsOf(
  before: readonly Entry[],
  after: readonly Entry[],
): { before: Entry | null; after: Entry | null }[] {
  const left = new Set(before);
  const take = (find: (entry: Entry) => boolean): Entry | null => {
    const found = [...left].find(find) ?? null;
    if (found) left.delete(found);
    return found;
  };
  const name = (path: string) => path.slice(path.lastIndexOf('/') + 1);
  const pairs: { before: Entry | null; after: Entry }[] = after.map((entry) => ({
    // A file with many entries tells them by ID; any other has one, whose ID its slug can change.
    before: take(
      ({ doc }) =>
        doc.path === entry.doc.path &&
        (doc.id === entry.doc.id || after.filter((a) => a.doc.path === doc.path).length === 1),
    ),
    after: entry,
  }));
  const same = (one: Entry, other: Entry) => {
    const [a, b] = [formStateOf(one.doc), formStateOf(other.doc)];
    return a.body === b.body ? a.body !== '' || deepEqual(a.values, b.values) : sameTitle(a, b);
  };
  const named = (one: Entry, other: Entry) =>
    name(one.doc.path) === name(other.doc.path) && !/^index\./.test(name(one.doc.path));
  // By all there is to know it by first, so two pages that moved together aren't taken for each other.
  for (const is of [(a: Entry, b: Entry) => named(a, b) && same(a, b), same, named])
    for (const pair of pairs)
      if (pair.before === null) {
        const { after: entry } = pair;
        pair.before = take((one) => one.doc.path !== entry.doc.path && is(one, entry));
      }
  return [...pairs, ...[...left].map((entry) => ({ before: entry, after: null }))];
}

/** Whether two entries go by one title, where they have one. */
function sameTitle(a: FormState, b: FormState): boolean {
  return ['title', 'name'].some(
    (key) => typeof a.values[key] === 'string' && a.values[key] === b.values[key],
  );
}

function entryItem(
  manifest: Manifest,
  collection: CollectionManifest,
  before: Entry | null,
  after: Entry | null,
  words: Words,
): ChangedItem | null {
  const entry = after ?? before;
  if (!entry) return null;
  const now = formStateOf(entry.doc);
  const was = before ? formStateOf(before.doc) : null;
  const kind = kindOf(collection);
  const item = {
    key: `${collection.name}:${entry.doc.path}:${entry.doc.id}`,
    title: titleOf(collection, now.values, entry.doc.id),
    kind,
    published: before ? pageUrl(collection, before.doc.id, was?.values ?? {}, manifest) : null,
  };
  if (!after) return { ...item, state: 'deleted', fields: [], route: null, page: null };
  const url = pageUrl(collection, after.doc.id, now.values, manifest);
  const address = before && addressOf(manifest, collection, before, after, url);
  const fields = changedFields(
    collection,
    { before: was, after: now, sourceOnly: after.doc.status === 'source-only' },
    words,
  ).filter((field) => !(address && field.key === 'slug'));
  // In a file of many entries, most are as they were.
  if (before && fields.length === 0 && !address && before.doc.version === after.doc.version)
    return null;
  return {
    ...item,
    state: before ? 'changed' : 'new',
    fields: [...(address ? [address] : []), ...fields],
    route: { screen: 'edit', collection: collection.name, id: after.doc.id },
    page: { collection: collection.name, id: after.doc.id, url, values: now.values },
  };
}

/** A page that moves, or whose slug changes: where people find it now, and where they will. */
function addressOf(
  manifest: Manifest,
  collection: CollectionManifest,
  before: Entry,
  after: Entry,
  url: string | null,
): ChangedField | null {
  const was = pageUrl(collection, before.doc.id, formStateOf(before.doc).values, manifest);
  const [from, to] = was !== null && url !== null ? [was, url] : [before.doc.id, after.doc.id];
  if (from === to || !collection.presentation.url) return null;
  return {
    key: ':address',
    label: 'Address',
    parts: [{ before: [{ text: from, changed: true }], after: [{ text: to, changed: true }] }],
  };
}

function formItem(
  name: string,
  before: StoredFile | null,
  after: StoredFile | null,
): ChangedItem | null {
  const fileOf = (stored: StoredFile | null): FormFile | null => {
    if (!stored) return null;
    const data = readDataFile(stored.bytes, 'yaml');
    return isPlainObject(data.value) ? readFormFile(data.value) : null;
  };
  const [was, is] = [fileOf(before), fileOf(after)];
  const form = is ?? was;
  if (!form) return null;
  const item = {
    key: `form:${name}`,
    title: form.title,
    kind: 'Form',
    page: null,
    published: null,
  };
  if (!after) return { ...item, state: 'deleted', fields: [], route: null };
  const plain = (label: string, key: string, text: string): ChangedField => ({
    key,
    label,
    parts: [{ before: null, after: [{ text, changed: false }] }],
  });
  const fields: ChangedField[] =
    was && is
      ? formDifferences(was, is).map((label) => ({
          key: label,
          label,
          parts: questionParts(was, is, label),
        }))
      : is
        ? [plain('Questions', 'questions', is.questions.map(questionText).join('\n'))]
        : [];
  return {
    ...item,
    state: before ? 'changed' : 'new',
    fields: fields.map((field) =>
      field.parts.length > 0
        ? field
        : {
            ...field,
            note: 'This changed in a way that can’t be shown here. Open the form to see it.',
          },
    ),
    route: { screen: 'form', name },
  };
}

const questionText = (one: FormFile['questions'][number]): string =>
  [
    `${one.label}${one.required ? '' : ' (optional)'}`,
    one.help ?? '',
    (one.choices ?? []).join(', '),
  ]
    .filter(Boolean)
    .join('\n');

/** What of a form reads differently, by the words `formDifferences` has for it. */
function questionParts(was: FormFile, is: FormFile, label: string) {
  const question = (file: FormFile) => {
    const one = file.questions.find((q) => `“${q.label}”` === label);
    // Renamed, it goes by its new words, and the old ones are under the same name in the file.
    const name = is.questions.find((q) => `“${q.label}”` === label)?.name;
    const same = file.questions.find((q) => q.name === name) ?? one;
    return same ? questionText(same) : '';
  };
  const text: Record<string, (file: FormFile) => string> = {
    'Form name': (file) => file.title,
    'Order of questions': (file) => file.questions.map((one) => one.label).join('\n'),
    'Message after sending': (file) => file.successMessage ?? '',
    'Button text': (file) => file.submitLabel ?? '',
    'Confirmation email': (file) =>
      file.confirmation
        ? (file.questions.find((one) => one.name === file.confirmation?.emailField)?.label ?? '')
        : '',
  };
  const of = text[label] ?? question;
  return differencesIn(of(was), of(is));
}

/** The files that aren't an entry or a form: they go along with one, and are said, not shown. */
function othersIn(manifest: Manifest, files: readonly DraftFile[]): string[] {
  const said = files.flatMap(({ path, op, base }) => {
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (name === ORDER_FILE) {
      const folder = path.slice(0, -ORDER_FILE.length);
      const collection = manifest.collections.find(
        ({ source }) => source.loader === 'glob' && folder.startsWith(`${source.base}/`),
      );
      return [`The order of ${collection ? collection.label : 'the pages'}`];
    }
    if (isText(manifest, path)) return [];
    if (path === REDIRECTS_FILE || path === 'vercel.json') return ['The site’s redirects'];
    const what = op === 'delete' ? 'deleted' : base === null ? 'added' : 'replaced';
    return [`${MEDIA_TYPES[extensionOf(path)] ? name : path}, ${what}`];
  });
  return [...new Set(said)];
}

/** The collections these fields' references and links point at, however deep. */
function linkedBy(fields: readonly FieldModel[]): string[] {
  return fields.flatMap((field) => [
    ...(field.reference ? [field.reference.collection] : []),
    ...linksOf(field).map((link) => link.collection),
    ...linkedBy(fieldChildren(field)),
  ]);
}

/** "Summary and body changed", "New" or "Deleted": what happens to an entry, in a few words. */
export function changeWords(item: ChangedItem): string {
  if (item.state === 'new') return 'New';
  if (item.state === 'deleted') return 'To be deleted';
  const names = item.fields.map((field) => field.label);
  if (names.length === 0) return 'Changed';
  const said =
    names.length > 3
      ? `${names.slice(0, 2).join(', ')} and ${String(names.length - 2)} more`
      : names.length === 1
        ? (names[0] ?? '')
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
  return `${said.charAt(0)}${said.slice(1).toLowerCase()} changed`;
}
