import { entryName, type CollectionManifest } from '@vespercms/core';
import { ButtonLink, Link, TextField, cx } from '@vespercms/ui';
import { useEffect, useMemo, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { useLoad } from '../app/load.ts';
import { hrefFor, navigate } from '../app/router.ts';
import { useKeepsHistory } from '../history/available.ts';
import { DeletedEntries } from '../history/DeletedList.tsx';
import { collectionIcon } from '../app/collection-icon.ts';
import { Screen } from '../app/Screen.tsx';
import { searchRowClass, searchRowFieldClass } from '../app/search-row.ts';
import { entryShownTo, mayCreateIn } from '../cloud/access.ts';
import { RowPeopleLine } from '../cloud/people.tsx';
import {
  ListChoices,
  RowState,
  RowStateLine,
  emptyText,
  useEntryRows,
  type Filter,
} from './entry-rows.tsx';

/**
 * A collection's entries, one screen at a time (spec §10.3): on a phone, and
 * in any window too narrow for panes. One stacked link per entry, with the
 * same words as the pane's rows (entry-rows.tsx): a table's columns left a
 * phone three words wide.
 */
export function EntryList({
  collection,
  deleted = false,
}: {
  collection: CollectionManifest;
  /** The deleted entries are listed in place of the ones there are. */
  deleted?: boolean;
}) {
  const { api, cloud } = useStudio();
  const [load] = useLoad(() => api.listEntries(collection.name), collection.name);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter | null>(null);
  const [sort, setSort] = useState<string | null>(null);
  // In the cloud, only the entries the member can edit (spec §7.5); viewers see all.
  const entries = useMemo(
    () => (load.state === 'ready' ? load.value.filter((e) => entryShownTo(cloud, e.path)) : []),
    [load, cloud],
  );
  const list = useEntryRows(collection, entries, { query, filter, sort });

  // A singleton has no list: open its one entry, or start it.
  const singleton = collection.presentation.singleton === true;
  const keepsHistory = useKeepsHistory() && collection.editable;
  useEffect(() => {
    if (!singleton || load.state !== 'ready') return;
    const [only] = load.value;
    if (only)
      navigate({ screen: 'edit', collection: collection.name, id: only.id }, { replace: true });
    else if (collection.editable)
      navigate({ screen: 'new', collection: collection.name }, { replace: true });
  }, [singleton, load, collection]);

  return (
    <Screen
      title={collection.label}
      icon={collectionIcon(collection)}
      afterglow={load.state === 'ready' && entries.length === 0}
    >
      {!collection.editable && (
        <p className="mb-6 max-w-2xl text-content-muted">
          {collection.label} can be read here but not edited.
        </p>
      )}
      {load.state === 'failed' && (
        <p role="alert" className="mb-6 text-danger">
          Couldn’t load {collection.label.toLowerCase()}: {load.message}
        </p>
      )}
      <div className={cx('mb-2', searchRowClass)}>
        <TextField
          label="Search"
          type="search"
          icon="search"
          value={query}
          onChange={setQuery}
          className={searchRowFieldClass}
        />
        {collection.editable && !singleton && mayCreateIn(cloud, collection) && (
          // The screen's one primary action.
          <ButtonLink
            variant="primary"
            icon="add"
            href={hrefFor({ screen: 'new', collection: collection.name })}
            className="sm:ml-auto"
          >
            New {entryName(collection)}
          </ButtonLink>
        )}
      </div>
      <div className="mb-4 flex flex-col gap-2">
        <ListChoices
          list={list}
          deleted={keepsHistory || deleted ? deleted : null}
          onSort={setSort}
          onFilter={(next) => {
            if (next === 'deleted') {
              navigate({ screen: 'deleted', collection: collection.name });
              return;
            }
            setFilter(next);
            if (deleted) navigate({ screen: 'list', collection: collection.name });
          }}
        />
      </div>
      {deleted ? (
        <DeletedEntries collection={collection} query={query} currentId={null} />
      ) : load.state === 'loading' || (load.state === 'ready' && !list.ready) ? (
        <p className="text-small text-content-muted">Loading…</p>
      ) : list.rows.length === 0 ? (
        <p className="border-t border-border pt-4 text-small text-content-muted">
          {load.state === 'ready' ? emptyText(collection, entries.length, list.filter) : ''}
        </p>
      ) : (
        <ul aria-label={collection.label} className="m-0 list-none border-t border-border p-0">
          {list.rows.map((row) => {
            const rest = [...row.fields, ...row.after].join(' · ');
            return (
              // Rows out of view aren't laid out: a list can hold hundreds.
              <li
                key={row.entry.id}
                className="border-b border-border [contain-intrinsic-size:auto_80px] [content-visibility:auto]"
              >
                <Link
                  variant="row"
                  href={hrefFor({ screen: 'edit', collection: collection.name, id: row.entry.id })}
                  className="py-3"
                >
                  <span className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 font-semibold">{row.title}</span>
                    <RowState state={row.state} />
                  </span>
                  {row.when && <span className="block text-small">{row.when}</span>}
                  {rest && <span className="block text-small text-content-muted">{rest}</span>}
                  <RowStateLine state={row.state} />
                  <RowPeopleLine row={row.people} className="mt-1 text-small" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="sr-only" role="status">
        {load.state === 'ready' && list.ready && !deleted
          ? `${String(list.rows.length)} of ${String(entries.length)} ${collection.label.toLowerCase()} shown.`
          : ''}
      </p>
    </Screen>
  );
}
