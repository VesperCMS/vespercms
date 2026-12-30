import {
  RULE_OPERATOR_WORDS,
  echoableFields,
  ruleSentence,
  type FormRuleOperator,
} from '@vespercms/core/forms';
import {
  Button,
  Checkbox,
  ErrorSummary,
  Link,
  OptionalMark,
  RadioGroup,
  Select,
  TextArea,
  TextField,
} from '@vespercms/ui';
import { useRef } from 'react';
import { focusWhenShown } from '../editor/reveal.ts';
import {
  answersOf,
  comparesWith,
  emailQuestions,
  firstWords,
  newRule,
  operatorsFor,
  problemField,
  ruleAbout,
  ruleId,
  ruleQuestions,
  tickBoxes,
  type EmailsDraft,
  type RuleDraft,
} from './emails-model.ts';
import { TestRules } from './TestRules.tsx';
import type { FormEmailsState } from './use-emails.ts';

/*
 * A form's Emails tab (DECISIONS.md, "A form's emails are set in the
 * studio"): who hears about each submission, and what the person who sent it
 * gets. Saved apart from the form, and used at once.
 */

export function Emails({
  state,
  keysHref,
}: {
  state: FormEmailsState;
  /** Where the site's own email key is, in Admin. */
  keysHref: string;
}) {
  const { read, draft, missing, change, problems } = state;
  const status = useRef<HTMLParagraphElement>(null);
  if (missing === 'form')
    return (
      <p className="text-content-muted">
        Emails are set here once the form is published and the site has been rebuilt.
      </p>
    );
  if (missing === 'failed')
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>This form’s emails couldn’t be read.</p>
        <Button onPress={state.reload}>Try again</Button>
      </div>
    );
  if (!read || !draft) return <p className="text-content-muted">Reading the form’s emails…</p>;

  const { form } = read;
  const recipients = emailQuestions(form);
  const ticks = tickBoxes(form);
  const echo = echoableFields(form);
  const setRule = (id: string, patch: Partial<RuleDraft>) => {
    change({ rules: draft.rules.map((one) => (one.id === id ? { ...one, ...patch } : one)) });
  };
  const announce = (words: string) => {
    if (status.current) status.current.textContent = words;
  };
  const errorOf = (id: string) => {
    const found = problems.filter((one) => problemField(one, draft) === id);
    return found.length > 0 ? { isInvalid: true, errorMessage: found.join(' ') } : {};
  };

  return (
    <div className="flex flex-col gap-8">
      <p className="text-content-muted">
        Changes here don’t need a publish. They’re used from the next submission.
      </p>
      {read.sendsFrom === null && (
        <section className="flex flex-col items-start gap-2 rounded-md border border-border-strong bg-surface-raised p-4">
          <h2 className="m-0 text-heading-3 text-content">This site can’t send email yet</h2>
          <p>
            Submissions still arrive under Submissions. To send these emails, connect the site’s own
            Resend account.
          </p>
          <Link href={keysHref}>Set up email</Link>
        </section>
      )}
      {read.failing !== undefined && (
        <section className="flex flex-col items-start gap-2 rounded-md border border-danger bg-surface-raised p-4">
          <h2 className="m-0 text-heading-3 text-content">Emails aren’t being sent</h2>
          <p>{read.failing}</p>
          <Link href={keysHref}>Check the email key</Link>
        </section>
      )}
      {state.conflict ? (
        <div role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
          <p className="mb-3">{problems[0]} Reload to see theirs, then make your change again.</p>
          <Button onPress={state.reload}>Reload these emails</Button>
        </div>
      ) : (
        <ErrorSummary
          title="The emails weren’t saved"
          errors={problems.map((message) => ({ fieldId: problemField(message, draft), message }))}
          focusKey={state.refusals}
          onGo={(id) => {
            focusWhenShown(id);
          }}
        />
      )}

      <section className="flex flex-col gap-4">
        <h2 className="m-0 text-heading-3 text-content">To your staff</h2>
        <TextField
          id="emails-notify"
          label={
            <>
              Email each submission to
              <OptionalMark />
            </>
          }
          description="Separate addresses with commas. A reply goes to the person who sent the form."
          value={draft.notify}
          onChange={(notify) => {
            change({ notify });
          }}
          {...errorOf('emails-notify')}
        />
        {draft.rules.map((rule, index) => (
          <Rule
            key={rule.id}
            rule={rule}
            number={index + 1}
            form={form}
            error={errorOf(ruleId(rule.id, 'to'))}
            valueError={errorOf(ruleId(rule.id, 'value'))}
            onChange={(patch) => {
              setRule(rule.id, patch);
            }}
            onRemove={() => {
              change({ rules: draft.rules.filter((one) => one.id !== rule.id) });
              announce(`Removed rule ${String(index + 1)}.`);
              setTimeout(() => {
                document.getElementById('emails-add-rule')?.focus();
              }, 0);
            }}
          />
        ))}
        {draft.rules.length > 1 && (
          <RadioGroup
            label="When more than one rule applies"
            options={[
              { value: 'first', label: 'Use only the first of them' },
              { value: 'every', label: 'Use them all' },
            ]}
            value={draft.match}
            onChange={(match) => {
              change({ match: match === 'every' ? 'every' : 'first' });
            }}
          />
        )}
        {(ruleQuestions(form).length > 0 || draft.rules.length > 0) && (
          <div className="flex flex-col items-start gap-2">
            <Button
              id="emails-add-rule"
              icon="add"
              isDisabled={ruleQuestions(form).length === 0}
              onPress={() => {
                const rule = newRule(form);
                if (!rule) return;
                change({ rules: [...draft.rules, rule] });
                announce(`Added rule ${String(draft.rules.length + 1)}.`);
                focusWhenShown(ruleId(rule.id, 'field'));
              }}
            >
              Send some answers elsewhere
            </Button>
            <p className="text-small text-content-muted">
              For a form that several people answer: each answer can have an address of its own.
            </p>
            {draft.rules.some((rule) => !rule.kept) && <TestRules form={form} draft={draft} />}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-6">
        <h2 className="m-0 text-heading-3 text-content">To the person who sent it</h2>
        <Select
          id="emails-confirm"
          label="Confirmation email"
          description={
            recipients.length === 0
              ? 'To send one, add an “Email address” question to the form first.'
              : 'At most 3 a day go to one address, and 50 a day from the whole site.'
          }
          options={[
            { value: 'none', label: 'Don’t send one' },
            ...recipients.map((one) => ({
              value: one.value,
              label: `Send to the answer to “${one.label}”`,
            })),
          ]}
          value={draft.confirmTo ?? 'none'}
          onChange={(value) => {
            const confirmTo = value === 'none' || value === null ? null : value;
            const empty = draft.subject.trim() === '' && draft.body.trim() === '';
            change({ confirmTo, ...(confirmTo && empty ? firstWords(form) : {}) });
          }}
        />
        {draft.confirmTo !== null && (
          <>
            <TextField
              id="emails-subject"
              label="Subject"
              isRequired
              value={draft.subject}
              onChange={(subject) => {
                change({ subject });
              }}
              {...errorOf('emails-subject')}
            />
            <TextArea
              id="emails-body"
              label="Message"
              rows={7}
              {...(echo.length > 0
                ? {
                    description: `${echo
                      .map(
                        ({ token, field }) => `{${token}} becomes the answer to “${field.label}”`,
                      )
                      .join(', ')}.`,
                  }
                : {})}
              value={draft.body}
              onChange={(body) => {
                change({ body });
              }}
              {...errorOf('emails-body')}
            />
            <Select
              id="emails-copy"
              label="Include a copy of their answers"
              description="Anyone can type someone else’s address into a form, so a copy can reach a stranger."
              options={[
                { value: 'never', label: 'Never' },
                { value: 'always', label: 'Always' },
                ...ticks.map((one) => ({
                  value: `ticked:${one.value}`,
                  label: `Only if they tick “${one.label}”`,
                })),
              ]}
              value={copyValue(draft.copy)}
              onChange={(value) => {
                if (value === null) return;
                change({
                  copy: value.startsWith('ticked:')
                    ? { when: 'ticked', field: value.slice('ticked:'.length) }
                    : { when: value === 'always' ? 'always' : 'never' },
                });
              }}
            />
            <TextField
              id="emails-reply-to"
              label={
                <>
                  Replies go to
                  <OptionalMark />
                </>
              }
              type="email"
              value={draft.replyTo}
              onChange={(replyTo) => {
                change({ replyTo });
              }}
              {...errorOf('emails-reply-to')}
            />
          </>
        )}
      </section>
      <p ref={status} role="status" className="sr-only" />
    </div>
  );
}

const copyValue = (copy: EmailsDraft['copy']): string =>
  copy.when === 'ticked' ? `ticked:${copy.field}` : copy.when;

type FieldError = { isInvalid?: boolean; errorMessage?: string };

function Rule({
  rule,
  number,
  form,
  error,
  valueError,
  onChange,
  onRemove,
}: {
  rule: RuleDraft;
  number: number;
  form: Parameters<typeof answersOf>[0];
  error: FieldError;
  valueError: FieldError;
  onChange: (patch: Partial<RuleDraft>) => void;
  onRemove: () => void;
}) {
  const offered = operatorsFor(form, rule.field);
  // One set elsewhere stays as it is until someone changes it.
  const operators = offered.includes(rule.op) ? offered : [...offered, rule.op];
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-4 rounded-md border border-border p-4">
      <legend className="px-1 text-label text-content">Rule {number}</legend>
      {rule.kept ? (
        <p>
          {ruleSentence(rule.kept, form)}{' '}
          <span className="text-content-muted">
            The form no longer asks this, so the rule does nothing.
          </span>
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-4">
            <Select
              id={ruleId(rule.id, 'field')}
              label="When"
              className="min-w-48 flex-1"
              options={ruleQuestions(form)}
              value={rule.field}
              onChange={(field) => {
                if (field !== null && field !== rule.field) onChange(ruleAbout(form, field));
              }}
            />
            {operators.length > 1 && (
              <Select
                label="Compare"
                className="min-w-36 flex-1"
                options={operators.map((op) => ({ value: op, label: RULE_OPERATOR_WORDS[op] }))}
                value={rule.op}
                onChange={(op) => {
                  if (op !== null) onChange(comparedBy(rule, op as FormRuleOperator));
                }}
              />
            )}
            {comparesWith(rule.op) && (
              <RuleValue rule={rule} form={form} error={valueError} onChange={onChange} />
            )}
          </div>
          {!rule.spam && (
            <TextField
              id={ruleId(rule.id, 'to')}
              label="email this address instead"
              value={rule.to}
              onChange={(to) => {
                onChange({ to });
              }}
              {...error}
            />
          )}
          <Checkbox
            isSelected={rule.spam}
            onChange={(spam) => {
              onChange({ spam });
            }}
          >
            Mark it as spam, and email nobody
          </Checkbox>
        </>
      )}
      <Button id={ruleId(rule.id, 'remove')} className="self-start" onPress={onRemove}>
        Remove rule {number}
      </Button>
    </fieldset>
  );
}

