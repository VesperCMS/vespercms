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
  type UploadedFile,
} from '@vespercms/core/forms';

/*
 * A form's emails as the Emails tab edits them: text as it's typed, and a
 * rule as its question, its choice and an address. A rule that says more
 * than that, set in the dashboard, is kept whole and only shown.
 */

export type RuleDraft = {
  id: string;
  field: string;
  value: string;
  to: string;
  /** A rule this tab has no words for. */
  kept?: FormRule;
};

export type EmailsDraft = {
  notify: string;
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
/** What a rule can be about: the questions with a set of answers. */
export const choiceQuestions = (form: FormManifest) =>
  asked(form, 'radio', 'select', 'checkboxes', 'checkbox');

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

const plain = (rule: FormRule, form: FormManifest): boolean =>
  rule.when.op === 'is' &&
  typeof rule.when.value === 'string' &&
  rule.spam !== true &&
  rule.confirmation === undefined &&
  // One about a question that's gone is shown as it was, to be removed.
  choiceQuestions(form).some((one) => one.value === rule.when.field);

export function draftOf(emails: FormEmails, form: FormManifest): EmailsDraft {
  return {
    notify: emails.notify.join(', '),
    rules: emails.rules.map((rule) => ({
      id: rule.id,
      field: rule.when.field,
      value: typeof rule.when.value === 'string' ? rule.when.value : '',
      to: (rule.notify ?? []).join(', '),
      ...(plain(rule, form) ? {} : { kept: rule }),
    })),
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

export function emailsOf(draft: EmailsDraft): FormEmails {
  const { subject, body, copy } = draft;
  const words = subject.trim() !== '' || body.trim() !== '';
  return {
    notify: addressesIn(draft.notify),
    rules: draft.rules.map(
      ({ id, field, value, to, kept }) =>
        kept ?? { id, when: { field, op: 'is', value }, notify: addressesIn(to) },
    ),
    confirmTo: draft.confirmTo,
    ...(words ? { confirmation: { subject: subject.trim(), body: body.trim() } } : {}),
    ...(copy.when === 'never'
      ? {}
      : { copy: copy.when === 'always' ? 'always' : { field: copy.field } }),
    ...(draft.replyTo.trim() === '' ? {} : { replyTo: draft.replyTo.trim() }),
  };
}

let rules = 0;
/** A rule about the first question with choices; null when the form has none. */
export function newRule(form: FormManifest): RuleDraft | null {
  const field = choiceQuestions(form)[0]?.value;
  if (field === undefined) return null;
  const id = `rule-${Date.now().toString(36)}-${String(++rules)}`;
  return { id, field, value: answersOf(form, field)[0]?.value ?? '', to: '' };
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
    return one ? ruleId(one.id, one.kept ? 'remove' : 'to') : 'emails-add-rule';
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
