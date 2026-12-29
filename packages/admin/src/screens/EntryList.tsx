import {
  decodeValue,
  humanize,
  type CollectionManifest,
  type EntrySummary,
  type FieldModel,
} from '@vespercms/core';
import { ButtonLink, Link, Select, Table, TextField, type TableColumn } from '@vespercms/ui';
import { useEffect, useMemo, useState } from 'react';
import type { SortDescriptor } from 'react-aria-components';
import { useStudio } from '../app/context.tsx';
import { entryShownTo, mayCreateIn } from '../cloud/access.ts';
import { formatRelative } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { hrefFor, navigate } from '../app/router.ts';
import { collectionIcon } from '../app/collection-icon.ts';
import { Screen } from '../app/Screen.tsx';
import { useDrafts } from '../cloud/editor.tsx';
import { RowPeopleLine, useRowPeople, type RowPeople } from '../cloud/people.tsx';
import { hasUpcoming, rowData, siteZone } from '../schedule/times.ts';
import { StateWords, entryState, isNewInDraft, kindText, type EntryState } from './status.tsx';

type Filter = 'all' | 'drafts' | 'attention' | 'scheduled';

/**
 * A collection's entries (spec §10.3): one row per entry with its title,
 * the collection's list fields, when it was edited, and its status in
 * words. One search box and one status filter; sort by column header.
 */
export function EntryList({ collection }: { collection: CollectionManifest }) {
  const { api, cloud, manifest } = useStudio();
  const { zone } = siteZone(manifest);
  const { drafts } = useDrafts();
  const people = useRowPeople();
  const [load] = useLoad(() => api.listEntries(collection.name), collection.name);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<SortDescriptor>(() => defaultSort(collection));
  // In the cloud, only the entries the member can edit (spec §7.5); viewers see all.
  const entries = useMemo(
    () => (load.state === 'ready' ? load.value.filter((e) => entryShownTo(cloud, e.path)) : []),
    [load, cloud],
  );

  // A singleton has no list: open its one entry, or start it.
  const singleton = collection.presentation.singleton === true;
  useEffect(() => {
    if (!singleton || load.state !== 'ready') return;
    const [only] = load.value;
    if (only)
      navigate({ screen: 'edit', collection: collection.name, id: only.id }, { replace: true });
    else if (collection.editable)
      navigate({ screen: 'new', collection: collection.name }, { replace: true });
  }, [singleton, load, collection]);

  const listKeys = (collection.presentation.listFields ?? []).filter((key) => !TITLE_KEYS.has(key));
  const columns: TableColumn[] = [
    { id: 'title', label: 'Title', isRowHeader: true, allowsSorting: true },
    ...listKeys.map((key) => ({
      id: `field:${key}`,
      label: labelFor(collection, key),
      allowsSorting: true,
    })),
    { id: 'updatedAt', label: 'Edited', allowsSorting: true },
    { id: 'status', label: 'Status' },
  ];

  const needsAttention = entries.some((e) => e.status !== 'editable');
  const hasDrafts = entries.some((e) => e.draft);
  const hasScheduled = entries.some((e) => hasUpcoming(e.schedule));
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const shown = entries.filter(
      (entry) =>
        (needle === '' ||
          entry.title.toLowerCase().includes(needle) ||
          entry.id.toLowerCase().includes(needle)) &&
        (filter === 'all' ||
          (filter === 'drafts' && entry.draft === true) ||
          (filter === 'attention' && entry.status !== 'editable') ||
          (filter === 'scheduled' && hasUpcoming(entry.schedule))),
    );
    return [...shown].sort(compareBy(sort, collection));
  }, [entries, query, filter, sort, collection]);
  const stateOf = (entry: EntrySummary) =>
    entryState(
      collection,
      {
        draft: entry.draft === true,
        times: rowData(collection.presentation.schedule, entry.schedule),
        newDraft: isNewInDraft(drafts, entry.path),
      },
      { zone, cloud: Boolean(cloud) },
    );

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
          Couldn’t load entries: {load.message}
        </p>
      )}
      <div className="mb-6 flex flex-wrap items-end gap-4">
        <TextField
          label="Search"
          type="search"
          icon="search"
          value={query}
          onChange={setQuery}
          className="w-full max-w-xs"
        />
        {(hasDrafts || needsAttention || hasScheduled) && (
          <Select
            label="Show"
            value={filter}
            onChange={(value) => {
              setFilter((value ?? 'all') as Filter);
            }}
            options={[
              { value: 'all', label: 'All entries' },
              ...(hasDrafts ? [{ value: 'drafts', label: 'Drafts' }] : []),
              ...(needsAttention ? [{ value: 'attention', label: 'Needs a developer' }] : []),
              ...(hasScheduled ? [{ value: 'scheduled', label: 'Scheduled' }] : []),
            ]}
            className="w-48"
          />
        )}
        {filter === 'scheduled' && (
          <Link href={hrefFor({ screen: 'scheduled' })} className="mb-2">
            Everything scheduled on the site
          </Link>
        )}
        {collection.editable && !singleton && mayCreateIn(cloud, collection) && (
          // The screen's one primary action.
          <ButtonLink
            variant="primary"
            icon="add"
            href={hrefFor({ screen: 'new', collection: collection.name })}
            className="ml-auto"
          >
            New entry
          </ButtonLink>
        )}
      </div>
      {load.state === 'loading' ? (
        <p className="text-small text-content-muted">Loading entries…</p>
      ) : (
        <Table
          label={collection.label}
          columns={columns}
          rows={rows}
          sort={sort}
          onSortChange={setSort}
          rowHref={(entry) =>
            hrefFor({ screen: 'edit', collection: collection.name, id: entry.id })
          }
          emptyState={entries.length === 0 ? 'No entries yet.' : 'No entries match.'}
          renderCell={(entry, column) => (
            <Cell
              entry={entry}
              column={column}
              state={stateOf(entry)}
              collection={collection}
              people={people.get(entry.path)}
            />
          )}
        />
      )}
      <p className="sr-only" role="status">
        {load.state === 'ready'
          ? `${String(rows.length)} of ${String(entries.length)} entries shown.`
          : ''}
      </p>
    </Screen>
  );
}

