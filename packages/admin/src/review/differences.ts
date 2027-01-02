import {
  childrenFor,
  deepEqual,
  encodeValue,
  humanize,
  isPlainObject,
  resolveMediaPath,
  variantFor,
  type CollectionManifest,
  type DataObject,
  type DataValue,
  type FieldModel,
} from '@vespercms/core';
import type { FormState } from '../editor/reconcile.ts';
import { keyOf } from '../editor/values.ts';
import { valueWords } from '../history/NowLine.tsx';
import type { Titles } from '../screens/entry-rows.tsx';
import { isImageField } from '../widgets/image-field.ts';
import { differencesIn, type Difference } from './words.ts';

/*
 * What a draft changes in an entry, field by field, in words (DECISIONS.md,
 * "A review shows what would change"). Every difference is said, where a
 * restore leaves some out (history/compare.ts): an address, a date to go live
 * or a place in the order is as much a part of what's being approved.
 */

export type ChangedField = {
  key: string;
  label: string;
  /** Where the words differ, or for a new entry all of them. Empty when it can't be said in words. */
  parts: Difference[];
  /** An image field's pictures, as files of the site. */
  pictures?: { before: string | null; after: string | null };
  /** What can't be shown as words. */
  note?: string;
};

export type Words = {
  titles: Titles;
  /** The site's time zone: a time to go live is said as the site keeps it. */
  zone: string;
  /** The entry's file, which its images are named from. */
  path: string;
};

/** An entry's two sides. `before` is null for one the site doesn't have yet. */
export type Sides = { before: FormState | null; after: FormState; sourceOnly: boolean };

/** The fields that differ, in the order the schema has them, the body last. */
export function changedFields(
  collection: CollectionManifest,
  { before, after, sourceOnly }: Sides,
  words: Words,
): ChangedField[] {
  const isNew = before === null;
  const was = before ?? { values: {}, body: '', raw: '' };
  const found = sourceOnly
    ? [textField(':raw', 'Frontmatter', was.raw, after.raw, isNew)]
    : fieldsOf(known(collection, was.values, after.values), was.values, after.values, words, isNew);
  return [...found, textField(':body', 'Body', was.body, after.body, isNew)].filter(
    (field) => field !== null,
  );
}

/** The collection's fields, and one for each value its schema doesn't list. */
function known(
  collection: CollectionManifest,
  before: DataObject,
  after: DataObject,
): readonly FieldModel[] {
  const fields = collection.fields ?? [];
  const keys = new Set(fields.map(keyOf));
  const others = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => !keys.has(key),
  );
  return [
    ...fields,
    ...others.map((key): FieldModel => ({
      path: [key],
      kind: 'unknown',
      required: false,
      label: humanize(key),
    })),
  ];
}

function fieldsOf(
  fields: readonly FieldModel[],
  before: DataObject,
  after: DataObject,
  words: Words,
  isNew: boolean,
  parents: readonly FieldModel[] = [],
): (ChangedField | null)[] {
  return fields.flatMap((field): (ChangedField | null)[] => {
    const name = keyOf(field);
    const [a, b] = [before[name], after[name]];
    if (deepEqual(a, b)) return [];
    // A group is said field by field, under its own name too: "Place: City".
    if (
      field.kind === 'object' &&
      !isImageField(field) &&
      [a, b].every((side) => side === undefined || side === null || isPlainObject(side))
    ) {
      const inside = fieldsOf(
        field.children ?? [],
        isPlainObject(a) ? a : {},
        isPlainObject(b) ? b : {},
        words,
        isNew,
        [...parents, field],
      ).filter((one) => one !== null);
      if (inside.length > 0) return inside;
    }
    const key = [...parents, field].map(keyOf).join('.');
    const label = [...parents, field].map((one) => one.label).join(': ');
    if (isImageField(field)) return [imageField(key, label, a, b, words, isNew)];
    const said = textField(key, label, textOf(field, a, words), textOf(field, b, words), isNew);
    // "No" for a switch nobody has touched is how it already was.
    if (said || isNew || (empty(a) && empty(b)) || field.kind === 'boolean') return [said];
    return [{ key, label, parts: [], note: 'This changed in a way that can’t be shown here.' }];
  });
}

