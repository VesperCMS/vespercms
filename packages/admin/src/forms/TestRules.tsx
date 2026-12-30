import type { FieldModel, FormManifest } from '@vespercms/core';
import {
  choicesOf,
  fieldName,
  formControl,
  formLeaves,
  readSubmission,
  routeSubmission,
  withEmails,
  type PostedFile,
} from '@vespercms/core/forms';
import { Button, Checkbox, Dialog, Select, TextArea, TextField } from '@vespercms/ui';
import { useState } from 'react';
import { emailsOf, rulesAsk, type EmailsDraft } from './emails-model.ts';

/*
 * "Test the rules": sample answers, and what the rules on the tab would do
 * with them, saved or not. Core reads and routes the answers as the cloud
 * does, so nothing is asked of it, kept or sent.
 */

export function TestRules({ form, draft }: { form: FormManifest; draft: EmailsDraft }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        onPress={() => {
          setOpen(true);
        }}
      >
        Test the rules…
      </Button>
      <Dialog title="Test the rules" isOpen={open} onOpenChange={setOpen}>
        <Test form={form} draft={draft} />
      </Dialog>
    </>
  );
}

type Answers = Readonly<Record<string, readonly string[]>>;

function Test({ form, draft }: { form: FormManifest; draft: EmailsDraft }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<string[]>([]);
  const read = readAnswers(form, answers);
  const hidden = (field: FieldModel) =>
    read.hidden.some(
      (name) => fieldName(field) === name || fieldName(field).startsWith(`${name}.`),
    );
  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setResult(outcomeWords(form, draft, answers));
      }}
    >
      <p>
        Answer as someone might, to see where the submission would go. Nothing is kept or sent. Only
        the questions your rules look at are here.
      </p>
      {rulesAsk(form, draft)
        .filter((field) => !hidden(field))
        .map((field) => (
          <Answer
            key={fieldName(field)}
            field={field}
            value={answers[fieldName(field)] ?? []}
            onChange={(value) => {
              setResult([]);
              setAnswers({ ...answers, [fieldName(field)]: value });
            }}
          />
        ))}
      <div role="status" className="flex flex-col gap-2 empty:hidden">
        {result.map((words) => (
          <p key={words}>{words}</p>
        ))}
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="primary">
          See what would happen
        </Button>
      </div>
    </form>
  );
}

/** How the form sends an answer that isn't plain text. */
const WRITTEN: Partial<Record<string, string>> = {
  date: '2027-02-04',
  time: '18:00',
  datetime: '2027-02-04T18:00',
};

const SAMPLE: PostedFile = { name: 'sample.pdf', size: 1, type: 'application/pdf', id: 'sample' };

/** The answers as the cloud would read them. Problems don't matter for a test. */
function readAnswers(form: FormManifest, answers: Answers) {
  const files: Record<string, PostedFile[]> = {};
  for (const field of formLeaves(form.fields)) {
    const name = fieldName(field);
    if (formControl(field) === 'upload' && answers[name]?.length) files[name] = [SAMPLE];
  }
  return readSubmission(form, answers, { files });
}

function outcomeWords(form: FormManifest, draft: EmailsDraft, answers: Answers): string[] {
  const settings = withEmails({ notify: [], match: 'first', rules: [] }, emailsOf(draft, form));
  const route = routeSubmission(settings, readAnswers(form, answers).values, form);
  const fired = route.fired.map((id) => settings.rules.findIndex((rule) => rule.id === id) + 1);
  const which =
    fired.length === 0
      ? 'No rule applies.'
      : fired.length === 1
        ? `Rule ${String(fired[0])} applies.`
        : `Rules ${fired.slice(0, -1).join(', ')} and ${String(fired.at(-1))} apply.`;
  if (route.spam) return [`${which} It would be marked as spam, and nobody would be emailed.`];
  const to = route.notify.length > 0 ? route.notify.join(', ') : null;
  return [
    `${which} ${to ? `It would be emailed to ${to}.` : 'There’s no address to email it to, so it would only be listed under Submissions.'}`,
    ...(draft.confirmTo === null
      ? []
      : [
          route.confirmation
            ? 'The person who sent it would get the confirmation, if they gave their address.'
            : 'The person who sent it would get no confirmation.',
        ]),
  ];
}

function Answer({
  field,
  value,
  onChange,
}: {
  field: FieldModel;
  value: readonly string[];
  onChange: (value: string[]) => void;
}) {
  const control = formControl(field);
  const text = value[0] ?? '';
  const say = (next: string) => {
    onChange(next === '' ? [] : [next]);
  };
  if (control === 'radio' || control === 'select')
    return (
      <Select
        label={field.label}
        options={[{ value: '', label: 'No answer' }, ...choicesOf(field)]}
        value={text}
        onChange={(next) => {
          say(next ?? '');
        }}
      />
    );
  if (control === 'checkboxes')
    return (
      <fieldset className="m-0 flex flex-col items-start gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-label text-content">{field.label}</legend>
        {choicesOf(field).map((one) => (
          <Checkbox
            key={one.value}
            isSelected={value.includes(one.value)}
            onChange={(on) => {
              onChange(on ? [...value, one.value] : value.filter((other) => other !== one.value));
            }}
          >
            {one.label}
          </Checkbox>
        ))}
      </fieldset>
    );
  if (control === 'checkbox' || control === 'upload')
    return (
      <Checkbox
        isSelected={text !== ''}
        onChange={(on) => {
          say(on ? 'yes' : '');
        }}
      >
        {control === 'upload' ? `They send a file for “${field.label}”` : field.label}
      </Checkbox>
    );
  return control === 'textarea' ? (
    <TextArea label={field.label} rows={3} value={text} onChange={say} />
  ) : (
    <TextField
      label={field.label}
      {...(WRITTEN[control ?? ''] ? { description: `Written as ${WRITTEN[control ?? '']}` } : {})}
      value={text}
      onChange={say}
    />
  );
}
