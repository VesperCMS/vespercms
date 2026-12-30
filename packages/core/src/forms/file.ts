import { isPlainObject, type DataObject, type DataValue } from '../files/equal.ts';
import type { FieldCondition, FieldConstraints, FieldModel } from '../field-model.ts';
import type { FormFeature, FormManifest, Manifest } from '../manifest/types.ts';
import type { FieldIssue } from '../studio/protocol.ts';
import { TEXTAREA_CAP, TEXT_CAP } from './fields.ts';
import { RESERVED_FIELD_NAMES } from './types.ts';
import { DEFAULT_UPLOAD, UPLOAD_KINDS, uploadLimits, type UploadLimits } from './uploads.ts';

/** What this Vesper reads in a form's file: a site's manifest says so to the studio. */
export const FORM_FEATURES: readonly FormFeature[] = ['conditions', 'checks', 'uploads'];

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
  { kind: 'upload', label: 'File upload' },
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
  /** Asked only after a certain answer to an earlier question. */
  showWhen?: QuestionCondition;
  check?: QuestionCheck;
  /** What an `upload` takes. */
  upload?: UploadLimits;
};

/** `equals` lists the choices that show it, or is `true` for a ticked box; `answered` takes any answer. */
export type QuestionCondition =
  { question: string; equals: string[] | true } | { question: string; answered: true };

