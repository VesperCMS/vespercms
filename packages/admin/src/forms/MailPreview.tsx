import {
  confirmationEmail,
  notificationEmail,
  routeSubmission,
  withEmails,
} from '@vespercms/core/forms';
import { useMemo } from 'react';
import { useStudio } from '../app/context.tsx';
import { emailsOf, sampleAnswers, type EmailsDraft } from './emails-model.ts';
import type { FormEmailsState } from './use-emails.ts';

/*
 * The two emails a submission sends, written by the same core functions that
 * write the real ones, from made-up answers. Nothing is sent.
 */

export type MailMode = 'person' | 'staff';
export type MailState = Pick<FormEmailsState, 'read' | 'draft'>;

export function MailPreview({ mail, mode }: { mail: MailState; mode: MailMode }) {
  const { read, draft } = mail;
  if (!read || !draft)
    return <p className="text-content-muted">The emails show here once they’re set up.</p>;
  return <Mail read={read} draft={draft} mode={mode} />;
}

function Mail({
  read,
  draft,
  mode,
}: {
  read: NonNullable<MailState['read']>;
  draft: EmailsDraft;
  mode: MailMode;
}) {
  const { siteName } = useStudio();
  const { form, sendsFrom } = read;
  const values = useMemo(() => sampleAnswers(form), [form]);
  const settings = withEmails({ notify: [], match: 'first', rules: [] }, emailsOf(draft, form));
  const route = routeSubmission(settings, values, form);
  const template = { subject: draft.subject, body: draft.body };
  const to = mode === 'person' ? 'dana@example.com' : route.notify.join(', ');
  if (mode === 'person' && draft.confirmTo === null)
    return <Nothing>No confirmation is sent. People see only the message on the page.</Nothing>;
  if (mode === 'staff' && to === '')
    return <Nothing>Nobody is emailed. Submissions wait under Submissions.</Nothing>;
  const email =
    mode === 'person'
      ? confirmationEmail(form, siteName, settings, template, values)
      : notificationEmail(form, siteName, values);
  const rows = [
    ['From', sendsFrom ? `${siteName} <${sendsFrom}>` : siteName],
    ['To', to],
    ['Reply to', mode === 'person' ? draft.replyTo.trim() : 'dana@example.com'],
    ['Subject', email.subject],
  ].filter(([, value]) => value);
  return (
    <div className="flex flex-col gap-3">
      <article className="rounded-md border border-border bg-surface-raised p-6">
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-b border-border pb-4 text-small">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-content-muted">{label}</dt>
              <dd className="m-0 min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="pt-4 break-words whitespace-pre-line">{email.text}</p>
        {mode === 'staff' && <p className="pt-4 text-content-muted">Open it in the dashboard</p>}
      </article>
      <p className="text-small text-content-muted">
        With made-up answers, as if someone had just sent the form. Nothing is sent.
      </p>
    </div>
  );
}

function Nothing({ children }: { children: string }) {
  return (
    <p className="rounded-md border border-border bg-surface-raised p-6 text-content-muted">
      {children}
    </p>
  );
}
