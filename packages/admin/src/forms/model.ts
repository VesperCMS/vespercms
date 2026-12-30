import {
  DEFAULT_UPLOAD,
  activeCheck,
  canBeRequired,
  hasChoices,
  nameFrom,
  type FormFile,
  type FormQuestion,
  type QuestionCheck,
  type QuestionKind,
  type UploadLimits,
} from '@vespercms/core/forms';

/*
 * A form as the builder holds it: the file's questions, each with an
 * identity for the visit, so an open question and focus follow it through
 * moves. What the builder keeps and the file doesn't (blank choices, the
 * choices of a question that's now a date) goes no further than `toFile`.
 */

export type Question = {
  key: string;
  /** What its answers are stored under. For a new question it follows the words until they're written. */
  name: string;
  named: boolean;
  /** Its words when the form was opened or published, or null for a question nobody was asked yet. */
  was: string | null;
  label: string;
  kind: QuestionKind;
  help: string;
  required: boolean;
  choices: string[];
  when: Condition | null;
  check: Check;
  /** What a file upload takes: kept, as choices are, while it's another kind. */
  upload: UploadLimits;
};

/** What shows a question. By key, so it follows its question through moves and new words. */
export type Condition = {
  key: string;
  /** The choices that show it. Empty where any answer does: a box ticked, or something written. */
  equals: string[];
};

/** A question's check as it's typed: a limit can be half written. */
export type Check = {
  digits: boolean;
  startsWith: string;
  min: string;
  max: string;
  dates: 'future' | 'past' | null;
  message: string;
};

const NO_CHECK: Check = {
  digits: false,
  startsWith: '',
  min: '',
  max: '',
  dates: null,
  message: '',
};

export type Form = {
  title: string;
  successMessage: string;
  submitLabel: string;
  /** The question whose answer the confirmation email goes to. */
  confirm: string | null;
  questions: Question[];
};

export const DEFAULT_MESSAGE = 'Thanks. Your message was sent.';
export const DEFAULT_BUTTON = 'Send';
const FIRST_CHOICES = ['First choice', 'Second choice'];

// Apart from an earlier visit's too, whose kept changes come back with their keys.
const visit = Date.now().toString(36);
let lastKey = 0;
const newKey = () => `q${visit}-${String(++lastKey)}`;

export function newQuestion(kind: QuestionKind, more: Partial<Question> = {}): Question {
  return {
    key: newKey(),
    name: '',
    named: false,
    was: null,
    label: '',
    kind,
    help: '',
    required: false,
    choices: hasChoices(kind) ? [...FIRST_CHOICES] : [],
    when: null,
    check: NO_CHECK,
    upload: DEFAULT_UPLOAD,
    ...more,
  };
}

/** What a new form starts with. */
export function newForm(): Form {
  const email = newQuestion('email', { label: 'Email', required: true });
  return {
    title: '',
    successMessage: DEFAULT_MESSAGE,
    submitLabel: DEFAULT_BUTTON,
    confirm: email.key,
    questions: [
      newQuestion('text', { label: 'Your name', required: true }),
      email,
      newQuestion('textarea', { label: 'Message', required: true }),
    ],
  };
}

/** `isNew`: nobody was asked its questions yet, so removing one loses nothing. */
export function fromFile(file: FormFile, isNew = false): Form {
  const questions = file.questions.map((one): Question => ({
    key: newKey(),
    name: one.name,
    named: true,
    was: isNew ? null : one.label,
    label: one.label,
    kind: one.kind,
    help: one.help ?? '',
    required: one.required === true,
    choices: one.choices ?? [],
    when: null,
    check: {
      digits: one.check?.digits === true,
      startsWith: one.check?.startsWith ?? '',
      min: one.check?.min === undefined ? '' : String(one.check.min),
      max: one.check?.max === undefined ? '' : String(one.check.max),
      dates: one.check?.dates ?? null,
      message: one.check?.message ?? '',
    },
    upload: one.upload ?? DEFAULT_UPLOAD,
  }));
  for (const [i, { showWhen }] of file.questions.entries()) {
    const question = questions[i];
    if (!question || !showWhen) continue;
    question.when = {
      // One that isn't there any more is said when the form is saved, not dropped unseen.
      key: questions.find((one) => one.name === showWhen.question)?.key ?? 'gone',
      equals: 'equals' in showWhen && showWhen.equals !== true ? showWhen.equals : [],
    };
  }
  return {
    title: file.title,
    successMessage: file.successMessage ?? '',
    submitLabel: file.submitLabel ?? '',
    confirm: questions.find((one) => one.name === file.confirmation?.emailField)?.key ?? null,
    questions,
  };
}

