/**
 * The normalized field model (spec §6.3.1). `core` turns each Zod field into
 * one of these plain, serializable objects. Widgets, the manifest and
 * validation messages consume this model, never raw Zod internals.
 *
 * Validation always runs against the real Zod schema; this model only drives
 * the UI. Keys after `reference` extend the spec's shape. They are all
 * optional, and each one is recorded in DECISIONS.md.
 */
export type FieldKind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'enum'
  | 'array'
  | 'object'
  | 'image'
  | 'reference'
  | 'union'
  | 'unknown';

export type FieldOption = { value: string; label: string };

/**
 * One kind of a discriminated union (`kind: 'union'`): the object whose
 * discriminator holds `value`. Its `children` leave the discriminator out,
 * since the kind itself is that value (DECISIONS.md, "Blocks are a
 * discriminated union of objects").
 */
/** A value a condition compares a field with. */
export type ConditionValue = string | number | boolean | null;

export type FieldCondition = {
  field: string;
  equals: ConditionValue | ConditionValue[];
  /**
   * The sibling's schema default, which the site reads when the file leaves
   * the sibling out: `noPage: z.boolean().default(false)` missing is `false`.
   */
  absent?: ConditionValue;
  /** Any answer will do, whatever it is: `equals` is then empty. Forms use it (spec §6.13). */
  answered?: true;
};

/**
 * Whether a sibling's value meets a condition. A missing value counts as the
 * sibling's default, as Astro reads it, else as null. A list meets one when
 * it holds the value. A Date or an object never meets one.
 */
export function conditionMet(condition: FieldCondition, sibling: unknown): boolean {
  if (condition.answered)
    return !(
      sibling === undefined ||
      sibling === null ||
      sibling === '' ||
      sibling === false ||
      (Array.isArray(sibling) && sibling.length === 0)
    );
  const wanted = Array.isArray(condition.equals) ? condition.equals : [condition.equals];
  if (Array.isArray(sibling)) return sibling.some((one) => wanted.some((w) => w === one));
  const value = sibling === undefined ? (condition.absent ?? null) : sibling;
  return wanted.some((w) => w === value);
}

export type FieldVariant = {
  value: string;
  /** `meta.label` on the kind's object, or its value in sentence case. */
  label: string;
  description?: string;
  /** The field that names an item of this kind in a list ("heading"). */
  summary?: string;
  children: FieldModel[];
};

/**
 * One of the ways a field can be answered, when its schema is a union told
 * apart by what kind of value it holds: `z.union([z.boolean(), z.string()])`
 * is Yes, No and Text (DECISIONS.md, "A field with several kinds of answer
 * is a choice").
 */
export type FieldChoice = {
  /** `yes`, `no`, a kind (`string`, `date`…), or `object-0` for an object, by its place in the union. */
  value: string;
  label: string;
  /** What the answer is edited with. Yes and No have none: choosing is answering. */
  field?: FieldModel;
  /** Objects, where the union has several: the keys only this one requires. */
  keys?: string[];
};

export type FieldConstraints = {
  min?: number;
  max?: number;
  /** Source of a regular expression the value must match. */
  pattern?: string;
  /** Flags for `pattern`, such as `i`. */
  patternFlags?: string;
  options?: FieldOption[];
  /** Numbers: the value must be a multiple of this. */
  step?: number;
  /** Numbers: whole numbers only. */
  integer?: boolean;
  /** Numbers: whether `min` / `max` themselves are allowed (default true). */
  minInclusive?: boolean;
  maxInclusive?: boolean;
  /** Forms: what to say when an answer fails its checks, in place of Vesper's own words. */
  message?: string;
  /** Forms: a date must be today or later, or today or earlier. */
  dates?: 'future' | 'past';
};

export type FieldModel = {
  /** Key path from the entry root, e.g. `['location', 'lat']`. Array items use `'[]'`. */
  path: string[];
  kind: FieldKind;
  required: boolean;
  default?: unknown;
  /** `meta.label`, or the humanized key. */
  label: string;
  description?: string;
  /** The widget to render, after resolution (spec §6.3). */
  widget?: string;
  widgetOptions?: Record<string, unknown>;
  constraints?: FieldConstraints;
  /** Object fields' properties, or an array's item model. */
  children?: FieldModel[];
  reference?: { collection: string };

  /** `null` is an allowed value (`.nullable()`). */
  nullable?: boolean;
  /** A Zod string format, such as `email` or `url`. */
  format?: string;
  /** Dates: input is coerced (`z.coerce.date()`), so strings in the file are fine. */
  coerce?: boolean;
  /** The default is computed when the entry is created (a Date), so no value is stored here. */
  defaultDynamic?: boolean;
  /** What base-type inference picks (spec §6.3 step 3): the fallback when `widget` can't be used. */
  inferredWidget?: string;
  /** For `kind: 'unknown'`: why the field is shown as raw YAML (a Zod type name, or `transform`). */
  unknownReason?: string;
  /** For `kind: 'unknown'`: the kinds of answer a union takes, when a control can offer them. */
  choices?: FieldChoice[];
  /** Objects: what happens to keys the schema doesn't list. */
  extraKeys?: 'strip' | 'passthrough' | 'strict';
  hidden?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  autocomplete?: string;
  /**
   * The editor tab the field is on: Content (`main`), Details (`details`), or
   * a tab the collection declares in vesper.config.ts, such as `seo`
   * (DECISIONS.md, "The entry editor has tabs").
   */
  placement?: string;
  /** Forms: the value may be repeated in a confirmation email (D20). */
  safeToEcho?: boolean;
  /** `hide`: the boolean from `fields.hideFromSearch()`, which keeps the entry out of site search (spec §6.19). */
  search?: 'hide';
  /**
   * Lists of objects: the item field that names each item's row in the
   * editor ("question"), or several, joined with " · " (`['date', 'start']`).
   * On the list or on its item object.
   */
  summary?: string | string[];
  /**
   * Shown only while a sibling in the same object holds this value, or one
   * of these: `{ field: 'location', equals: 'Other' }`. Hidden, the field
   * keeps its value (DECISIONS.md, "Fields can show only when a sibling has
   * a value").
   */
  showWhen?: FieldCondition;
  /** A choice among the site's forms (`fields.form()`): its value is a form's name. */
  choosesForm?: true;
  /** Unions: the key whose value says which kind an object is (`type`). */
  discriminator?: string;
  /** Unions: each kind, in schema order. A union has no `children`; see `childrenFor`. */
  variants?: FieldVariant[];
};

export type DiagnosticLevel = 'error' | 'warning' | 'info';

/** Something the developer should know about a schema or config. Shown in dev, never to editors. */
export type Diagnostic = {
  level: DiagnosticLevel;
  code: string;
  message: string;
  collection?: string;
  path?: string[];
};