/** Another comparison, with the answer already chosen carried over. */
function comparedBy(rule: RuleDraft, op: FormRuleOperator): Partial<RuleDraft> {
  if (op === 'is-one-of' && rule.values.length === 0 && rule.value !== '')
    return { op, values: [rule.value] };
  if (rule.op === 'is-one-of' && rule.values[0] !== undefined) return { op, value: rule.values[0] };
  return { op };
}

/** What the answer is compared with: one of its choices, several of them, or words. */
function RuleValue({
  rule,
  form,
  error,
  onChange,
}: {
  rule: RuleDraft;
  form: Parameters<typeof answersOf>[0];
  error: FieldError;
  onChange: (patch: Partial<RuleDraft>) => void;
}) {
  const id = ruleId(rule.id, 'value');
  const answers = answersOf(form, rule.field);
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const gone = (value: string) => ({ value, label: `${value} (no longer a choice)` });
  if (answers.length === 0 || rule.op === 'contains')
    return (
      <TextField
        id={id}
        label={rule.op === 'is-one-of' ? 'any of these' : 'these words'}
        className="min-w-48 flex-1"
        {...(rule.op === 'is-one-of' ? { description: 'Separate them with commas.' } : {})}
        value={rule.value}
        onChange={(value) => {
          onChange({ value });
        }}
        {...error}
      />
    );
  if (rule.op === 'is-one-of') {
    const lost = rule.values.filter((value) => !answers.some((one) => same(one.value, value)));
    return (
      <fieldset
        className="m-0 flex basis-full flex-col items-start gap-2 border-0 p-0"
        aria-describedby={error.errorMessage ? `${id}-error` : undefined}
      >
        <legend className="mb-2 p-0 text-label text-content">any of these</legend>
        {[...answers, ...lost.map(gone)].map((one, index) => (
          <Checkbox
            key={one.value}
            {...(index === 0 ? { id } : {})}
            isSelected={rule.values.some((value) => same(value, one.value))}
            onChange={(on) => {
              const others = rule.values.filter((value) => !same(value, one.value));
              onChange({ values: on ? [...others, one.value] : others });
            }}
          >
            {one.label}
          </Checkbox>
        ))}
        {error.errorMessage && (
          <p id={`${id}-error`} className="text-small text-danger">
            {error.errorMessage}
          </p>
        )}
      </fieldset>
    );
  }
  const known = answers.find((one) => same(one.value, rule.value));
  return (
    <Select
      id={id}
      label="this answer"
      className="min-w-48 flex-1"
      options={[...answers, ...(known || rule.value === '' ? [] : [gone(rule.value)])]}
      value={known?.value ?? (rule.value === '' ? null : rule.value)}
      onChange={(value) => {
        if (value !== null) onChange({ value });
      }}
      {...error}
    />
  );
}
