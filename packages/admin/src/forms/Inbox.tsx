import {
  SUBMISSIONS_PAGE,
  type CloudSubmission,
  type SubmissionStatus,
  type SubmissionsResponse,
} from '@vespercms/core';
import { SUBMISSION_STATUS_WORDS } from '@vespercms/core/forms';
import { Button, Checkbox, Dialog, Menu, TextField, cx } from '@vespercms/ui';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../app/api.ts';
import { formatCount } from '../app/format.ts';
import { hrefFor, navigate } from '../app/router.ts';
import type { InboxView, SubmissionsStore } from '../cloud/submissions.ts';
import { summaryOf, useInboxView, useSubmissions } from './inbox-list.ts';
import { shortTime } from './times.ts';

/*
 * What people sent with one form (DECISIONS.md, "Submissions in the
 * studio"): newest first, the ones still to handle unless another list is
 * chosen, with a search over every answer. Ticking some puts what can be
 * done with them in Show's place, so the rows stay where they are.
 */

const SHOW: readonly InboxView['status'][] = ['new', 'handled', 'spam', 'all'];
const showWords = (status: InboxView['status']) =>
  status === 'all' ? 'All' : SUBMISSION_STATUS_WORDS[status];

export function Inbox({
  form,
  current,
  problem = null,
}: {
  form: string;
  /** The submission open beside the list, or null. */
  current: string | null;
  /** Why the last thing asked of the whole list failed (its export). */
  problem?: string | null;
}) {
  const { store } = useSubmissions();
  return store ? <List store={store} form={form} current={current} problem={problem} /> : null;
}

type Shown =
  { value: SubmissionsResponse; view: InboxView } | { failed: string; missing: boolean } | null;

/** The list as its view asks for it, read again after each change and when more arrive. */
function useList(store: SubmissionsStore, form: string, view: InboxView, pages: number): Shown {
  const { snapshot } = useSubmissions();
  const [shown, setShown] = useState<Shown>(null);
  const counted = snapshot.forms?.find((one) => one.name === form);
  // One more, or one fewer, since the last look: someone sent one, or handled one elsewhere.
  const seen = `${String(counted?.total)}:${String(counted?.new)}`;
  // The counts come first, so the list isn't read once before them and again after.
  const ready = snapshot.forms !== null || snapshot.failed !== null;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    store.list(form, view, pages).then(
      (value) => {
        if (live) setShown({ value, view });
      },
      (error: unknown) => {
        if (!live) return;
        const failed = error instanceof Error ? error.message : String(error);
        const missing = error instanceof ApiError && error.status === 404;
        // What's on screen stays through a moment offline.
        setShown((now) => (now && 'value' in now && !missing ? now : { failed, missing }));
      },
    );
    return () => {
      live = false;
    };
  }, [store, form, view, pages, snapshot.changes, seen, ready]);
  return shown;
}

