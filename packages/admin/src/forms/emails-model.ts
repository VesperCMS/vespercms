import type { DataObject, FieldModel, FormManifest } from '@vespercms/core';
import {
  MEGABYTE,
  addressesIn,
  choicesOf,
  confirmationRecipient,
  echoableFields,
  fieldName,
  formControl,
  formField,
  formLeaves,
  readSubmission,
  uploadLimits,
  type FormEmails,
  type FormRule,
  type FormRuleOperator,
  type FormSettings,
  type FormTemplate,
  type UploadedFile,
} from '@vespercms/core/forms';

/*
 * A form's emails as the Emails tab edits them: text as it's typed, and a
 * rule as its question, what its answer is compared with, and an address. A
 * rule about a question that's gone is kept whole and only shown.
 */

export type RuleDraft = {
  id: string;
  field: string;
  op: FormRuleOperator;
  value: string;
  /** The answers of "is one of", for a question with choices. */
  values: string[];
  to: string;
  /** Marks what it catches as spam, and emails nobody. */
  spam: boolean;
  /** A confirmation of its own, which only a rule from elsewhere has. */
  confirmation?: FormTemplate | null;
  /** A rule about a question the form no longer asks. */
  kept?: FormRule;
};

export type EmailsDraft = {
  notify: string;
  match: FormSettings['match'];
  rules: RuleDraft[];
  /** The email question the confirmation goes to, or none. */
  confirmTo: string | null;
  subject: string;
  body: string;
  /** `never`, `always`, or the tick box that asks for it. */
  copy: { when: 'never' } | { when: 'always' } | { when: 'ticked'; field: string };
  replyTo: string;
};

export type Choice = { value: string; label: string };

/** The questions of one kind, by the name their answers are stored under. */
const asked = (form: FormManifest, ...kinds: string[]): Choice[] =>
  formLeaves(form.fields)
    .filter((field) => kinds.includes(formControl(field) ?? ''))
    .map((field) => ({ value: fieldName(field), label: field.label }));

export const emailQuestions = (form: FormManifest) => asked(form, 'email');
export const tickBoxes = (form: FormManifest) => asked(form, 'checkbox');
/** What a rule can be about: any question. */
export const ruleQuestions = (form: FormManifest): Choice[] =>
  formLeaves(form.fields).map((field) => ({ value: fieldName(field), label: field.label }));

/** The questions the rules look at, and those that decide whether one of them is asked, in the form's order. */
export function rulesAsk(form: FormManifest, draft: EmailsDraft): FieldModel[] {
  const wanted = new Set<string>();
  const want = (name: string) => {
    if (wanted.has(name) || !formField(form, name)) return;
    wanted.add(name);
    // The question's own condition, and those of the groups it's in.
    const path = name.split('.');
    for (let depth = path.length; depth > 0; depth--) {
      const condition = formField(form, path.slice(0, depth).join('.'))?.showWhen;
      if (condition) want([...path.slice(0, depth - 1), condition.field].join('.'));
    }
  };
  for (const rule of draft.rules) want(rule.field);
  return formLeaves(form.fields).filter((field) => wanted.has(fieldName(field)));
}

/** How a rule can compare a question's answer, the likeliest first. */
export function operatorsFor(form: FormManifest, name: string): FormRuleOperator[] {
  const field = formField(form, name);
  const control = field && formControl(field);
  if (control === 'checkbox') return ['is'];
  if (control === 'upload') return ['is-not-empty', 'is-empty'];
  const choices = answersOf(form, name).length > 0;
  return choices
    ? ['is', 'is-not', 'is-one-of', 'is-not-empty', 'is-empty']
    : ['contains', 'is', 'is-not', 'is-one-of', 'is-not-empty', 'is-empty'];
}

/** Whether a comparison needs something to compare with. */
export const comparesWith = (op: FormRuleOperator): boolean =>
  op !== 'is-empty' && op !== 'is-not-empty';

/** A rule asking about another question: the address stays, and what it's compared with starts again. */
export function ruleAbout(
  form: FormManifest,
  field: string,
): Pick<RuleDraft, 'field' | 'op' | 'value' | 'values'> {
  return {
    field,
    op: operatorsFor(form, field)[0] ?? 'is',
    value: answersOf(form, field)[0]?.value ?? '',
    values: [],
  };
}

export function answersOf(form: FormManifest, name: string): Choice[] {
  const field = formField(form, name);
  if (!field) return [];
  if (formControl(field) === 'checkbox')
    return [
      { value: 'yes', label: 'Yes, ticked' },
      { value: 'no', label: 'No, not ticked' },
    ];
  return choicesOf(field);
}

export function draftOf(emails: FormEmails, form: FormManifest): EmailsDraft {
  return {
    notify: emails.notify.join(', '),
    match: emails.match ?? 'first',
    rules: emails.rules.map((rule) => {
      const { field, op, value } = rule.when;
      const values = Array.isArray(value) ? value : value ? [value] : [];
      return {
        id: rule.id,
        field,
        op,
        value: values.join(', '),
        values,
        to: (rule.notify ?? []).join(', '),
        spam: rule.spam === true,
        ...(rule.confirmation !== undefined ? { confirmation: rule.confirmation } : {}),
        ...(ruleQuestions(form).some((one) => one.value === field) ? {} : { kept: rule }),
      };
    }),
    // With no words yet none is sent, whatever question the form names for it.
    confirmTo: emails.confirmation ? confirmationRecipient(form, emails) : null,
    subject: emails.confirmation?.subject ?? '',
    body: emails.confirmation?.body ?? '',
    copy:
      emails.copy === undefined
        ? { when: 'never' }
        : emails.copy === 'always'
          ? { when: 'always' }
          : { when: 'ticked', field: emails.copy.field },
    replyTo: emails.replyTo ?? '',
  };
}

