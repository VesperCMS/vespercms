import { isPlainObject, type DataObject, type DataValue } from '../files/equal.ts';
import type { FieldModel } from '../field-model.ts';
import type { FormManifest, Manifest } from '../manifest/types.ts';
import type { FieldIssue } from '../studio/protocol.ts';
import { RESERVED_FIELD_NAMES } from './types.ts';

/*
 * A form made in the studio (DECISIONS.md, "A form made in the studio is a
 * file in the site's repository"): `src/forms/<name>.yaml`, one form per
 * file, in the words of `defineForm` with a list of questions in place of a
 * schema. The build, the studio's builder and its preview all turn the file
 * into a form with `formOfFile`, so they can't disagree about it.
 *
 * A question's `name` is what its answers are stored under. It's made from
 * the question's words once, and stays as they change, so answers people
 * already gave stay with their question.
 */

/** What the builder offers, in the order its menu lists them. */
export const QUESTION_KINDS = [
  { kind: 'text', label: 'Short answer' },
  { kind: 'textarea', label: 'Long answer' },
  { kind: 'email', label: 'Email address' },
  { kind: 'tel', label: 'Phone number' },
  { kind: 'radio', label: 'Choose one' },
  { kind: 'select', label: 'Choose one, from a menu' },
  { kind: 'checkboxes', label: 'Choose several' },
  { kind: 'checkbox', label: 'Tick box' },
  { kind: 'number', label: 'Number' },
  { kind: 'date', label: 'Date' },
  { kind: 'time', label: 'Time' },
] as const;

export type QuestionKind = (typeof QUESTION_KINDS)[number]['kind'];

export type FormQuestion = {
  /** What its answers are stored under: never changed once people can answer it. */
  name: string;
  /** The question's words. */
  label: string;
  kind: QuestionKind;
  help?: string;
  required?: boolean;
  /** The choices of a `radio`, `select` or `checkboxes`, each its own value. */
  choices?: string[];
};

/** A form file's contents. */
export type FormFile = {
  title: string;
  successMessage?: string;
  submitLabel?: string;
  confirmation?: { emailField: string };
  questions: FormQuestion[];
};

const NAME = /^[a-z][\w-]*$/i;
const KINDS: ReadonlySet<string> = new Set(QUESTION_KINDS.map((one) => one.kind));
const NAME_QUESTION = /^(your |full |your full )?name$/i;

export function hasChoices(kind: QuestionKind): boolean {
  return kind === 'radio' || kind === 'select' || kind === 'checkboxes';
}

/** A tick box is ticked or not, so it can't be left unanswered. */
export function canBeRequired(kind: QuestionKind): boolean {
  return kind !== 'checkbox';
}

/** Where a form's file goes, or null for a site whose Vesper is too old to read one. */
export function formPath(manifest: Manifest, name: string): string | null {
  const folder = manifest.site.formsFolder;
  return folder === undefined ? null : `${folder}/${name}.yaml`;
}

/** The form a file holds, by its path: `src/forms/contact.yaml` is `contact`. Null for any other file. */
export function formOfPath(manifest: Manifest, path: string): string | null {
  const folder = manifest.site.formsFolder;
  if (folder === undefined || !path.startsWith(`${folder}/`)) return null;
  const file = path.slice(folder.length + 1);
  return file.includes('/') || !file.endsWith('.yaml') ? null : file.slice(0, -'.yaml'.length);
}

const text = (value: DataValue): string =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
const words = (value: DataValue): string | undefined => {
  const found = text(value);
  return found.trim() === '' ? undefined : found;
};

/** A question as its file holds it, with what's missing filled in: `formFileIssues` says what's wrong. */
function questionOf(value: DataValue): FormQuestion {
  const data = isPlainObject(value) ? value : {};
  const kind = text(data.kind);
  const help = words(data.help);
  return {
    name: text(data.name),
    label: text(data.label),
    kind: (KINDS.has(kind) ? kind : 'text') as QuestionKind,
    ...(help === undefined ? {} : { help }),
    ...(data.required === true ? { required: true } : {}),
    ...(Array.isArray(data.choices) ? { choices: data.choices.map(text) } : {}),
  };
}

