import type {
  CloudSubmission,
  SubmissionDelivery,
  SubmissionResponse,
  SubmissionStatus,
} from '@vespercms/core';
import { answerRows, type AnswerRow } from '@vespercms/core/forms';
import { Button, InlineStatus, Link, Menu } from '@vespercms/ui';
import { useEffect, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { usePane } from '../app/pane-context.ts';
import { hrefFor, navigate } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import type { SubmissionsStore } from '../cloud/submissions.ts';
import { DeleteDialog } from './Inbox.tsx';
import { summaryOf, useSubmissions } from './inbox-list.ts';
import { longDay, longTime } from './times.ts';

/*
 * One submission, to read and handle (DECISIONS.md, "Submissions in the
 * studio"): every answer, where it went, and how long it's kept. It opens
 * beside its form's list, or as a screen of its own on a phone.
 */

export function Submission({ form, id }: { form: string; id: string }) {
  const { store } = useSubmissions();
  return store ? <Reader store={store} form={form} id={id} /> : null;
}

type Read = { value: SubmissionResponse } | { failed: string } | null;

function Reader({ store, form, id }: { store: SubmissionsStore; form: string; id: string }) {
  const { cloud } = useStudio();
  const { snapshot } = useSubmissions();
  const pane = usePane();
  const [read, setRead] = useState<Read>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    store.read(form, id).then(
      (value) => {
        if (live) setRead({ value });
      },
      (error: unknown) => {
        if (live) setRead({ failed: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      live = false;
    };
  }, [store, form, id, snapshot.changes]);

  const back = !pane && (
    <Link
      icon="back"
      href={hrefFor({ screen: 'form', name: form })}
      className="self-start text-small"
    >
      Submissions
    </Link>
  );
  if (!read) {
    return (
      <Screen title="Submission" bar={back || undefined}>
        <p className="text-content-muted">Opening it…</p>
      </Screen>
    );
  }
  if ('failed' in read) {
    return (
      <Screen title="Couldn’t open this submission" bar={back || undefined}>
        <p className="mb-4">{read.failed}</p>
        <Link icon="back" href={hrefFor({ screen: 'form', name: form })}>
          Submissions
        </Link>
      </Screen>
    );
  }

  const { value } = read;
  const { submission } = value;
  const { name } = summaryOf(value.form, submission);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      return true;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const mark = (status: SubmissionStatus) => void run(() => store.mark(form, [id], status));
  const remove = async () => {
    setDeleting(false);
    if (await run(() => store.remove(form, [id])))
      navigate({ screen: 'form', name: form }, { replace: true });
  };
  const isNew = submission.status === 'new';

  const bar = (
    <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
      <div className="flex min-w-0 flex-1 flex-col">
        {back || <span className="truncate font-semibold text-content">{name}</span>}
        <InlineStatus busy={busy} className="h-5 min-w-0">
          <span className="min-w-0 truncate">{stateWords(submission, cloud?.user.id)}</span>
        </InlineStatus>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant={isNew ? 'primary' : 'secondary'}
          // Never `isPending`: React Aria then announces the button by its id, and deleting the
          // submission takes the button away while that announcement is still on the page.
          onPress={() => {
            if (!busy) mark(isNew ? 'handled' : 'new');
          }}
        >
          {isNew ? 'Mark handled' : submission.status === 'spam' ? 'Not spam' : 'Mark new'}
        </Button>
        <Menu
          label={`More actions for ${name}`}
          items={[
            ...(submission.status === 'spam' ? [] : [{ id: 'spam', label: 'Mark as spam' }]),
            { id: 'delete', label: 'Delete…', icon: 'delete' as const, isDanger: true },
          ]}
          onAction={(action) => {
            if (action === 'spam') mark('spam');
            else setDeleting(true);
          }}
        />
      </div>
    </div>
  );

  return (
    <Screen title={name} hideTitle={pane !== null} bar={bar} column>
      <div className="mx-auto flex max-w-editor flex-col gap-6">
        {problem && (
          <p role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
            Nothing changed. {problem}
          </p>
        )}
        <p className="text-content-muted">Sent {longTime(submission.createdAt)}</p>
        <dl className="flex flex-col gap-6">
          {answerRows(value.form, submission.values).map((row) => (
            <div key={row.name}>
              <dt className="text-label">
                {row.label}
                {row.noLongerAsked && (
                  <span className="font-normal text-content-muted"> · No longer asked</span>
                )}
              </dt>
              <dd className="m-0 mt-1 wrap-anywhere whitespace-pre-line">
                <Answer row={row} />
              </dd>
            </div>
          ))}
        </dl>
        <section className="flex flex-col gap-2 border-t border-border pt-6">
          <h2 className="m-0 text-heading-3 text-content">Where it went</h2>
          <p>{routeWords(value)}</p>
          {value.deliveries.length > 0 && (
            <ul className="flex flex-col gap-2">
              {value.deliveries.map((delivery) => (
                <Delivery key={`${delivery.kind}:${delivery.to}`} delivery={delivery} />
              ))}
            </ul>
          )}
        </section>
        <p className="text-small text-content-muted">
          {submission.expiresAt
            ? `Kept until ${longDay(submission.expiresAt)}.`
            : 'Kept until someone deletes it.'}
        </p>
      </div>
      <DeleteDialog
        count={1}
        isOpen={deleting}
        onKeep={() => {
          setDeleting(false);
        }}
        onDelete={() => void remove()}
      />
    </Screen>
  );
}

/** "New", "Spam", "Handled by you, today, 9:42 AM". */
function stateWords(submission: CloudSubmission, me: string | undefined): string {
  if (submission.status === 'new') return 'New';
  if (submission.status === 'spam') return 'Spam';
  const by = submission.handledBy;
  const at = submission.handledAt ? longTime(submission.handledAt) : '';
  const who = by ? ` by ${by.id === me ? 'you' : by.name}` : '';
  return `Handled${who}${at ? `, ${at}` : ''}`;
}

function Answer({ row }: { row: AnswerRow }) {
  // A long run of text isn't an address or a number, whatever the question was.
  if (row.kind === 'email' && !/\s/.test(row.answer))
    return <Link href={`mailto:${encodeURIComponent(row.answer)}`}>{row.answer}</Link>;
  const digits = row.answer.replace(/[^\d+]/g, '');
  if (row.kind === 'phone' && digits.length >= 3)
    return <Link href={`tel:${digits}`}>{row.answer}</Link>;
  return row.answer;
}

/** Which of the form's rules caught it, or why nobody was told. */
function routeWords({ submission, rules, deliveries }: SubmissionResponse): string {
  if (rules.length > 0) return rules.join(' ');
  if (submission.spam === 'spam' && deliveries.length === 0)
    return 'The spam check caught it, so nobody was notified.';
  if (deliveries.length === 0) return 'No email was sent for it.';
  return 'No rule matched, so it went to whoever the form notifies.';
}

const DELIVERY_WORDS = { queued: 'Waiting to be sent', sent: 'Sent', failed: 'Not sent' } as const;

function Delivery({ delivery }: { delivery: SubmissionDelivery }) {
  const failed = delivery.status === 'failed';
  return (
    <li>
      {delivery.kind === 'notification' ? 'Notification' : 'Confirmation'} to {delivery.to}:{' '}
      <span className={failed ? 'font-semibold text-danger' : undefined}>
        {DELIVERY_WORDS[delivery.status]}
      </span>
      {delivery.error && delivery.status !== 'sent' && (
        <span className="block text-small text-content-muted">{delivery.error}</span>
      )}
    </li>
  );
}
