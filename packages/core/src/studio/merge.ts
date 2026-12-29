import { deepEqual, isPlainObject, type DataObject, type DataValue } from '../files/equal.ts';
import type { FieldModel } from '../field-model.ts';

/*
 * Two people's edits to one entry, put together field by field (DECISIONS.md,
 * "Two people's edits to one entry are merged by field"). It works on raw
 * input values, as every save does; the file itself is still spliced by the
 * save that follows.
 */

/** A field both people changed, differently. `undefined` is a field left empty. */
export type ValueClash = { path: string[]; mine: DataValue; theirs: DataValue };

export type MergedValues = {
  /** Both people's edits, with `mine` where they clash. */
  values: DataObject;
  /** The top-level fields that now hold something `mine` didn't. */
  taken: string[];
  clashes: ValueClash[];
};

/**
 * Merges `mine` and `theirs`, two edits that both began from `base`. A field
 * one of them changed takes that change. One both changed to the same thing
 * is settled; changed differently, it's a clash for the editor to decide.
 *
 * Groups are merged field by field. Everything else is one value: an image's
 * alt text describes its file, and a list's rows have no identity to match.
 */
export function mergeValues(
  fields: readonly FieldModel[],
  base: DataObject,
  mine: DataObject,
  theirs: DataObject,
): MergedValues {
  const clashes: ValueClash[] = [];
  const values = mergeObject(fields, base, mine, theirs, [], clashes);
  const taken = Object.keys({ ...mine, ...values }).filter(
    (key) => !deepEqual(own(mine, key), own(values, key)),
  );
  return { values, taken, clashes };
}

function mergeObject(
  fields: readonly FieldModel[],
  base: DataObject,
  mine: DataObject,
  theirs: DataObject,
  path: string[],
  clashes: ValueClash[],
): DataObject {
  const merged: [string, DataValue][] = [];
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const field = fields.find((candidate) => candidate.path.at(-1) === key);
    const [was, my, their] = [own(base, key), own(mine, key), own(theirs, key)];
    const at = [...path, key];
    let value: DataValue;
    if (deepEqual(my, their) || deepEqual(was, my)) value = their;
    else if (deepEqual(was, their)) value = my;
    else if (field && mergesInside(field) && isPlainObject(my) && isPlainObject(their)) {
      const from = isPlainObject(was) ? was : {};
      value = mergeObject(field.children ?? [], from, my, their, at, clashes);
    } else {
      clashes.push({ path: at, mine: my, theirs: their });
      value = my;
    }
    if (value !== undefined) merged.push([key, value]);
  }
  return Object.fromEntries(merged);
}

/**
 * Only a plain group's fields stand on their own. One with a widget of its own
 * is one value to the editor (a place's latitude and longitude), and fields
 * shown only for a sibling's value mean something only together with it.
 */
function mergesInside(field: FieldModel): boolean {
  return (
    field.kind === 'object' &&
    field.widget === 'group' &&
    !(field.children ?? []).some((child) => child.showWhen)
  );
}

function own(object: DataObject, key: string): DataValue {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}