function List({
  store,
  form,
  current,
  problem,
}: {
  store: SubmissionsStore;
  form: string;
  current: string | null;
  problem: string | null;
}) {
  const view = useInboxView(store, form);
  const [typed, setTyped] = useState(view.search);
  const [pages, setPages] = useState(1);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState('');
  const tools = useRef<HTMLDivElement>(null);
  const shown = useList(store, form, view, pages);

  // Searches a moment after typing stops: each search is a request.
  useEffect(() => {
    if (typed === view.search) return;
    const timer = setTimeout(() => {
      setPages(1);
      setPicked(new Set());
      store.setView(form, { search: typed });
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [typed, view.search, store, form]);

  if (!shown) return <p className="py-3 text-content-muted">Loading the submissions…</p>;
  if ('failed' in shown) {
    return (
      <p className="py-3 text-content-muted" role={shown.missing ? undefined : 'alert'}>
        {shown.missing
          ? 'Nothing to show. A new form’s submissions show here once the site has been rebuilt with it.'
          : shown.failed}
      </p>
    );
  }

  const { value } = shown;
  const { items, counts, total } = value;
  const everything = counts.new + counts.handled + counts.spam;
  // Ones that left the list since they were ticked aren't acted on.
  const chosen = items.filter((item) => picked.has(item.id));
  const all = (status: SubmissionStatus) => chosen.every((item) => item.status === status);

  const act = async (
    work: (ids: string[]) => Promise<number>,
    words: (count: string) => string,
  ): Promise<void> => {
    setBusy(true);
    setFailed(null);
    setDone('');
    try {
      const gone = chosen.map((item) => item.id);
      const count = await work(gone);
      setPicked(new Set());
      setDone(words(formatCount(count, 'submission', 'submissions')));
      // The buttons leave with the choice, so focus goes to what takes their place.
      setTimeout(() => {
        if (document.activeElement === document.body)
          tools.current?.querySelector<HTMLElement>('input')?.focus();
      }, 0);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const mark = (status: SubmissionStatus, words: string) =>
    void act(
      (ids) => store.mark(form, ids, status),
      (count) => `${count} marked ${words}.`,
    );
  const remove = () => {
    setDeleting(false);
    const open = current !== null && chosen.some((item) => item.id === current);
    void act(
      (ids) => store.remove(form, ids),
      (count) => `${count} deleted.`,
    ).then(() => {
      if (open) navigate({ screen: 'form', name: form }, { replace: true });
    });
  };

  const empty =
    view.search.trim() !== ''
      ? `Nothing matches “${view.search.trim()}”.`
      : everything === 0
        ? 'Submissions show here as people send them.'
        : view.status === 'new'
          ? 'Nothing new. You’re caught up.'
          : 'No submissions here.';

  return (
    <div className="flex flex-col gap-3">
      <div ref={tools} className="flex flex-col gap-2">
        <TextField
          label="Search answers"
          type="search"
          icon="search"
          value={typed}
          onChange={setTyped}
        />
        {chosen.length > 0 ? (
          <div className="flex min-h-10 flex-wrap items-center gap-2">
            <span className="mr-auto font-semibold">{String(chosen.length)} chosen</span>
            <Button
              isDisabled={busy}
              onPress={() => {
                if (all('handled')) mark('new', 'new');
                else mark('handled', 'handled');
              }}
            >
              {all('handled') ? 'Mark new' : 'Mark handled'}
            </Button>
            <Button
              variant="quiet"
              isDisabled={busy}
              onPress={() => {
                if (all('spam')) mark('new', 'as not spam');
                else mark('spam', 'as spam');
              }}
            >
              {all('spam') ? 'Not spam' : 'Spam'}
            </Button>
            <Button
              variant="quiet"
              className="text-danger"
              isDisabled={busy}
              onPress={() => {
                setDeleting(true);
              }}
            >
              Delete…
            </Button>
          </div>
        ) : (
          <div className="-ml-3">
            <Menu
              label="Show"
              triggerText={`Show: ${showWords(view.status)}`}
              choice={{
                title: 'Show',
                options: SHOW.map((status) => ({
                  id: status,
                  label: `${showWords(status)} (${String(
                    status === 'all' ? everything : counts[status],
                  )})`,
                })),
                selected: view.status,
                onChange: (id) => {
                  setPages(1);
                  store.setView(form, { status: id as InboxView['status'] });
                },
              }}
              items={[]}
              onAction={() => undefined}
            />
          </div>
        )}
      </div>
      {(failed ?? problem) && (
        <p role="alert" className="text-small text-danger">
          {failed ?? problem}
        </p>
      )}
      {value.paused && <p>This form is paused: it isn’t taking submissions.</p>}
      {items.length === 0 ? (
        <p className="border-t border-border py-6 text-content-muted">{empty}</p>
      ) : (
        <ul aria-label="Submissions" className="-mx-3 border-t border-border">
          {items.map((item) => (
            <Row
              key={item.id}
              item={item}
              list={value}
              withStatus={shown.view.status === 'all'}
              isCurrent={item.id === current}
              isPicked={picked.has(item.id)}
              onPick={(on) => {
                setDone('');
                setPicked((now) => {
                  const next = new Set(now);
                  if (on) next.add(item.id);
                  else next.delete(item.id);
                  return next;
                });
              }}
            />
          ))}
        </ul>
      )}
      {total > items.length && (
        <Button
          className="self-start"
          onPress={() => {
            setPages(Math.ceil(items.length / SUBMISSIONS_PAGE) + 1);
          }}
        >
          Show more
        </Button>
      )}
      <p className="sr-only" role="status">
        {chosen.length > 0
          ? `${String(chosen.length)} chosen`
          : done ||
            (view.search.trim() === ''
              ? ''
              : `${formatCount(total, 'submission', 'submissions')} found.`)}
      </p>
      <DeleteDialog
        count={chosen.length}
        isOpen={deleting}
        onKeep={() => {
          setDeleting(false);
        }}
        onDelete={remove}
      />
    </div>
  );
}

function Row({
  item,
  list,
  withStatus,
  isCurrent,
  isPicked,
  onPick,
}: {
  item: CloudSubmission;
  list: SubmissionsResponse;
  withStatus: boolean;
  isCurrent: boolean;
  isPicked: boolean;
  onPick: (picked: boolean) => void;
}) {
  const { name, excerpt } = summaryOf(list.form, item);
  return (
    <li
      className={cx(
        'flex items-start border-b border-border',
        isCurrent
          ? 'bg-accent-subtle hover:bg-accent-subtle-hover'
          : 'has-[a:hover]:bg-surface-sunken',
      )}
    >
      <Checkbox isSelected={isPicked} onChange={onPick} className="shrink-0 py-3 pr-1 pl-3">
        <span className="sr-only">Choose {name}</span>
      </Checkbox>
      <a
        href={hrefFor({ screen: 'submission', form: list.form.name, id: item.id })}
        aria-current={isCurrent ? 'page' : undefined}
        className={cx(
          'flex min-w-0 flex-1 flex-col py-3 pr-3 pl-1 text-content no-underline',
          'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus',
        )}
      >
        <span className="flex items-baseline gap-3">
          <span className={cx('min-w-0 flex-1 truncate', item.status === 'new' && 'font-semibold')}>
            {name}
          </span>
          <span className="shrink-0 text-small text-content-muted">
            <span className="sr-only">, </span>
            {shortTime(item.createdAt)}
          </span>
        </span>
        {(withStatus || excerpt) && (
          <span className="truncate text-small text-content-muted">
            <span className="sr-only">, </span>
            {withStatus && (
              <span className="font-semibold">{SUBMISSION_STATUS_WORDS[item.status]}</span>
            )}
            {withStatus && excerpt ? ' · ' : ''}
            {excerpt}
          </span>
        )}
      </a>
    </li>
  );
}

/** Deleting can't be undone, so it asks, whether for one or for many. */
export function DeleteDialog({
  count,
  isOpen,
  onKeep,
  onDelete,
}: {
  count: number;
  isOpen: boolean;
  onKeep: () => void;
  onDelete: () => void;
}) {
  const one = count === 1;
  return (
    <Dialog
      title={one ? 'Delete this submission?' : `Delete ${String(count)} submissions?`}
      role="alertdialog"
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onKeep();
      }}
    >
      <p className="mb-6">Once deleted, {one ? 'it' : 'they'} can’t be brought back.</p>
      <div className="flex flex-wrap justify-end gap-3">
        <Button onPress={onKeep}>Keep</Button>
        <Button variant="danger" onPress={onDelete}>
          Delete for good
        </Button>
      </div>
    </Dialog>
  );
}