/** Each question's name: its own once it has one, otherwise one made from its words. */
export function namesOf(form: Form): Map<string, string> {
  const names = new Map(
    form.questions.filter((one) => one.named).map((one) => [one.key, one.name]),
  );
  for (const one of form.questions) {
    if (!names.has(one.key)) names.set(one.key, nameFrom(one.label, names.values(), 'question'));
  }
  return names;
}

/** The form as its file holds it. */
export function toFile(form: Form): FormFile {
  const names = namesOf(form);
  const confirm = form.questions.find((one) => one.key === form.confirm && one.kind === 'email');
  const emailField = confirm && names.get(confirm.key);
  return {
    title: form.title.trim(),
    ...(form.successMessage.trim() ? { successMessage: form.successMessage.trim() } : {}),
    ...(form.submitLabel.trim() ? { submitLabel: form.submitLabel.trim() } : {}),
    ...(emailField ? { confirmation: { emailField } } : {}),
    questions: form.questions.map((one): FormQuestion => {
      const check = checkOf(one);
      return {
        name: names.get(one.key) ?? '',
        label: one.label.trim(),
        kind: one.kind,
        ...(one.help.trim() ? { help: one.help.trim() } : {}),
        ...(one.required && canBeRequired(one.kind) ? { required: true } : {}),
        ...(hasChoices(one.kind)
          ? { choices: one.choices.map((choice) => choice.trim()).filter(Boolean) }
          : {}),
        ...(one.when ? { showWhen: conditionOf(one.when, form.questions, names) } : {}),
        ...(check ? { check } : {}),
        ...(one.kind === 'upload' ? { upload: one.upload } : {}),
      };
    }),
  };
}

function conditionOf(
  when: Condition,
  questions: readonly Question[],
  names: ReadonlyMap<string, string>,
): NonNullable<FormQuestion['showWhen']> {
  const source = questions.find((one) => one.key === when.key);
  const question = names.get(when.key) ?? '';
  if (!source || hasChoices(source.kind))
    return { question, equals: when.equals.map((one) => one.trim()).filter(Boolean) };
  return source.kind === 'checkbox' ? { question, equals: true } : { question, answered: true };
}

/** A question's check as its file holds it, or null when it asks for nothing. */
export function checkOf({ kind, check }: Question): QuestionCheck | null {
  const limit = (text: string) =>
    text.trim() === '' || !Number.isFinite(Number(text)) ? undefined : Number(text);
  const [min, max] = [limit(check.min), limit(check.max)];
  return activeCheck({
    kind,
    check: {
      ...(check.digits ? { digits: true } : {}),
      ...(check.startsWith.trim() ? { startsWith: check.startsWith.trim() } : {}),
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
      ...(check.dates ? { dates: check.dates } : {}),
      ...(check.message.trim() ? { message: check.message.trim() } : {}),
    },
  });
}

/** A condition to start from: the first choice, or any answer. */
export function conditionFrom(source: Question): Condition {
  const first = hasChoices(source.kind)
    ? source.choices.find((one) => one.trim() !== '')
    : undefined;
  return { key: source.key, equals: first === undefined ? [] : [first] };
}

