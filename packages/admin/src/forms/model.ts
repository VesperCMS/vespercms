import {
  canBeRequired,
  hasChoices,
  nameFrom,
  type FormFile,
  type FormQuestion,
  type QuestionKind,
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
  }));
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
    questions: form.questions.map((one): FormQuestion => ({
      name: names.get(one.key) ?? '',
      label: one.label.trim(),
      kind: one.kind,
      ...(one.help.trim() ? { help: one.help.trim() } : {}),
      ...(one.required && canBeRequired(one.kind) ? { required: true } : {}),
      ...(hasChoices(one.kind)
        ? { choices: one.choices.map((choice) => choice.trim()).filter(Boolean) }
        : {}),
    })),
  };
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
    choices:
      hasChoices(kind) && question.choices.length === 0 ? [...FIRST_CHOICES] : question.choices,
  };
}

export const shownLabel = (question: Question): string => question.label.trim() || 'New question';