/** Reads a form file's values, whatever they are; `formFileIssues` says what's wrong with them. */
export function readFormFile(value: DataValue): FormFile {
  const data = isPlainObject(value) ? value : {};
  const successMessage = words(data.successMessage);
  const submitLabel = words(data.submitLabel);
  const emailField = isPlainObject(data.confirmation)
    ? words(data.confirmation.emailField)
    : undefined;
  return {
    title: text(data.title),
    ...(successMessage === undefined ? {} : { successMessage }),
    ...(submitLabel === undefined ? {} : { submitLabel }),
    ...(emailField === undefined ? {} : { confirmation: { emailField } }),
    questions: Array.isArray(data.questions) ? data.questions.map(questionOf) : [],
  };
}

/** Why a file's own values can't be read as questions: what a hand edit gets wrong and the builder can't. */
export function formShapeIssues(value: DataValue): FieldIssue[] {
  if (!isPlainObject(value)) return [{ path: [], message: 'This file isn’t a form.' }];
  if (!Array.isArray(value.questions))
    return [{ path: ['questions'], message: 'A form needs a list of questions.' }];
  return value.questions.flatMap((one, i): FieldIssue[] => {
    const kind = isPlainObject(one) ? text(one.kind) : '';
    return KINDS.has(kind)
      ? []
      : [
          {
            path: ['questions', i, 'kind'],
            message: `“${kind}” isn’t a kind of question. Use ${[...KINDS].join(', ')}.`,
          },
        ];
  });
}

/** What stops a form from being saved, and the site from being built with it. */
export function formFileIssues(file: FormFile): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (file.title.trim() === '') issues.push({ path: ['title'], message: 'Give the form a name.' });
  if (file.questions.length === 0) issues.push({ path: ['questions'], message: 'Add a question.' });
  const seen = new Set<string>();
  file.questions.forEach((question, i) => {
    const say = (key: string, message: string) => {
      issues.push({ path: ['questions', i, key], message });
    };
    if (question.label.trim() === '') say('label', 'Write the question.');
    if (!usableName(question.name))
      say(
        'name',
        `“${question.name}” can’t name a question: use letters, digits, - and _, starting with a letter.`,
      );
    // Case aside, so an answer's column can't be mistaken for another's.
    else if (seen.has(question.name.toLowerCase()))
      say('name', `Two questions are named “${question.name}”.`);
    seen.add(question.name.toLowerCase());
    if (!hasChoices(question.kind)) return;
    const choices = (question.choices ?? []).map((one) => one.trim()).filter(Boolean);
    if (choices.length === 0) say('choices', 'Add a choice.');
    const twice = choices.find((one, at) => choices.indexOf(one) !== at);
    if (twice !== undefined) say('choices', `“${twice}” is there twice.`);
  });
  const emailField = file.confirmation?.emailField;
  if (
    emailField !== undefined &&
    !file.questions.some((one) => one.name === emailField && one.kind === 'email')
  )
    issues.push({
      path: ['confirmation'],
      message: 'The confirmation email needs an “Email address” question to be sent to.',
    });
  return issues;
}

function usableName(name: string): boolean {
  return NAME.test(name) && !RESERVED_FIELD_NAMES.includes(name) && !name.startsWith('_vesper');
}

/**
 * The values to write for a form. What the file already holds that the
 * builder doesn't know, on the form or on a question, stays as it was: a
 * question is matched by its name, never by its place in the list.
 */
export function formFileData(file: FormFile, before?: DataValue): DataObject {
  const old = isPlainObject(before) ? before : {};
  const oldQuestions = new Map(
    (Array.isArray(old.questions) ? old.questions : []).flatMap((one) =>
      isPlainObject(one) ? [[text(one.name), one] as const] : [],
    ),
  );
  const trimmed = (value: string | undefined): string | undefined => value?.trim() || undefined;
  return withoutMissing({
    ...old,
    title: file.title.trim(),
    successMessage: trimmed(file.successMessage),
    submitLabel: trimmed(file.submitLabel),
    confirmation: file.confirmation
      ? {
          ...(isPlainObject(old.confirmation) ? old.confirmation : {}),
          emailField: file.confirmation.emailField,
        }
      : undefined,
    questions: file.questions.map((question) =>
      withoutMissing({
        ...oldQuestions.get(question.name),
        name: question.name,
        label: question.label.trim(),
        kind: question.kind,
        help: trimmed(question.help),
        required: question.required && canBeRequired(question.kind) ? true : undefined,
        choices: hasChoices(question.kind)
          ? (question.choices ?? []).map((one) => one.trim()).filter(Boolean)
          : undefined,
      }),
    ),
  });
}

