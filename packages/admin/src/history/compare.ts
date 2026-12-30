import {
  deepEqual,
  hasDraftField,
  humanize,
  isPlainObject,
  type CollectionManifest,
  type DataObject,
  type DataValue,
  type FieldModel,
} from '@vespercms/core';
import type { FormState } from '../editor/reconcile.ts';
import { keyOf, pathKey } from '../editor/values.ts';
import { scheduleKeys } from '../schedule/times.ts';
import { isImageField } from '../widgets/image-field.ts';

/*
 * What sets an earlier version apart from the entry as it is now.
 *
 * Some values say where an entry is and whether it's on the site, not what
 * it says: its address, its place in the list, whether it's published and
 * when. A restore leaves those as they are now, so an old version can't take
 * a page down or move it, and they aren't counted as differences.
 */
export function placeKeys(collection: CollectionManifest): ReadonlySet<string> {
  const { orderBy } = collection.presentation;
  return new Set([
    'slug',
    ...(hasDraftField(collection) ? ['draft'] : []),
    ...(orderBy ? [orderBy] : []),
    ...scheduleKeys(collection),
  ]);
}

/** What the form holds once a version is restored over it. */
export function restored(collection: CollectionManifest, then: FormState, now: FormState) {
  const values: DataObject = { ...then.values };
  for (const key of placeKeys(collection)) {
    if (now.values[key] === undefined) Reflect.deleteProperty(values, key);
    else values[key] = now.values[key];
  }
  return { ...then, values };
}

export type Difference = { key: string; label: string };

/** A top-level value's label, by its key. */
export function labelOf(collection: CollectionManifest, key: string): string {
  return collection.fields?.find((field) => keyOf(field) === key)?.label ?? humanize(key);
}

/** The parts of the entry that differ, in the order the schema has them, the body last. */
export function differences(
  collection: CollectionManifest,
  then: FormState,
  now: FormState,
  sourceOnly: boolean,
): Difference[] {
  const place = placeKeys(collection);
  const known = (collection.fields ?? []).map(keyOf);
  const keys = new Set([...known, ...Object.keys(then.values), ...Object.keys(now.values)]);
  const fields = [...keys].filter(
    (key) => !place.has(key) && !deepEqual(then.values[key], now.values[key]),
  );
  return [
    // Edited as text, it's restored as text too, comments and all.
    ...(sourceOnly
      ? then.raw === now.raw
        ? []
        : [{ key: ':raw', label: 'Frontmatter' }]
      : fields.map((key) => ({ key, label: labelOf(collection, key) }))),
    ...(then.body === now.body ? [] : [{ key: ':body', label: 'Body' }]),
  ];
}

/**
 * What each differing field says now, by the path of the field it's shown
 * under. A group is compared field by field; a list, an image or anything
 * else is said whole, under itself.
 */
export function nowValues(
  fields: readonly FieldModel[],
  then: DataObject,
  now: DataObject,
  skip: ReadonlySet<string>,
  parent: readonly string[] = [],
): Map<string, DataValue> {
  const found = new Map<string, DataValue>();
  for (const field of fields) {
    const key = keyOf(field);
    if ((parent.length === 0 && skip.has(key)) || deepEqual(then[key], now[key])) continue;
    const path = [...parent, key];
    const [a, b] = [then[key], now[key]];
    if (field.kind === 'object' && !isImageField(field) && isPlainObject(a) && isPlainObject(b)) {
      const inside = nowValues(field.children ?? [], a, b, skip, path);
      if (inside.size > 0) {
        for (const [at, value] of inside) found.set(at, value);
        continue;
      }
    }
    found.set(pathKey(path), b);
  }
  return found;
}
