import type { DataObject, DataValue } from '../files/equal.ts';
import { conditionMet, type FieldModel } from '../field-model.ts';
import type { FormManifest } from '../manifest/types.ts';
import { fieldModelIssues } from '../studio/field-checks.ts';
import {
  TEXTAREA_CAP,
  TEXT_CAP,
  answerRequired,
  fieldName,
  formControl,
  formLeaves,
  type FormControl,
} from './fields.ts';
import {
  MAX_UPLOAD_TOTAL,
  MEGABYTE,
  uploadIssue,
  uploadLimits,
  type PostedFile,
} from './uploads.ts';
import { HONEYPOT_FIELD, MANIFEST_FIELD, PAGE_FIELD, type FormIssue } from './types.ts';

/*
 * `readSubmission` (spec §7.6, step 2): what a post means, from the form's
 * field models alone, without Zod. The cloud runs it on every submission,
 * the script runs it before posting, and the dev API runs it in `astro dev`,
 * so all three refuse the same things in the same words.
 *
 * It turns the posted strings into values (numbers, yes or no, dates, lists
 * of choices), checks formats, lengths and choices, and drops anything the
 * form doesn't have. A refinement only the real schema knows never runs here;
 * the build warns about those.
 */

/** A post's fields: the browser's form data, or the same as a plain object. */
export type SubmissionInput =
  URLSearchParams | Readonly<Record<string, string | readonly string[] | undefined>>;

