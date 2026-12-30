import type { DataObject } from '../files/equal.ts';
import type { FormManifest } from '../manifest/types.ts';
import { answersText, mergeConfirmation, templateIssues } from './confirm.ts';
import { confirmationField, formControl, formField, formLeaves, formTitle } from './fields.ts';
import { valueAt } from './route.ts';
import {
  DEFAULT_RETENTION_DAYS,
  type FormEmails,
  type FormRuleOperator,
  type FormSettings,
  type FormStorage,
  type FormTemplate,
} from './types.ts';

/*
 * A form's delivery settings: whether they can be saved, and the emails they
 * make (DECISIONS.md, "A form's emails are set in the studio"). The
 * dashboard, the API, the fake cloud and the studio's preview of an email all
 * use these, so what's previewed is what's sent.
 */

/** How long a form can keep submissions; 0 keeps them until deleted. */
export const RETENTION_CHOICES: readonly { days: number; label: string }[] = [
  { days: 30, label: '1 month' },
  { days: 91, label: '3 months' },
  { days: 183, label: '6 months' },
  { days: 365, label: '1 year' },
  { days: 730, label: '2 years' },
  { days: 0, label: 'Until deleted' },
];

const OPERATORS: readonly FormRuleOperator[] = [
  'is',
  'is-not',
  'contains',
  'is-one-of',
  'is-empty',
  'is-not-empty',
];
const MAX_ADDRESSES = 20;
const MAX_RULES = 50;

/** A plausible single address: one @, something on each side, a dot in the domain, no spaces. */
const looksLikeEmail = (email: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

/** Addresses as people type them: a line each, or with commas between. */
export function addressesIn(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((one) => one.trim())
    .filter((one) => one !== '');
}

/**
 * The question whose answer the confirmation goes to, by name, or null for
 * none: the one the settings name, else the form's own. One the form no
 * longer asks is none.
 */
export function confirmationRecipient(
  form: FormManifest,
  settings: Pick<FormSettings, 'confirmTo'>,
): string | null {
  if (settings.confirmTo === undefined) return confirmationField(form);
  if (settings.confirmTo === null) return null;
  const field = formField(form, settings.confirmTo);
  return field && formControl(field) === 'email' ? settings.confirmTo : null;
}

export type SettingsCheck =
  { ok: true; settings: FormSettings } | { ok: false; problems: string[] };

/**
 * Whether settings can be saved for this form, as its deployed manifest
 * has it: real addresses, rules about its own fields, and a confirmation
 * that names only fields safe to echo (D20).
 */
export function checkFormSettings(input: FormSettings, form: FormManifest): SettingsCheck {
  const problems: string[] = [];
  const addresses = (list: readonly string[] | undefined, where: string): string[] => {
    const clean = (list ?? []).map((one) => one.trim()).filter((one) => one !== '');
    if (clean.length > MAX_ADDRESSES)
      problems.push(`${where}: at most ${String(MAX_ADDRESSES)} addresses.`);
    for (const one of clean) {
      if (!looksLikeEmail(one)) problems.push(`${where}: “${one}” isn’t an email address.`);
    }
    return clean.map((one) => one.toLowerCase());
  };
  const notify = addresses(input.notify, 'Who’s notified');
  if (input.rules.length > MAX_RULES)
    problems.push(`A form can have at most ${String(MAX_RULES)} rules.`);
  const ids = new Set<string>();
  const rules = input.rules.map((rule, i) => {
    const where = `Rule ${String(i + 1)}`;
    if (ids.has(rule.id) || !/^[\w-]{1,40}$/.test(rule.id))
      problems.push(`${where} needs a name of its own.`);
    ids.add(rule.id);
    const field = formField(form, rule.when.field);
    if (!field || !formLeaves(form.fields).includes(field)) {
      problems.push(`${where} asks about “${rule.when.field}”, which isn’t a field of this form.`);
    }
    if (!OPERATORS.includes(rule.when.op))
      problems.push(`${where} compares in a way Vesper doesn’t know.`);
    const needs = rule.when.op !== 'is-empty' && rule.when.op !== 'is-not-empty';
    const values = Array.isArray(rule.when.value) ? rule.when.value : [rule.when.value ?? ''];
    if (needs && values.every((one) => one.trim() === ''))
      problems.push(`${where} needs a value to compare with.`);
    const ruleNotify = addresses(rule.notify, where);
    if (!rule.spam && ruleNotify.length === 0 && rule.confirmation === undefined) {
      problems.push(`${where} needs someone to notify, or to mark what it catches as spam.`);
    }
    if (rule.confirmation) {
      for (const issue of templateIssues(rule.confirmation, form))
        problems.push(`${where}’s confirmation: ${issue}`);
    }
    return {
      id: rule.id,
      when: needs ? rule.when : { field: rule.when.field, op: rule.when.op },
      ...(ruleNotify.length > 0 ? { notify: ruleNotify } : {}),
      ...(rule.confirmation !== undefined ? { confirmation: rule.confirmation } : {}),
      ...(rule.spam ? { spam: true } : {}),
    };
  });
  const recipient = confirmationRecipient(form, input);
  if (typeof input.confirmTo === 'string' && recipient === null)
    problems.push('The confirmation goes to a question that isn’t an email address in this form.');
  if (input.confirmation) {
    if (recipient === null && input.confirmTo === undefined)
      problems.push('Choose which email question the confirmation goes to.');
    if (input.confirmation.subject.trim() === '')
      problems.push('The confirmation needs a subject.');
    for (const issue of templateIssues(input.confirmation, form))
      problems.push(`The confirmation: ${issue}`);
  } else if (typeof input.confirmTo === 'string')
    problems.push('The confirmation needs a subject.');
  if (typeof input.copy === 'object') {
    const field = formField(form, input.copy.field);
    if (!field || formControl(field) !== 'checkbox')
      problems.push('A copy of the answers can only wait for a tick box of this form.');
  }
  const replyTo = input.replyTo?.trim() ?? '';
  if (replyTo !== '' && !looksLikeEmail(replyTo)) problems.push('Reply-to isn’t an email address.');
  const retention = input.retentionDays;
  if (retention !== undefined && !RETENTION_CHOICES.some((one) => one.days === retention)) {
    problems.push('Choose how long submissions are kept from the list.');
  }
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    settings: {
      notify,
      match: input.match === 'every' ? 'every' : 'first',
      rules,
      ...(input.confirmTo !== undefined ? { confirmTo: input.confirmTo } : {}),
      ...(input.confirmation ? { confirmation: input.confirmation } : {}),
      ...(input.copy === undefined
        ? {}
        : { copy: input.copy === 'always' ? 'always' : { field: input.copy.field } }),
      ...(replyTo !== '' ? { replyTo: replyTo.toLowerCase() } : {}),
      ...(retention !== undefined ? { retentionDays: retention } : {}),
      ...(input.akismet === false ? { akismet: false } : {}),
    },
  };
}