export const sameCondition = (a: Condition, b: Condition): boolean =>
  a.key === b.key &&
  a.equals.length === b.equals.length &&
  a.equals.every((one) => b.equals.includes(one));

/** "When “Type of material” is Book", or nothing for a question that always shows. */
export function whenWords(question: Question, questions: readonly Question[]): string {
  const { when } = question;
  if (!when) return '';
  const source = questions.find((one) => one.key === when.key);
  if (!source) return 'After a question that’s gone';
  const label = `“${shownLabel(source)}”`;
  if (source.kind === 'checkbox') return `When ${label} is ticked`;
  if (!hasChoices(source.kind)) return `When ${label} is answered`;
  if (when.equals.length === 0) return `When ${label} is… nothing yet`;
  return `When ${label} is ${joined(when.equals, 'or')}`;
}

export function joined(words: readonly string[], last: 'and' | 'or'): string {
  return words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1) ?? ''}`;
}

/** The questions that only show after an answer to this one. */
export const dependents = (questions: readonly Question[], key: string): Question[] =>
  questions.filter((one) => one.when?.key === key);

/**
 * The questions with one of them changed, and those that depend on it kept
 * true to it: a choice given new words is still the choice that shows them.
 */
export function withChange(
  questions: readonly Question[],
  key: string,
  patch: Partial<Question>,
): Question[] {
  const before = questions.find((one) => one.key === key);
  if (!before) return [...questions];
  const after = { ...before, ...patch };
  const follow = (when: Condition): Condition => {
    if (!hasChoices(after.kind)) return { key, equals: [] };
    const renamed = before.choices.length === after.choices.length;
    const equals = when.equals
      .map((one) => (renamed ? (after.choices[before.choices.indexOf(one)] ?? one) : one))
      .filter((one) => one.trim() !== '' && after.choices.includes(one));
    // From a kind without choices, there's nothing to carry over: start with the first.
    return equals.length > 0 || hasChoices(before.kind) ? { key, equals } : conditionFrom(after);
  };
  return questions.map((one) => {
    if (one.key === key) return after;
    return one.when?.key === key && (patch.choices ?? patch.kind) !== undefined
      ? { ...one, when: follow(one.when) }
      : one;
  });
}

/** Without a question; those that depended on it always show. */
export const withoutQuestion = (questions: readonly Question[], key: string): Question[] =>
  questions
    .filter((one) => one.key !== key)
    .map((one) => (one.when?.key === key ? { ...one, when: null } : one));

/** Why the questions can't be in this order, or null: one can't come before the question that shows it. */
export function orderProblem(questions: readonly Question[]): string | null {
  for (const [i, one] of questions.entries()) {
    const at = questions.findIndex((other) => other.key === one.when?.key);
    const source = questions[at];
    if (source && at > i)
      return `“${shownLabel(one)}” depends on “${shownLabel(source)}”, so it stays after it.`;
  }
  return null;
}

/** Every name as it now is, for good: what people were asked keeps its name whatever its words become. */
export function settled(form: Form, only?: string): Form {
  const names = namesOf(form);
  return {
    ...form,
    questions: form.questions.map((one) =>
      one.named || (only !== undefined && one.key !== only) || one.label.trim() === ''
        ? one
        : { ...one, named: true, name: names.get(one.key) ?? one.name },
    ),
  };
}

/** After a publish: these are the words people are asked. */
export function published(form: Form): Form {
  const now = settled(form);
  return { ...now, questions: now.questions.map((one) => ({ ...one, was: one.label.trim() })) };
}

/** Another kind of answer; its choices are kept, in case the kind comes back. */
export function withKind(question: Question, kind: QuestionKind): Question {
  return {
    ...question,
    kind,
    // Limits mean characters, a number or choices: they don't carry over.
    check: kind === question.kind ? question.check : NO_CHECK,
    choices:
      hasChoices(kind) && question.choices.length === 0 ? [...FIRST_CHOICES] : question.choices,
  };
}

export const shownLabel = (question: Question): string => question.label.trim() || 'New question';