function withoutMissing(data: DataObject): DataObject {
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
}

/** The form a file describes, as `<Form>`, the cloud and the inbox read every form. */
export function formOfFile(name: string, file: FormFile): FormManifest {
  return {
    name,
    fields: file.questions.map(fieldOf),
    options: {
      title: file.title,
      ...(file.successMessage === undefined ? {} : { successMessage: file.successMessage }),
      ...(file.submitLabel === undefined ? {} : { submitLabel: file.submitLabel }),
      ...(file.confirmation ? { confirmation: { ...file.confirmation } } : {}),
    },
    fromFile: true,
  };
}

function fieldOf(question: FormQuestion): FieldModel {
  const { kind } = question;
  const required = question.required === true && canBeRequired(kind);
  const base = {
    path: [question.name],
    required,
    label: question.label,
    ...(question.help === undefined ? {} : { description: question.help }),
  };
  const string = (widget: string, more: Partial<FieldModel> = {}): FieldModel => ({
    ...base,
    kind: 'string',
    ...(required ? { constraints: { min: 1 } } : {}),
    inferredWidget: widget,
    widget,
    ...more,
  });
  const options = (question.choices ?? [])
    .map((one) => one.trim())
    .filter(Boolean)
    .map((one) => ({ value: one, label: one }));
  switch (kind) {
    case 'text':
      // The one kind a browser can fill in from the question's words alone (WCAG 1.3.5).
      return string(
        'text',
        NAME_QUESTION.test(question.label.trim()) ? { autocomplete: 'name' } : {},
      );
    case 'email':
      return string('email', { format: 'email', autocomplete: 'email' });
    case 'tel':
      return string('tel', { autocomplete: 'tel' });
    case 'textarea':
    case 'date':
    case 'time':
      return string(kind);
    case 'number':
      return { ...base, kind: 'number', inferredWidget: 'number', widget: 'number' };
    case 'checkbox':
      return { ...base, kind: 'boolean', inferredWidget: 'checkbox', widget: 'checkbox' };
    case 'radio':
    case 'select':
      return {
        ...base,
        kind: 'enum',
        constraints: { options },
        inferredWidget: 'radio',
        widget: kind,
      };
    case 'checkboxes':
      return {
        ...base,
        kind: 'array',
        ...(required ? { constraints: { min: 1 } } : {}),
        children: [
          {
            path: [question.name, '[]'],
            kind: 'enum',
            required: true,
            label: question.label,
            constraints: { options },
          },
        ],
        inferredWidget: 'checkboxes',
        widget: 'checkboxes',
      };
  }
}

/** What `<Form>` draws a field as, in the builder's words: a form written in code has kinds the builder doesn't make. */
export function kindLabel(kind: string | null): string {
  if (kind === null) return 'Something else';
  const known = QUESTION_KINDS.find((one) => one.kind === kind);
  if (known) return known.label;
  return (
    { url: 'Web address', datetime: 'Date and time', group: 'Group of questions' }[kind] ?? kind
  );
}

/**
 * A name for a new form or question, from its words: `Your name` is
 * `your-name`, and `your-name-2` where that's taken. Words with no letters or
 * digits in them (or in another alphabet) fall back to `fallback`.
 */
export function nameFrom(from: string, taken: Iterable<string>, fallback: string): string {
  const used = new Set([...taken].map((one) => one.toLowerCase()));
  const plain = from
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 48)
    .replace(/^-+|-+$/g, '');
  const start = plain === '' ? fallback : /^[a-z]/.test(plain) ? plain : `${fallback}-${plain}`;
  for (let n = 1; ; n += 1) {
    const name = n === 1 ? start : `${start}-${String(n)}`;
    // `config` is the address the cloud answers with the forms' settings.
    if (!used.has(name) && name !== 'config' && !RESERVED_FIELD_NAMES.includes(name)) return name;
  }
}