export function emailsOf(draft: EmailsDraft, form: FormManifest): FormEmails {
  const { subject, body, copy } = draft;
  const words = subject.trim() !== '' || body.trim() !== '';
  return {
    notify: addressesIn(draft.notify),
    match: draft.match,
    rules: draft.rules.map((rule) => rule.kept ?? ruleOf(rule, form)),
    confirmTo: draft.confirmTo,
    ...(words ? { confirmation: { subject: subject.trim(), body: body.trim() } } : {}),
    ...(copy.when === 'never'
      ? {}
      : { copy: copy.when === 'always' ? 'always' : { field: copy.field } }),
    ...(draft.replyTo.trim() === '' ? {} : { replyTo: draft.replyTo.trim() }),
  };
}

function ruleOf(rule: RuleDraft, form: FormManifest): FormRule {
  const { id, field, op, spam, confirmation } = rule;
  const several = answersOf(form, field).length > 0 ? rule.values : addressesIn(rule.value);
  return {
    id,
    when: {
      field,
      op,
      ...(comparesWith(op) ? { value: op === 'is-one-of' ? several : rule.value.trim() } : {}),
    },
    ...(spam ? { spam } : { notify: addressesIn(rule.to) }),
    ...(confirmation !== undefined ? { confirmation } : {}),
  };
}

let rules = 0;
/** A rule about the first question with choices, else the first there is; null when the form asks nothing. */
export function newRule(form: FormManifest): RuleDraft | null {
  const questions = ruleQuestions(form);
  const first = questions.find((one) => answersOf(form, one.value).length > 0) ?? questions[0];
  if (first === undefined) return null;
  const id = `rule-${Date.now().toString(36)}-${String(++rules)}`;
  return { id, ...ruleAbout(form, first.value), to: '', spam: false };
}

/** The first words of a confirmation, so turning one on is never an empty page. */
export function firstWords(form: FormManifest): { subject: string; body: string } {
  const name = echoableFields(form)[0]?.token;
  return {
    subject: 'We have your answers',
    body: `${name ? `Hello {${name}},` : 'Hello,'}\n\nThank you for filling in our form. We have what you sent.`,
  };
}

/** Where a problem is fixed: `checkFormSettings` says each in words, by the part it's in. */
export function problemField(problem: string, draft: EmailsDraft): string {
  const rule = /^Rule (\d+)/.exec(problem);
  if (rule) {
    const one = draft.rules[Number(rule[1]) - 1];
    if (!one) return 'emails-add-rule';
    if (one.kept) return ruleId(one.id, 'remove');
    return ruleId(one.id, problem.includes('needs a value') ? 'value' : 'to');
  }
  if (problem.startsWith('Who’s notified')) return 'emails-notify';
  if (problem.startsWith('Reply-to')) return 'emails-reply-to';
  if (problem.startsWith('The confirmation needs a subject')) return 'emails-subject';
  if (problem.startsWith('A copy')) return 'emails-copy';
  if (problem.startsWith('The confirmation:')) return 'emails-body';
  return 'emails-confirm';
}

export const ruleId = (id: string, part: 'field' | 'value' | 'to' | 'remove'): string =>
  `emails-rule-${id}-${part}`;

/** Someone's answers, for the preview of an email: made up, and plainly so. */
export function sampleAnswers(form: FormManifest): DataObject {
  const values: DataObject = {};
  for (const field of formLeaves(form.fields)) {
    const sample = sampleOf(field.autocomplete ?? '', formControl(field), field.constraints?.min);
    const choice = choicesOf(field)[0]?.value ?? '';
    let into = values;
    for (const key of field.path.slice(0, -1)) into = (into[key] ??= {}) as DataObject;
    const last = field.path.at(-1) ?? '';
    const control = formControl(field);
    into[last] =
      control === 'radio' || control === 'select'
        ? choice
        : control === 'checkboxes'
          ? [choice]
          : control === 'upload'
            ? [sampleFile(field)]
            : sample;
  }
  // As a real one: nothing from a question these answers wouldn't show.
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) for (const one of value) body.append(key, one as string);
    else if (typeof value === 'string' || typeof value === 'number')
      body.append(key, String(value));
    else if (value === true) body.append(key, 'on');
  }
  for (const name of readSubmission(form, body).hidden) Reflect.deleteProperty(values, name);
  return values;
}

/** A file such as people would send. */
function sampleFile(field: FieldModel): UploadedFile {
  const [kind] = uploadLimits(field).kinds;
  const [name, type] =
    kind === 'images'
      ? ['photo.jpg', 'image/jpeg']
      : kind === 'office'
        ? ['notes.docx', 'application/msword']
        : kind === 'text'
          ? ['notes.txt', 'text/plain']
          : ['notes.pdf', 'application/pdf'];
  return { id: 'sample', name, type, size: 1.2 * MEGABYTE };
}

function sampleOf(
  autocomplete: string,
  control: string | null,
  min = 2,
): string | number | boolean {
  switch (control) {
    case 'email':
      return 'dana@example.com';
    case 'tel':
      return '555-0100';
    case 'url':
      return 'https://example.com';
    case 'number':
      return Math.max(min, 2);
    case 'date':
      return '2027-02-04';
    case 'time':
      return '18:00';
    case 'datetime':
      return '2027-02-04T18:00';
    case 'checkbox':
      return true;
    case 'textarea':
      return 'A longer answer, just as they wrote it.';
    default:
      return autocomplete.endsWith('name') ? 'Dana Whitfield' : 'Their answer';
  }
}
