import type { CollectionManifest, RemovedEntry } from '@vespercms/core';
import { Button, cx } from '@vespercms/ui';
import { usePane } from '../app/pane-context.ts';
import { hrefFor } from '../app/router.ts';
import { plain } from '../screens/entry-rows.tsx';
import { useRemoved } from './removed.ts';
import { peopleWords, versionDay } from './words.ts';

/**
 * A collection's deleted entries, or the site's deleted forms, in place of
 * the list while Show says Deleted (DECISIONS.md, "History comes from git in every mode"). Each opens
 * as it was, to be read and brought back.
 */
export function DeletedList({
  removed: { entries, state, message, more },
  what,
  hrefOf,
  query = '',
  currentId,
}: {
  removed: Pick<ReturnType<typeof useRemoved>, 'state' | 'message' | 'more'> & {
    entries: readonly Pick<RemovedEntry, 'id' | 'path' | 'title' | 'at' | 'by'>[];
  };
  /** "events", as in "No events have been deleted." */
  what: string;
  hrefOf: (id: string) => string;
  query?: string;
  currentId: string | null;
}) {
  const pane = usePane();
  const needles = plain(query).split(/\s+/).filter(Boolean);
  const rows = entries.filter((entry) => {
    const words = plain(`${entry.title} ${entry.id}`);
    return needles.every((needle) => words.includes(needle));
  });
  const reading = state === 'idle' || state === 'reading';
  const inset = pane ? 'px-4' : '';
  return (
    <>
      {state === 'failed' && (
        <p role="alert" className={cx('py-3 text-small text-danger', inset)}>
          The deleted {what} couldn’t be read. {message}
        </p>
      )}
      {rows.length > 0 && (
        <ul
          aria-label={`Deleted ${what}`}
          className={cx('m-0 list-none p-0', !pane && 'border-t border-border')}
        >
          {rows.map((entry) => {
            const current = entry.id === currentId;
            return (
              <li key={`${entry.path}\n${entry.id}`}>
                <a
                  href={hrefOf(entry.id)}
                  aria-current={current ? 'page' : undefined}
                  className={cx(
                    'flex flex-col text-content no-underline',
                    pane ? 'px-6 py-2' : 'border-b border-border py-3',
                    current
                      ? 'bg-accent-subtle hover:bg-accent-subtle-hover'
                      : 'hover:bg-surface-sunken',
                    'outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus focus-visible:outline-solid',
                  )}
                >
                  <span className={cx('font-semibold', pane && 'truncate text-small')}>
                    {entry.title}
                  </span>
                  <span
                    className={cx(
                      'text-content-muted',
                      pane ? 'truncate text-caption' : 'text-small',
                    )}
                  >
                    {[`Deleted ${versionDay(entry.at)}`, peopleWords(entry.by)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <p
        role="status"
        className={cx('py-2 text-small text-content-muted empty:hidden', pane && 'px-6')}
      >
        {reading
          ? rows.length === 0
            ? 'Looking through the site’s history…'
            : ''
          : rows.length > 0 || state === 'failed'
            ? ''
            : entries.length > 0
              ? 'Nothing matches.'
              : more
                ? 'Nothing was deleted lately.'
                : `No ${what} have been deleted.`}
      </p>
      {more && (
        <div className={cx('py-2', inset)}>
          <Button isPending={reading} onPress={more}>
            Look further back
          </Button>
        </div>
      )}
    </>
  );
}

/** The same for a collection. */
export function DeletedEntries({
  collection,
  query,
  currentId,
}: {
  collection: CollectionManifest;
  query: string;
  currentId: string | null;
}) {
  const removed = useRemoved(collection.name);
  return (
    <DeletedList
      removed={removed}
      what={collection.label.toLowerCase()}
      hrefOf={(id) => hrefFor({ screen: 'deleted', collection: collection.name, id })}
      query={query}
      currentId={currentId}
    />
  );
}
