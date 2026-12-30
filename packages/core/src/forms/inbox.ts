import type { DataObject, DataValue } from '../files/equal.ts';
import type { FormManifest } from '../manifest/types.ts';
import { answerText, droppedAnswers } from './confirm.ts';
import { fieldName, formControl, formField, formLeaves } from './fields.ts';
import { valueAt } from './route.ts';
import type { FormRule, FormRuleOperator, FormSubmission, SubmissionStatus } from './types.ts';
import { uploadedFiles, type UploadedFile } from './uploads.ts';

/*
 * How submissions are read and exported, the same in the studio, the
 * dashboard, the fake cloud and the real one.
 */

/** One answer as the inbox shows it. */
export type AnswerRow = {
  name: string;
  label: string;
  answer: string;
  /** What the answer can open: an email to it, or a call. */
  kind: 'text' | 'email' | 'phone' | 'files';
  /** For `files`: each file, which `answer` names too. */
  files?: UploadedFile[];
  /** The form's question is gone since it was sent (`droppedAnswers`). */
  noLongerAsked?: true;
};

/**
 * Each answer with its question, in the form's order, leaving out what's
 * empty, then the answers to questions the form no longer asks.
 */
export function answerRows(form: FormManifest, values: DataObject): AnswerRow[] {
  const asked = formLeaves(form.fields).flatMap((field): AnswerRow[] => {
    const name = fieldName(field);
    const answer = answerText(field, valueAt(values, name));
    if (answer === '') return [];
    const files = uploadedFiles(valueAt(values, name));
    if (files) return [{ name, label: field.label, answer, kind: 'files', files }];
    const control = formControl(field);
    const kind = control === 'email' ? 'email' : control === 'tel' ? 'phone' : 'text';
    return [{ name, label: field.label, answer, kind }];
  });
  const dropped = droppedAnswers(form, values).map((one): AnswerRow => ({
    ...one,
    kind: one.files ? 'files' : 'text',
    noLongerAsked: true,
  }));
  return [...asked, ...dropped];
}

export const SUBMISSION_STATUS_WORDS: Record<SubmissionStatus, string> = {
  new: 'New',
  handled: 'Handled',
  spam: 'Spam',
};

export const RULE_OPERATOR_WORDS: Record<FormRuleOperator, string> = {
  is: 'is',
  'is-not': 'is not',
  contains: 'contains',
  'is-one-of': 'is one of',
  'is-empty': 'is empty',
  'is-not-empty': 'is not empty',
};

/** A rule as a sentence: "When Department is Admissions, notify admissions@college.edu." */
export function ruleSentence(rule: FormRule, form: FormManifest): string {
  const field = formField(form, rule.when.field);
  const label = field?.label ?? rule.when.field;
  const values = Array.isArray(rule.when.value)
    ? rule.when.value
    : rule.when.value
      ? [rule.when.value]
      : [];
  const words = values.map((value) => (field ? answerText(field, value) : value)).join(' or ');
  const condition = `When ${label} ${RULE_OPERATOR_WORDS[rule.when.op]}${words ? ` ${words}` : ''}`;
  if (rule.spam) return `${condition}, mark it as spam.`;
  const notify = rule.notify?.length ? `notify ${rule.notify.join(', ')}` : 'notify nobody';
  return `${condition}, ${notify}.`;
}

/** Lower-case text of every answer, one to a line, for searching. */
export function searchText(values: DataObject): string {
  const parts: string[] = [];
  const walk = (value: DataValue | undefined) => {
    const files = uploadedFiles(value);
    if (files) parts.push(...files.map((file) => file.name));
    else if (typeof value === 'string') parts.push(value);
    else if (typeof value === 'number' || typeof value === 'boolean') parts.push(String(value));
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value as DataObject).forEach(walk);
  };
  walk(values);
  return parts.join('\n').toLowerCase();
}

/** The words a search looks for: every one must be somewhere in the answers. */
export const searchWords = (search: string): string[] =>
  search.toLowerCase().split(/\s+/).filter(Boolean);

/** A spreadsheet cell, safe from formula injection: a leading =, +, -, @, tab or return is quoted away. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Submissions as CSV: the form's fields in its order, then a column for each
 * question it no longer asks that some of them answered, then status and
 * time, with a byte-order mark for Excel. `fileUrl` says where a file can be
 * downloaded by someone signed in, and stands in for its name.
 */
export function submissionsCsv<Row extends Pick<FormSubmission, 'values' | 'status' | 'createdAt'>>(
  form: FormManifest,
  rows: readonly Row[],
  fileUrl?: (row: Row, file: UploadedFile) => string,
): string {
  const linked = (row: Row, files: UploadedFile[] | null | undefined, answer: string) =>
    files && fileUrl ? files.map((file) => fileUrl(row, file)).join(' ') : answer;
  const fields = formLeaves(form.fields);
  const dropped = rows.map((row) => droppedAnswers(form, row.values));
  const gone = new Map(dropped.flat().map((one) => [one.name, one.label]));
  const header = [
    ...fields.map((field) => field.label),
    ...[...gone.values()].map((label) => `${label} (no longer asked)`),
    'Status',
    'Sent',
  ];
  const lines = [
    header,
    ...rows.map((row, at) => [
      ...fields.map((field) => {
        const value = valueAt(row.values, fieldName(field));
        return linked(row, uploadedFiles(value), answerText(field, value));
      }),
      ...[...gone.keys()].map((name) => {
        const one = dropped[at]?.find((answer) => answer.name === name);
        return linked(row, one?.files, one?.answer ?? '');
      }),
      SUBMISSION_STATUS_WORDS[row.status],
      row.createdAt,
    ]),
  ];
  return `\uFEFF${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