/** The part of a form's settings the studio's Emails tab changes. */
export function formEmails(settings: FormSettings): FormEmails {
  const { notify, match, rules, confirmTo, confirmation, copy, replyTo } = settings;
  return {
    notify,
    match,
    rules,
    ...(confirmTo !== undefined ? { confirmTo } : {}),
    ...(confirmation ? { confirmation } : {}),
    ...(copy !== undefined ? { copy } : {}),
    ...(replyTo !== undefined ? { replyTo } : {}),
  };
}

/** Settings with that part replaced, and everything else as it was. */
export function withEmails(settings: FormSettings, emails: FormEmails): FormSettings {
  const { confirmTo: _to, confirmation: _words, copy: _copy, replyTo: _reply, ...rest } = settings;
  const lists = { notify: listOf(emails.notify), rules: listOf(emails.rules) };
  const match = emails.match ?? settings.match;
  return { ...rest, ...formEmails({ ...emails, ...lists, match }) };
}

/** What a form's settings say of what people send, with what's so when they say nothing. */
export function formStorage(settings: FormSettings): FormStorage {
  return {
    retentionDays: settings.retentionDays ?? DEFAULT_RETENTION_DAYS,
    akismet: settings.akismet !== false,
  };
}

/** Settings with that replaced, or null when it isn't one of the choices. */
export function withStorage(settings: FormSettings, storage: FormStorage): FormSettings | null {
  const { retentionDays, akismet } = storage;
  if (!RETENTION_CHOICES.some((one) => one.days === retentionDays)) return null;
  const { akismet: _was, ...rest } = settings;
  return { ...rest, retentionDays, ...(akismet ? {} : { akismet: false }) };
}

const listOf = <T>(value: readonly T[] | undefined): T[] =>
  Array.isArray(value) ? [...(value as readonly T[])] : [];

/** What staff get for a submission: every answer. */
export function notificationEmail(
  form: FormManifest,
  site: string,
  values: DataObject,
): { subject: string; text: string } {
  const title = formTitle(form);
  return {
    subject: `New “${title}” submission on ${site}`,
    text: `Someone sent “${title}” on ${site}:\n\n${answersText(form, values)}`,
  };
}

/** Whether this person's confirmation has a copy of their answers. */
export function wantsCopy(settings: Pick<FormSettings, 'copy'>, values: DataObject): boolean {
  if (settings.copy === undefined) return false;
  return settings.copy === 'always' || valueAt(values, settings.copy.field) === true;
}

/**
 * What the person who sent it gets: the site owner's words, with only what's
 * safe to echo filled in, and their answers beneath when the form's settings
 * say so. Anyone can type someone else's address, so a copy says why it came,
 * and carries no link that the site's owner didn't write (DECISIONS.md, "A
 * confirmation can carry a copy of the answers").
 */
export function confirmationEmail(
  form: FormManifest,
  site: string,
  settings: Pick<FormSettings, 'copy'>,
  template: FormTemplate,
  values: DataObject,
): { subject: string; text: string } {
  const merged = mergeConfirmation(template, form, values);
  if (!wantsCopy(settings, values)) return merged;
  // Their yes to a copy says nothing they don't know.
  const asked = typeof settings.copy === 'object' ? settings.copy.field : null;
  const answers = answersText(form, values, asked).replace(LINKS, '[link removed]');
  return {
    subject: merged.subject,
    text: [
      merged.text.trimEnd(),
      'What you sent:',
      answers.trimEnd(),
      `You’re getting this because someone gave this address in “${formTitle(form)}” on ${site}. If it wasn’t you, you can ignore it.`,
    ].join('\n\n'),
  };
}

/** What a mail app would make a link of: an address with a scheme, or a bare `name.tld`, but not an email address. */
const LINKS =
  /\b[a-z][a-z0-9+.-]*:\/\/\S+|(?<![\w@.-])(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(?![\p{L}\p{N}@.-]*@)(?:[/?#:]\S*)?/giu;
