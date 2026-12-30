import { deepEqual } from '@vespercms/core';
import { Button, cx } from '@vespercms/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { formatCount } from '../app/format.ts';
import { PaneContext, type PaneInfo } from '../app/pane-context.ts';
import { PaneFrame, Screen } from '../app/Screen.tsx';
import { formStateOf } from '../editor/reconcile.ts';
import { FORMS } from '../forms/access.ts';
import { changeWords, formChangeWords, peopleWords, versionTime } from './words.ts';
import {
  HISTORY_FROM,
  closeHistory,
  sameSubject,
  showVersion,
  useHistory,
  type AnyVersion,
  type Subject,
} from './store.ts';

/** Back to where History was opened from: the entry's "…" menu, once it's in view again. */
function close(): void {
  closeHistory();
  setTimeout(() => {
    document.querySelector<HTMLElement>(HISTORY_FROM)?.focus({ preventScroll: true });
  }, 0);
}

/**
 * An entry's versions, newest first, beside the entry (DECISIONS.md,
 * "History comes from git in every mode"). Each is a publish: when, who and
 * what changed. Choosing one shows it in the entry's own form, read only,
 * and focus stays here, so people can go from version to version. With no
 * room for the two, it's the screen, and a chosen version takes its place.
 */
export function HistoryPane({
  subject,
  wide,
  beside,
}: {
  subject: Subject;
  /** The studio is panes. */
  wide: boolean;
  /** The entry shows beside it. */
  beside: boolean;
}) {
  const { api, cloud, collection: find } = useStudio();
  const isForm = subject.collection === FORMS;
  const collection = isForm ? undefined : find(subject.collection);
  const shown = useHistory((state) => state.shown);
  const now = useHistory((state) => (sameSubject(state.now, subject) ? state.now : null));
  const heading = useRef<HTMLHeadingElement>(null);
  const [list, setList] = useState<{ versions: AnyVersion[]; next?: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [older, setOlder] = useState(false);

  // Read again when the entry's published words may be others: a publish, a discard, someone else's.
  const settled = now && !now.unpublished ? now.version : null;
  const [read, setRead] = useState(settled);
  if (settled !== null && settled !== read) setRead(settled);
  const { history } = api;
  const { collection: name, id } = subject;
  useEffect(() => {
    if (!history) return;
    let live = true;
    (isForm ? history.formVersions(id) : history.versions(name, id)).then(
      (value) => {
        if (!live) return;
        setList(value);
        setFailed(null);
      },
      (error: unknown) => {
        if (live) setFailed(error instanceof Error ? error.message : String(error));
      },
    );
    return () => {
      live = false;
    };
  }, [history, isForm, name, id, read]);
  const more = async () => {
    if (!history || !list?.next || older) return;
    setOlder(true);
    try {
      const page = await (isForm
        ? history.formVersions(id, list.next)
        : history.versions(name, id, list.next));
      setList({
        versions: [...list.versions, ...page.versions],
        ...(page.next ? { next: page.next } : {}),
      });
      setFailed(null);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setOlder(false);
    }
  };

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  const versions = useMemo(() => list?.versions ?? [], [list]);
  const latest = versions[0];
  // On this computer the file can be ahead of git: saved, and in no version yet.
  const ahead =
    now?.unpublished ??
    (latest &&
    now &&
    !cloud &&
    !api.publishesOnSave() &&
    !deepEqual('file' in latest ? latest.file : formStateOf(latest.entry), now.saved)
      ? { word: 'Saved', rest: 'On this computer, not in a version yet' }
      : null);
  const rows = versions.map((version, index) => ({
    key: version.commit,
    // The newest is the entry as it is now, unless something newer hasn't gone out.
    version: index === 0 && !ahead ? null : version,
    title: versionTime(version.at),
    who: [
      peopleWords(version.by),
      index === 0 ? (now?.live ? 'On the site now' : 'Latest version') : '',
    ]
      .filter(Boolean)
      .join(' · '),
    what:
      'file' in version
        ? formChangeWords(version)
        : collection
          ? changeWords(collection, version)
          : '',
  }));
  const count = list?.next
    ? `Latest ${String(versions.length)}`
    : formatCount(versions.length, 'version', 'versions');

  const row = (key: string, version: AnyVersion | null, title: string, lines: string[]) => {
    const current = (shown?.commit ?? null) === (version?.commit ?? null);
    return (
      <li key={key}>
        <button
          type="button"
          // One screen at a time nothing is beside the list, so no row is the one being looked at.
          aria-current={(beside && current) || undefined}
          onClick={() => {
            if (version === null && !beside) close();
            else showVersion(version);
          }}
          className={cx(
            'flex w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left text-content',
            beside && current
              ? 'bg-accent-subtle hover:bg-accent-subtle-hover'
              : 'hover:bg-surface-sunken',
            'outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus focus-visible:outline-solid',
          )}
        >
          <span className="text-small font-semibold">{title}</span>
          {lines.filter(Boolean).map((line) => (
            <span key={line} className="text-caption text-content-muted">
              {line}
            </span>
          ))}
        </button>
      </li>
    );
  };

  const content = (
    <>
      {failed !== null && (
        <p role="alert" className="px-4 py-3 text-small text-danger">
          The history couldn’t be read. {failed}
        </p>
      )}
      {!list && failed === null && (
        <p role="status" className="px-4 py-3 text-small text-content-muted">
          Reading earlier versions…
        </p>
      )}
      {list && versions.length === 0 && !ahead && (
        <p className="px-4 py-3 text-small text-content-muted">
          Nothing yet. The first version is made when this is published.
        </p>
      )}
      {list && (
        <ul aria-label="Versions" className="m-0 list-none p-0">
          {ahead && row('now', null, ahead.word, [ahead.rest])}
          {rows.map((one) => row(one.key, one.version, one.title, [one.who, one.what]))}
        </ul>
      )}
      {list?.next && (
        <div className="px-4 py-3">
          <Button isPending={older} onPress={() => void more()}>
            Show older versions
          </Button>
        </div>
      )}
      <p role="status" className="sr-only">
        {shown && beside ? `Showing the version of ${versionTime(shown.at)}.` : ''}
      </p>
    </>
  );

  if (!wide)
    return (
      <PaneContext.Provider value={null}>
        <Screen
          title="History"
          headingRef={heading}
          bar={
            <div className="flex min-w-0 flex-1 items-center">
              <Button variant="quiet" icon="back" className="-ml-3 min-w-0" onPress={close}>
                <span className="truncate">
                  {now?.title ?? (isForm ? 'Back to the form' : 'Back to the entry')}
                </span>
              </Button>
            </div>
          }
        >
          <div className="-mx-4 border-t border-border">{content}</div>
        </Screen>
      </PaneContext.Provider>
    );
  const pane: PaneInfo = {
    landmark: beside ? 'region' : 'main',
    level: beside ? 2 : 1,
    focusTarget: false,
    width: 'list',
    onClose: close,
  };
  return (
    <div
      data-pane="history"
      className={cx('flex min-h-0 flex-col', beside ? 'w-88 shrink-0' : 'min-w-0 flex-1')}
    >
      <PaneContext.Provider value={pane}>
        <PaneFrame
          title="History"
          headingRef={heading}
          actions={
            list && (
              <span className="shrink-0 text-small text-content-muted tabular-nums">{count}</span>
            )
          }
        >
          {content}
        </PaneFrame>
      </PaneContext.Provider>
    </div>
  );
}