const empty = (value: DataValue | undefined) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** A text's differences, or null where it reads the same. */
function textField(
  key: string,
  label: string,
  before: string,
  after: string,
  isNew: boolean,
): ChangedField | null {
  // Nothing of a new entry is on the site, so there's nothing to mark in it.
  if (isNew)
    return after.trim() === ''
      ? null
      : {
          key,
          label,
          parts: [{ before: null, after: [{ text: after.trimEnd(), changed: false }] }],
        };
  const parts = differencesIn(before, after);
  return parts.length > 0 ? { key, label, parts } : null;
}

function imageField(
  key: string,
  label: string,
  before: DataValue | undefined,
  after: DataValue | undefined,
  words: Words,
  isNew: boolean,
): ChangedField | null {
  const [was, is] = [before, after].map((value) => {
    const image = isPlainObject(value) ? value : { src: value };
    const src = typeof image.src === 'string' ? image.src : '';
    return {
      file: src === '' ? null : resolveMediaPath(src, words.path),
      alt: typeof image.alt === 'string' ? image.alt : '',
    };
  }) as [Side, Side];
  const alt = textField(key, label, was.alt, is.alt, isNew);
  if (was.file !== is.file)
    return {
      key,
      label,
      parts: alt?.parts ?? [],
      pictures: { before: was.file, after: is.file },
      ...(alt ? { note: 'Its description for people who can’t see it:' } : {}),
    };
  if (alt) return { ...alt, note: 'Its description for people who can’t see it:' };
  if (is.file === null) return null;
  return {
    key,
    label,
    parts: [],
    pictures: { before: null, after: is.file },
    note: 'The same picture, with a different focal point or crop.',
  };
}
type Side = { file: string | null; alt: string };

/**
 * A whole value in words, '' when it's empty. Nothing is cut short, since
 * it's what someone approves: each item of a list is a paragraph, so the
 * ones that are the same can be left out.
 */
function textOf(field: FieldModel, value: DataValue | undefined, words: Words): string {
  if (value === undefined || value === null || value === '') return '';
  if (value instanceof Date) return dateWords(value, words.zone);
  if (isImageField(field)) return valueWords(field, value, words.titles);
  if (Array.isArray(value)) {
    const item = field.children?.[0];
    const said = value.map((one) => (item ? textOf(item, one, words) : plainly(one)));
    const long = said.some((one) => one.length > 40 || one.includes('\n'));
    return said.filter((one) => one !== '').join(long ? '\n\n' : ', ');
  }
  if (isPlainObject(value) && !field.reference) {
    const children = childrenFor(field, value);
    const kind = field.kind === 'union' ? variantFor(field, value)?.label : undefined;
    const lines = children
      .filter((child) => keyOf(child) !== field.discriminator)
      .map((child) => {
        const said = textOf(child, value[keyOf(child)], words);
        // An item's own paragraphs stay with it.
        return said === '' ? '' : `${child.label}: ${said.replace(/\n{2,}/g, '\n')}`;
      });
    const text = [kind, ...lines].filter(Boolean).join('\n');
    return text === '' && Object.keys(value).length > 0 ? plainly(value) : text;
  }
  const said = valueWords(field, value, words.titles);
  return said === '' || said === '…' ? plainly(value) : said;
}

/** A value no field describes, as it's stored. */
function plainly(value: DataValue): string {
  return typeof value === 'string' ? value : JSON.stringify(encodeValue(value));
}

function dateWords(date: Date, zone: string): string {
  if (Number.isNaN(date.getTime())) return '';
  // Midnight UTC is how a date with no time is kept.
  const day = date.getUTCHours() === 0 && date.getUTCMinutes() === 0;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    ...(day ? { timeZone: 'UTC' } : { hour: 'numeric', minute: '2-digit', timeZone: zone }),
  }).format(date);
}