/** What an answer must be, when there is one. */
export type QuestionCheck = {
  digits?: boolean;
  startsWith?: string;
  /** The fewest and most characters, the lowest and highest number, or the fewest and most choices. */
  min?: number;
  max?: number;
  /** Today or later, or today or earlier. */
  dates?: 'future' | 'past';
  /** What to say when it isn't, in place of `checkMessage`'s words. */
  message?: string;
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
/** Questions about the person filling the form in, by their whole wording: “Venue address” is someone else's. */
const AUTOCOMPLETE: readonly (readonly [RegExp, string])[] = [
  [/^(your |full |your full )?name$/i, 'name'],
  [/^(your )?first name$/i, 'given-name'],
  [/^(your )?last name$/i, 'family-name'],
  [/^(your )?(street |mailing |home )?address$/i, 'street-address'],
  [/^(your )?(city|town|city or town)$/i, 'address-level2'],
  [/^(your )?state$/i, 'address-level1'],
  [/^(your )?(zip|zip code|postal code|postcode)$/i, 'postal-code'],
];

export function hasChoices(kind: QuestionKind): boolean {
  return kind === 'radio' || kind === 'select' || kind === 'checkboxes';
}

/** A tick box is ticked or not, so it can't be left unanswered. */
export function canBeRequired(kind: QuestionKind): boolean {
  return kind !== 'checkbox';
}

/** What can be checked about each kind's answers. */
export function checksOf(kind: QuestionKind): ReadonlySet<keyof QuestionCheck> {
  switch (kind) {
    case 'text':
      return new Set(['digits', 'startsWith', 'min', 'max', 'message']);
    case 'textarea':
    case 'number':
    case 'checkboxes':
      return new Set(['min', 'max', 'message']);
    case 'date':
      return new Set(['dates', 'message']);
    default:
      return new Set();
  }
}

/** The rules in a check that its kind has and that ask for something, or null for none. */
export function activeCheck(question: Pick<FormQuestion, 'kind' | 'check'>): QuestionCheck | null {
  const has = checksOf(question.kind);
  const entries = Object.entries(question.check ?? {}).filter(
    ([key, value]) => has.has(key as keyof QuestionCheck) && (Boolean(value) || value === 0),
  );
  return entries.some(([key]) => key !== 'message') ? Object.fromEntries(entries) : null;
}

/** A check in a few words, for its row in the builder: "14 digits, starting with 21991". Empty for none. */
export function checkWords(question: Pick<FormQuestion, 'kind' | 'check'>): string {
  const check = activeCheck(question);
  if (!check) return '';
  const { min, max, digits, startsWith, dates } = check;
  if (dates) return dates === 'future' ? 'today or later' : 'today or earlier';
  const span =
    min !== undefined && max !== undefined
      ? min === max
        ? String(min)
        : `${String(min)} to ${String(max)}`
      : max !== undefined
        ? `up to ${String(max)}`
        : min !== undefined
          ? `at least ${String(min)}`
          : '';
  if (question.kind === 'number') return span;
  const one = (max ?? min) === 1;
  if (question.kind === 'checkboxes') return `${span} ${one ? 'choice' : 'choices'}`;
  const unit = digits ? (one ? 'digit' : 'digits') : one ? 'character' : 'characters';
  return [
    span ? `${span} ${unit}` : digits ? 'only digits' : '',
    startsWith ? `starting with ${startsWith}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** What an answer that fails its check is told, unless the question has words of its own. */
export function checkMessage(question: Pick<FormQuestion, 'kind' | 'check'>): string {
  const words = checkWords(question);
  if (words === '') return '';
  if (question.kind === 'date') return `Choose a date that’s ${words}.`;
  if (question.kind === 'checkboxes') return `Choose ${words}.`;
  if (question.kind === 'number') {
    const { min, max } = question.check ?? {};
    if (min !== undefined && max !== undefined)
      return min === max
        ? `Enter ${String(min)}.`
        : `Enter a number from ${String(min)} to ${String(max)}.`;
    return min !== undefined ? `Enter ${String(min)} or more.` : `Enter ${String(max)} or less.`;
  }
  return `Enter ${words.startsWith('starting') ? 'an answer ' : ''}${words}.`;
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

const number = (value: DataValue): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

function conditionOf(value: DataValue): QuestionCondition | undefined {
  if (!isPlainObject(value)) return undefined;
  const question = text(value.question);
  if (value.answered === true) return { question, answered: true };
  if (value.equals === true) return { question, equals: true };
  const wanted = Array.isArray(value.equals) ? value.equals : [value.equals];
  return { question, equals: wanted.map(text).filter((one) => one !== '') };
}

function checkOf(value: DataValue): QuestionCheck | undefined {
  if (!isPlainObject(value)) return undefined;
  const startsWith = words(value.startsWith);
  const message = words(value.message);
  const min = number(value.min);
  const max = number(value.max);
  return {
    ...(value.digits === true ? { digits: true } : {}),
    ...(startsWith === undefined ? {} : { startsWith }),
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
    ...(value.dates === 'future' || value.dates === 'past' ? { dates: value.dates } : {}),
    ...(message === undefined ? {} : { message }),
  };
}

/** A question as its file holds it, with what's missing filled in: `formFileIssues` says what's wrong. */
function questionOf(value: DataValue): FormQuestion {
  const data = isPlainObject(value) ? value : {};
  const kind = text(data.kind);
  const help = words(data.help);
  const showWhen = conditionOf(data.showWhen);
  const check = checkOf(data.check);
  return {
    name: text(data.name),
    label: text(data.label),
    kind: (KINDS.has(kind) ? kind : 'text') as QuestionKind,
    ...(help === undefined ? {} : { help }),
    ...(data.required === true ? { required: true } : {}),
    ...(Array.isArray(data.choices) ? { choices: data.choices.map(text) } : {}),
    ...(showWhen === undefined ? {} : { showWhen }),
    ...(check === undefined ? {} : { check }),
    ...(kind === 'upload' ? { upload: uploadOf(data.upload) } : {}),
  };
}

/** What a file says an upload takes, with nothing filled in for kinds it leaves empty. */
function uploadOf(value: DataValue | undefined): UploadLimits {
  const data = isPlainObject(value) ? value : {};
  const limits = uploadLimits({ widgetOptions: data });
  const kinds = Array.isArray(data.kinds) ? data.kinds : null;
  return kinds === null
    ? limits
    : {
        ...limits,
        kinds: UPLOAD_KINDS.map((one) => one.kind).filter((kind) => kinds.includes(kind)),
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
    const condition = conditionIssue(question, file.questions.slice(0, i), file.questions);
    if (condition !== null) say('showWhen', condition);
    const check = checkIssue(question);
    if (check !== null) say('check', check);
    if (question.kind === 'upload' && question.upload?.kinds.length === 0)
      say('upload', 'Choose a kind of file.');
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

/** Why a question's condition can't work, or null. It depends on an earlier question, so none can wait for itself. */
function conditionIssue(
  question: FormQuestion,
  earlier: readonly FormQuestion[],
  all: readonly FormQuestion[],
): string | null {
  const condition = question.showWhen;
  if (!condition) return null;
  const source = earlier.find((one) => one.name === condition.question);
  if (!source) {
    const later = all.find((one) => one.name === condition.question && one !== question);
    return later
      ? `It depends on “${later.label.trim() || later.name}”, so it has to come after it.`
      : 'The question it depends on isn’t in the form.';
  }
  if ('answered' in condition) return null;
  if (condition.equals === true)
    return source.kind === 'checkbox' ? null : 'Choose the answers that show it.';
  if (!hasChoices(source.kind)) return 'Choose what shows it.';
  if (condition.equals.length === 0) return 'Choose an answer that shows it.';
  const choices = new Set((source.choices ?? []).map((one) => one.trim()));
  const gone = condition.equals.find((one) => !choices.has(one.trim()));
  return gone === undefined
    ? null
    : `“${gone}” isn’t a choice of “${source.label.trim() || source.name}”.`;
}

/** Why a question's check can't be met, or null. */
function checkIssue(question: FormQuestion): string | null {
  const check = activeCheck(question);
  if (!check) return null;
  const { min, max, startsWith } = check;
  const { kind } = question;
  if (kind !== 'number') {
    for (const one of [min, max]) {
      if (one !== undefined && (!Number.isInteger(one) || one < 1))
        return 'Use whole numbers, 1 or more.';
    }
  }
  if (min !== undefined && max !== undefined && min > max)
    return `The most (${String(max)}) is less than the fewest (${String(min)}).`;
  if (kind === 'text' || kind === 'textarea') {
    const cap = kind === 'text' ? TEXT_CAP : TEXTAREA_CAP;
    if ((max ?? min ?? 0) > cap)
      return `This kind of answer holds up to ${String(cap)} characters.`;
  }
  if (kind === 'checkboxes') {
    const count = (question.choices ?? []).filter((one) => one.trim() !== '').length;
    if (min !== undefined && min > count) return `It has only ${String(count)} choices.`;
  }
  if (startsWith !== undefined) {
    if (check.digits && !/^\d+$/.test(startsWith))
      return `“${startsWith}” isn’t only digits, so no answer could start with it.`;
    if (max !== undefined && startsWith.length > max)
      return `“${startsWith}” is longer than the longest answer.`;
  }
  return null;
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
        showWhen: question.showWhen ? conditionData(question.showWhen) : undefined,
        check: checkData(question, oldQuestions.get(question.name)?.check),
        upload: question.kind === 'upload' ? { ...(question.upload ?? DEFAULT_UPLOAD) } : undefined,
      }),
    ),
  });
}

function conditionData(condition: QuestionCondition): DataObject {
  if ('answered' in condition) return { question: condition.question, answered: true };
  return {
    question: condition.question,
    equals: condition.equals === true ? true : condition.equals.map((one) => one.trim()),
  };
}

function checkData(question: FormQuestion, before: DataValue | undefined): DataObject | undefined {
  const check = activeCheck(question);
  if (!check) return undefined;
  const { digits, startsWith, min, max, dates, message } = check;
  return withoutMissing({
    ...(isPlainObject(before) ? before : {}),
    digits,
    startsWith: startsWith?.trim(),
    min,
    max,
    dates,
    message: message?.trim() || undefined,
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

function conditionModel(condition: QuestionCondition): FieldCondition {
  if ('answered' in condition) return { field: condition.question, equals: [], answered: true };
  return {
    field: condition.question,
    equals: condition.equals === true ? true : condition.equals.map((one) => one.trim()),
  };
}

function constraintsOf(question: FormQuestion): FieldConstraints | undefined {
  const check = activeCheck(question);
  if (!check) return undefined;
  const { digits, startsWith, min, max, dates, message } = check;
  const start = startsWith?.trim().replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&') ?? '';
  return {
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
    ...(digits ? { pattern: `^(?=${start})\\d+$` } : start ? { pattern: `^${start}.*$` } : {}),
    ...(dates ? { dates } : {}),
    message: message?.trim() || checkMessage(question),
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
    ...(question.showWhen ? { showWhen: conditionModel(question.showWhen) } : {}),
  };
  const checks = constraintsOf(question);
  // One that must be answered has at least a character, or a choice.
  const limits: FieldConstraints | undefined = required
    ? { ...checks, min: Math.max(1, checks?.min ?? 1) }
    : checks;
  const string = (widget: string, more: Partial<FieldModel> = {}): FieldModel => ({
    ...base,
    kind: 'string',
    ...(limits ? { constraints: limits } : {}),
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
      // What a browser can fill in, told from the question's words (WCAG 1.3.5).
      return string(
        'text',
        ((token) => (token === undefined ? {} : { autocomplete: token }))(
          AUTOCOMPLETE.find(([words]) => words.test(question.label.trim()))?.[1],
        ),
      );
    case 'email':
      return string('email', { format: 'email', autocomplete: 'email' });
    case 'tel':
      return string('tel', { autocomplete: 'tel' });
    case 'textarea':
    case 'date':
    case 'time':
      return string(kind);
    case 'upload':
      return {
        ...base,
        kind: 'array',
        ...(limits ? { constraints: limits } : {}),
        children: [
          { path: [question.name, '[]'], kind: 'string', required: true, label: question.label },
        ],
        inferredWidget: 'tags',
        widget: 'upload',
        widgetOptions: { ...(question.upload ?? DEFAULT_UPLOAD) },
      };
    case 'number':
      return {
        ...base,
        ...(checks ? { constraints: checks } : {}),
        kind: 'number',
        inferredWidget: 'number',
        widget: 'number',
      };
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
        ...(limits ? { constraints: limits } : {}),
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