export type ReadSubmission = {
  values: DataObject;
  /** One per field at most, in the form's order. */
  issues: FormIssue[];
  /** The questions not asked, given these answers: whatever was posted for one is dropped. */
  hidden: string[];
  /** Something was typed into the honeypot. */
  honeypot: boolean;
  /** `_vesper_page`, as posted. */
  page: string | null;
  /** `_vesper_manifest`, as posted. */
  manifest: string | null;
};

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const DATETIME = /^(\d{4}-\d{2}-\d{2})T(([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?)$/;
// Control characters other than tab and line breaks never belong in an answer.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** What `readSubmission` reads with. */
type Reading = {
  all: (name: string) => string[];
  files: Readonly<Record<string, readonly PostedFile[]>>;
  issues: FormIssue[];
  hidden: string[];
  /** The earliest and latest day it can be for the person answering. */
  today: { first: string; last: string };
};

const dayAt = (time: number): string => new Date(time).toISOString().slice(0, 10);
const HOUR = 3_600_000;

/**
 * `today` is the person's own day, which only their browser knows. Without
 * it, any day it could be somewhere on Earth counts as today: a date the
 * browser took is never refused for the clock of the machine that checks it.
 */
export function readSubmission(
  form: FormManifest,
  input: SubmissionInput,
  options: {
    today?: string;
    /** The files chosen or received, by question. */
    files?: Readonly<Record<string, readonly PostedFile[]>>;
  } = {},
): ReadSubmission {
  const all = (name: string): string[] => {
    if (input instanceof URLSearchParams) return input.getAll(name);
    const value = (input as Record<string, string | readonly string[] | undefined>)[name];
    if (value === undefined) return [];
    return typeof value === 'string' ? [value] : [...value];
  };
  const first = (name: string): string | undefined => all(name)[0];

  const now = Date.now();
  const reading: Reading = {
    all,
    files: options.files ?? {},
    issues: [],
    hidden: [],
    today: options.today
      ? { first: options.today, last: options.today }
      : { first: dayAt(now - 12 * HOUR), last: dayAt(now + 14 * HOUR) },
  };
  const values = readFields(form.fields ?? [], reading);
  tooMuch(form, reading);
  return {
    values,
    issues: inFormOrder(form, reading.issues),
    hidden: reading.hidden,
    honeypot: (first(HONEYPOT_FIELD) ?? '').trim() !== '',
    page: first(PAGE_FIELD) ?? null,
    manifest: first(MANIFEST_FIELD) ?? null,
  };
}

type Answer = { value: DataValue | undefined; issues: FormIssue[]; hidden: string[] };

/** The fields of the form, or of one group: a condition names a field beside its own. */
function readFields(fields: readonly FieldModel[], reading: Reading): DataObject {
  const keyOf = (field: FieldModel) => field.path.at(-1) ?? '';
  const answers = new Map(fields.map((field) => [keyOf(field), readField(field, reading)]));
  const shown = new Map<FieldModel, boolean>();
  const shows = (field: FieldModel): boolean => {
    const known = shown.get(field);
    if (known !== undefined) return known;
    const condition = field.showWhen;
    if (!condition) return true;
    // Two fields that wait for each other never show.
    shown.set(field, false);
    const sibling = fields.find((one) => keyOf(one) === condition.field);
    const answer = answers.get(condition.field);
    // An answer that isn't right yet shows nothing: more questions would follow a mistake.
    const met =
      sibling !== undefined &&
      shows(sibling) &&
      answer?.issues.length === 0 &&
      conditionMet(condition, answer.value);
    shown.set(field, met);
    return met;
  };

  const values: DataObject = {};
  for (const field of fields) {
    const answer = answers.get(keyOf(field));
    if (!answer) continue;
    if (!shows(field)) {
      reading.hidden.push(fieldName(field));
      continue;
    }
    reading.issues.push(...answer.issues);
    reading.hidden.push(...answer.hidden);
    if (answer.value !== undefined) values[keyOf(field)] = answer.value;
  }
  return values;
}

/** One field's answer and what's wrong with it, whether or not the field shows. */
function readField(field: FieldModel, reading: Reading): Answer {
  const control = formControl(field);
  const inside: Reading = { ...reading, issues: [], hidden: [] };
  if (control === 'group') {
    const group = readFields(field.children ?? [], inside);
    // An optional group left empty is left out, so its own required fields don't count.
    const kept = field.required || Object.keys(group).length > 0;
    return {
      value: kept ? group : undefined,
      issues: kept ? inside.issues : [],
      hidden: inside.hidden,
    };
  }
  if (control === 'upload' && !field.hidden) return readUpload(field, reading);
  const value =
    control === null || field.hidden
      ? undefined
      : readValue(field, control, reading.all(fieldName(field)), inside.issues);
  // Choices nobody had to make: the fewest counts once there's one.
  const none = Array.isArray(value) && value.length === 0 && !answerRequired(field);
  if (!none) {
    const said = field.constraints?.message;
    for (const { message } of fieldModelIssues([field], {
      [field.path.at(-1) ?? '']: value ?? undefined,
    })) {
      const answered = value !== undefined && !(Array.isArray(value) && value.length === 0);
      inside.issues.push({
        field: fieldName(field),
        message: answered && said !== undefined ? said : message,
      });
    }
  }
  const dates = field.constraints?.dates;
  if (dates && typeof value === 'string' && inside.issues.length === 0) {
    const { first, last } = reading.today;
    if (dates === 'future' ? value < first : value > last)
      inside.issues.push({
        field: fieldName(field),
        message: field.constraints?.message ?? 'Choose another date.',
      });
  }
  return { value, issues: inside.issues, hidden: [] };
}

/** The files for one question. Before they're sent they have no ID, and the answer is only a count of them. */
function readUpload(field: FieldModel, reading: Reading): Answer {
  const name = fieldName(field);
  const files = reading.files[name] ?? [];
  const message =
    files.length === 0
      ? answerRequired(field)
        ? 'Choose a file.'
        : null
      : uploadIssue(uploadLimits(field), files);
  return {
    value:
      files.length === 0
        ? undefined
        : files.map(({ id, name, size, type }) => ({ id: id ?? '', name, size, type: type ?? '' })),
    issues: message === null ? [] : [{ field: name, message }],
    hidden: [],
  };
}

/** Files that are each small enough can still be too much together: said at the last question with any. */
function tooMuch(form: FormManifest, reading: Reading): void {
  const asked = formLeaves(form.fields)
    .map(fieldName)
    .filter((name) => (reading.files[name]?.length ?? 0) > 0 && !reading.hidden.includes(name));
  const last = asked.at(-1);
  const total = asked
    .flatMap((name) => reading.files[name] ?? [])
    .reduce((size, file) => size + file.size, 0);
  if (last !== undefined && total > MAX_UPLOAD_TOTAL)
    reading.issues.push({
      field: last,
      message: `The files add up to more than ${String(MAX_UPLOAD_TOTAL / MEGABYTE)} MB. Send fewer, or smaller ones.`,
    });
}

function readValue(
  field: FieldModel,
  control: FormControl,
  posted: string[],
  issues: FormIssue[],
): DataValue | undefined {
  const name = fieldName(field);
  const problem = (message: string) => {
    issues.push({ field: name, message });
  };
  if (control === 'checkbox') return posted.length > 0;
  if (control === 'checkboxes') {
    return [...new Set(posted.map((value) => value.trim()).filter((value) => value !== ''))];
  }

  const multiline = control === 'textarea';
  const raw = (posted[0] ?? '').replace(/\r\n?/g, '\n').replace(CONTROL, '');
  const text = multiline ? raw.trim() : raw.replace(/\s+/g, ' ').trim();
  if (text === '') return undefined;

  switch (control) {
    case 'number': {
      const number = Number(text);
      if (!Number.isFinite(number)) {
        problem('Enter a number.');
        return undefined;
      }
      return number;
    }
    case 'select':
    case 'radio':
      return text;
    case 'date':
      if (!realDate(text)) problem('Enter a date, such as 2026-11-15.');
      return text;
    case 'time':
      if (!TIME.test(text)) problem('Enter a time, such as 14:30.');
      return text;
    case 'datetime': {
      const match = DATETIME.exec(text);
      if (!match?.[1] || !realDate(match[1])) problem('Enter a date and a time.');
      return text;
    }
    default: {
      if (field.constraints?.max === undefined) {
        const cap = multiline ? TEXTAREA_CAP : TEXT_CAP;
        if (text.length > cap) problem(`Use at most ${String(cap)} characters.`);
      }
      if (control === 'email' && !EMAIL.test(text))
        problem('Enter an email address, such as name@example.com.');
      if (control === 'url' && !webAddress(text))
        problem('Enter a web address, such as https://example.com.');
      return text;
    }
  }
}

function realDate(text: string): boolean {
  const match = DATE.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function webAddress(text: string): boolean {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * One issue per field, the first found, in the order the form draws its
 * fields. A missing choice says "Choose one." rather than "This is required."
 */
function inFormOrder(form: FormManifest, issues: FormIssue[]): FormIssue[] {
  const order: { name: string; field: FieldModel }[] = [];
  const walk = (fields: readonly FieldModel[]) => {
    for (const field of fields) {
      if (formControl(field) === 'group') walk(field.children ?? []);
      else order.push({ name: fieldName(field), field });
    }
  };
  walk(form.fields ?? []);
  const result: FormIssue[] = [];
  for (const { name, field } of order) {
    const issue = issues.find((one) => one.field === name);
    if (!issue) continue;
    const control = formControl(field);
    const required = issue.message === 'This is required.';
    if (required && !answerRequired(field)) continue;
    if (required && (control === 'radio' || control === 'select'))
      result.push({ field: name, message: 'Choose one.' });
    else if (control === 'checkboxes' && issue.message.startsWith('Add at '))
      result.push({ field: name, message: issue.message.replace(/^Add/, 'Choose') });
    else result.push(issue);
  }
  return result;
}