export const TITLE_KEYS = new Set(['title', 'name', 'heading', 'label']);

function Cell({
  entry,
  column,
  state,
  collection,
  people,
}: {
  entry: EntrySummary;
  column: string;
  state: EntryState | null;
  collection: CollectionManifest;
  people: RowPeople | undefined;
}) {
  if (column === 'title') {
    return (
      <span className="font-semibold text-content">
        {entry.title}
        {entry.title !== entry.id && (
          <span className="block font-mono text-caption font-normal text-content-muted">
            {entry.id}
          </span>
        )}
        <RowPeopleLine row={people} className="mt-1 text-small font-normal" />
      </span>
    );
  }
  if (column === 'updatedAt') {
    return (
      <span className="text-content-muted">
        {entry.updatedAt ? formatRelative(entry.updatedAt) : ''}
      </span>
    );
  }
  if (column === 'status') {
    const kind = kindText(entry.status);
    return (
      <span className="text-content-muted">
        <StateWords state={state} />
        {state && kind ? ' · ' : ''}
        {kind}
      </span>
    );
  }
  const key = column.slice('field:'.length);
  return <span>{formatListValue(entry.fields[key], listField(collection, key))}</span>;
}

/** A top-level field by its key, for a list column. */
export function listField(collection: CollectionManifest, key: string): FieldModel | undefined {
  return collection.fields?.find((f) => f.path.length === 1 && f.path[0] === key);
}

/**
 * A list field's value as short text. Dates at midnight UTC are calendar
 * dates. A select's value is shown by its label, given the field.
 */
export function formatListValue(encoded: unknown, field?: FieldModel): string {
  const value = decodeValue(encoded);
  if (value instanceof Date) {
    const dateOnly = value.getUTCHours() === 0 && value.getUTCMinutes() === 0;
    return value.toLocaleDateString(undefined, {
      dateStyle: 'medium',
      ...(dateOnly ? { timeZone: 'UTC' } : {}),
    } as Intl.DateTimeFormatOptions);
  }
  if (Array.isArray(value)) {
    const item = field?.kind === 'array' ? field.children?.[0] : undefined;
    return value.map((v) => formatListValue(v, item)).join(', ');
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return '…';
  const option = field?.constraints?.options?.find((o) => o.value === value);
  return option ? option.label : String(value);
}

export function labelFor(collection: CollectionManifest, key: string): string {
  return listField(collection, key)?.label ?? humanize(key);
}

export function defaultSort(collection: CollectionManifest): SortDescriptor {
  // A collection in a set order is listed in that order.
  const { orderBy, listSort } = collection.presentation;
  if (orderBy) return { column: `field:${orderBy}`, direction: 'ascending' };
  // The site's own choice, from vesper.config.ts's listSort.
  if (listSort)
    return {
      column: listSort.field === 'title' ? 'title' : `field:${listSort.field}`,
      direction: listSort.direction,
    };
  const dateKey = (collection.presentation.listFields ?? []).find((key) =>
    collection.fields?.some((f) => f.path[0] === key && f.path.length === 1 && f.kind === 'date'),
  );
  return dateKey
    ? { column: `field:${dateKey}`, direction: 'descending' }
    : { column: 'title', direction: 'ascending' };
}

function sortValue(
  entry: EntrySummary,
  column: string,
  collection?: CollectionManifest,
): string | number {
  if (column === 'title') return entry.title.toLowerCase();
  if (column === 'updatedAt') return entry.updatedAt ?? '';
  const key = column.slice('field:'.length);
  const value = decodeValue(entry.fields[key]);
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  // Selects sort by the label the column shows.
  const field = collection ? listField(collection, key) : undefined;
  return formatListValue(entry.fields[key], field).toLowerCase();
}

export function compareBy(sort: SortDescriptor, collection?: CollectionManifest) {
  const column = String(sort.column);
  const direction = sort.direction === 'descending' ? -1 : 1;
  return (a: EntrySummary, b: EntrySummary) => {
    const x = sortValue(a, column, collection);
    const y = sortValue(b, column, collection);
    if (x === y) return a.title.localeCompare(b.title);
    // Entries without the value come last either way, as an ordered collection's do.
    if (x === '') return 1;
    if (y === '') return -1;
    return (x < y ? -1 : 1) * direction;
  };
}
