import {
  decodeData,
  mergeValues,
  type DataObject,
  type DataValue,
  type EntryDocument,
  type FieldModel,
} from '@vespercms/core';

/*
 * An entry edited here and changed by someone else since it was opened
 * (DECISIONS.md, "Two people's edits to one entry are merged by field").
 */

/** What an editor's form holds: the values, the body, and a source-only entry's YAML. */
export type FormState = { values: DataObject; body: string; raw: string };

/** What a set of unsaved edits began from. Without it, nobody can tell whose change is whose. */
export type StartedFrom = { version: string; saved: FormState };

/** Something both people changed, for the editor to choose between. */
export type Clash =
  | { kind: 'field'; path: string[]; theirs: DataValue }
  | { kind: 'body'; theirs: string }
  | { kind: 'raw'; theirs: string };

export type Reconciled = {
  /** The form with both people's edits, and the editor's own where they clash. */
  form: FormState;
  /** The entry as it's saved now: what the form's edits are measured from next. */
  saved: FormState;
  /** The parts of the form that now hold something the editor's didn't: field keys, `body`. */
  taken: { fields: string[]; body: boolean; raw: boolean };
  clashes: Clash[];
};

/** An entry as the form holds it: the body without the line breaks before it, and with `\n`. */
export function formStateOf(doc: EntryDocument): FormState {
  return {
    values: decodeData(doc.data),
    body: (doc.body ?? '').replace(/^(?:\r?\n)+/, '').replace(/\r\n/g, '\n'),
    raw: (doc.rawFrontmatter ?? '').replace(/^\r?\n/, ''),
  };
}

/** Puts the edits in `mine`, which began from `base`, together with the entry as it's saved now. */
export function reconcile(
  fields: readonly FieldModel[],
  base: FormState,
  mine: FormState,
  doc: EntryDocument,
): Reconciled {
  const saved = formStateOf(doc);
  const clashes: Clash[] = [];
  // A source-only entry is edited as YAML text; its values are only for show.
  const sourceOnly = doc.status === 'source-only';
  const merged = sourceOnly
    ? { values: saved.values, taken: [], clashes: [] }
    : mergeValues(fields, base.values, mine.values, saved.values);
  for (const { path, theirs } of merged.clashes) clashes.push({ kind: 'field', path, theirs });
  const text = (kind: 'body' | 'raw'): string => {
    if (mine[kind] === base[kind] || mine[kind] === saved[kind]) return saved[kind];
    if (saved[kind] !== base[kind]) clashes.push({ kind, theirs: saved[kind] });
    return mine[kind];
  };
  const raw = sourceOnly ? text('raw') : saved.raw;
  const body = text('body');
  return {
    form: { values: merged.values, body, raw },
    saved,
    taken: { fields: merged.taken, body: body !== mine.body, raw: raw !== mine.raw },
    clashes,
  };
}
