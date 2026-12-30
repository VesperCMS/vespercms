import {
  dateOf,
  decodeValue,
  entryName,
  humanize,
  wallTime,
  type CollectionManifest,
  type EntrySummary,
  type FieldModel,
  type ListDate,
  type ListDateFunction,
} from '@vespercms/core';
import { Button, Link, Menu } from '@vespercms/ui';
import { useEffect, useMemo, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { onEntriesChanged } from '../app/entries-changed.ts';
import { formatListDate, formatRelative, longDate } from '../app/format.ts';
import { hrefFor } from '../app/router.ts';
import { useDrafts } from '../cloud/editor.tsx';
import { useRowPeople, type RowPeople } from '../cloud/people.tsx';
import { hasUpcoming, rowData, siteZone } from '../schedule/times.ts';
import { referenceId } from '../widgets/reference-id.ts';
import {
  StateWords,
  entryState,
  hasWaitingEdits,
  isNewInDraft,
  kindText,
  rowState,
  stateText,
  type EntryState,
} from './status.tsx';

/*
 * What a flat collection's list says about each entry, for the pane beside
 * an entry and for the one-screen list on a phone (DECISIONS.md, "A list row
 * says what tells entries apart"): the entry's title, when it happens, its
 * list fields with linked entries by name, and its state only where that
 * isn't simply live. Search looks through those same words.
 */

export type Filter =
  'upcoming' | 'past' | 'all' | 'unpublished' | 'edited' | 'attention' | 'scheduled' | 'deleted';

export const TITLE_KEYS = new Set(['title', 'name', 'heading', 'label']);

export type EntryRow = {
  entry: EntrySummary;
  title: string;
  /** When it happens, "Tue, Jan 5, 10:30 AM", with the site's own words after it. */
  when: string;
  /** Its list fields, those that say something. */
  fields: string[];
  state: EntryState | null;
  /** "Read only", and when it was edited, where that's what the list is about. */
  after: string[];
  people: RowPeople | undefined;
};

/** Everything a row says, in one line: its accessible name after the title. */
export function rowText(row: EntryRow): string {
  return [row.title, row.when, ...row.fields, stateText(row.state), ...row.after, row.people?.text]
    .filter(Boolean)
    .join(', ');
}

/** The list's fields: not the title, nor a date that already stands in for one. */
function listKeysOf(collection: CollectionManifest): string[] {
  const keys = collection.presentation.listFields ?? [];
  const named = collection.fields?.some(
    (f) => f.path.length === 1 && f.kind === 'string' && TITLE_KEYS.has(String(f.path[0])),
  );
  const first = keys[0] === undefined ? undefined : listField(collection, keys[0]);
  return keys.filter(
    (key, index) => !TITLE_KEYS.has(key) && !(index === 0 && !named && first?.kind === 'date'),
  );
}

/** Whether a date is the entry's title already: core gives an entry with no title its date in words. */
function standsInForTitle(entry: EntrySummary, key: string): boolean {
  const value = decodeValue(entry.fields[key]);
  return (
    value instanceof Date &&
    !Number.isNaN(value.getTime()) &&
    longDate(value.toISOString().slice(0, 10)).endsWith(`, ${entry.title}`)
  );
}

/** A top-level field by its key. */
function listField(collection: CollectionManifest, key: string): FieldModel | undefined {
  return collection.fields?.find((f) => f.path.length === 1 && f.path[0] === key);
}

const labelFor = (collection: CollectionManifest, key: string): string =>
  listField(collection, key)?.label ?? humanize(key);

/** Linked entries' titles by collection and ID, `null` while they load. */
export type Titles = ReadonlyMap<string, ReadonlyMap<string, string>> | null;

/** The collections a list's fields point at. */
export function linkedCollections(
  collection: CollectionManifest,
  keys: readonly string[],
): string[] {
  const names = keys.flatMap((key) => {
    const field = listField(collection, key);
    const target = field?.reference ?? field?.children?.[0]?.reference;
    return target ? [target.collection] : [];
  });
  return [...new Set(names)].sort();
}

/** Titles for what the list's fields link to, read again as those entries change. */
export function useTitles(names: readonly string[]): Titles {
  const { api } = useStudio();
  const key = names.join('\n');
  const [titles, setTitles] = useState<Titles>(names.length === 0 ? new Map() : null);
  useEffect(() => {
    const wanted = key === '' ? [] : key.split('\n');
    let live = true;
    const read = () => {
      void Promise.all(
        wanted.map((name) =>
          api.listEntries(name).then(
            (entries) => [name, new Map(entries.map((e) => [e.id, e.title]))] as const,
            // Unreadable, the row says the ID, as it's stored.
            () => [name, new Map<string, string>()] as const,
          ),
        ),
      ).then((found) => {
        if (live) setTitles(new Map(found));
      });
    };
    read();
    const stops = wanted.map((name) => onEntriesChanged(name, read));
    return () => {
      live = false;
      for (const stop of stops) stop();
    };
  }, [api, key]);
  return titles;
}

/** Reads an entry's date, or `null` while the site's own function loads. */
type DateReader = (entry: EntrySummary) => ListDate | null;

function useDateReader(collection: CollectionManifest, today: string): DateReader | null {
  const { loadListDates, manifest } = useStudio();
  const { zone } = siteZone(manifest);
  const { listDate } = collection.presentation;
  const computed = listDate?.computed === true;
  const [functions, setFunctions] = useState<Readonly<Record<string, ListDateFunction>> | null>(
    null,
  );
  useEffect(() => {
    if (!computed) return;
    let live = true;
    loadListDates().then(
      (loaded) => {
        if (live) setFunctions(loaded);
      },
      (error: unknown) => {
        console.error('The site’s list dates couldn’t be loaded.', error);
        if (live) setFunctions({});
      },
    );
    return () => {
      live = false;
    };
  }, [loadListDates, computed]);
  return useMemo(
    () => dateReader(collection, functions, zone, today),
    [collection, functions, zone, today],
  );
}

/** How to read an entry's date, or null while the site's own function is on its way. */
function dateReader(
  collection: CollectionManifest,
  functions: Readonly<Record<string, ListDateFunction>> | null,
  zone: string,
  today: string,
): ((entry: EntrySummary) => ListDate | null) | null {
  const { listDate } = collection.presentation;
  if (!listDate) return () => null;
  if (!listDate.computed) return (entry) => dateIn(entry.fields[listDate.field], zone);
  if (!functions) return null;
  const next = functions[collection.name];
  return (entry) => {
    const value = decodeValue(entry.fields[listDate.field]);
    if (!next || value === undefined || value === null) return null;
    try {
      return checked(next(value, { today }));
    } catch (error) {
      // The site's code met a value it didn't expect: this entry has no date, and the list goes on.
      console.error(`listDate failed for ${entry.path}.`, error);
      return null;
    }
  };
}

/** A date field's day, and its time when it has one. Midnight UTC is a calendar date. */
function dateIn(encoded: unknown, zone: string): ListDate | null {
  const date = dateOf(decodeValue(encoded));
  if (!date) return null;
  const iso = date.toISOString();
  if (iso.endsWith('T00:00:00.000Z')) return { date: iso.slice(0, 10) };
  const wall = wallTime(date, zone);
  return { date: wall.slice(0, 10), time: wall.slice(11, 16) };
}

/** What the site's function returned, only as far as it's what was asked for. */
function checked(found: unknown): ListDate | null {
  if (typeof found !== 'object' || found === null) return null;
  const { date, time, note } = found as Record<string, unknown>;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) return null;
  return {
    date,
    ...(typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? { time } : {}),
    ...(typeof note === 'string' && note.trim() !== '' ? { note: note.trim() } : {}),
  };
}

export type Choice = { id: string; label: string };

export type EntryRows = {
  /** False while the rows would still change under the reader: linked titles or dates are loading. */
  ready: boolean;
  rows: EntryRow[];
  /** Entries whose words match the search but which the filter leaves out. */
  elsewhere: number;
  filters: Choice[];
  /** The filter in force: the one asked for, or the list's own when that isn't there. */
  filter: Filter;
  sorts: Choice[];
  sort: string;
};

/** A collection's rows: read, filtered, searched and sorted. */
export function useEntryRows(
  collection: CollectionManifest,
  entries: readonly EntrySummary[],
  asked: { query: string; filter: Filter | null; sort: string | null },
): EntryRows {
  const { cloud, manifest } = useStudio();
  const { zone } = siteZone(manifest);
  const { drafts } = useDrafts();
  const people = useRowPeople();
  const today = wallTime(new Date(), zone).slice(0, 10);
  const keys = useMemo(() => listKeysOf(collection), [collection]);
  const titles = useTitles(useMemo(() => linkedCollections(collection, keys), [collection, keys]));
  const readDate = useDateReader(collection, today);
  const inCloud = Boolean(cloud);

  const read = useMemo(
    () =>
      entries.map((entry) => {
        const date = readDate?.(entry) ?? null;
        const values = keys.map((key) =>
          standsInForTitle(entry, key)
            ? ''
            : formatListValue(entry.fields[key], listField(collection, key), titles),
        );
        const state = rowState(
          entryState(
            collection,
            {
              draft: entry.draft === true,
              times: rowData(collection.presentation.schedule, entry.schedule),
              newDraft: isNewInDraft(drafts, entry.path),
            },
            { zone, cloud: inCloud },
          ),
          hasWaitingEdits(collection, drafts, entry.path),
        );
        const when = date
          ? [formatListDate(date.date, date.time, today), date.note].filter(Boolean).join(' · ')
          : '';
        const words = [
          entry.title,
          entry.id,
          when,
          date ? longDate(date.date) : '',
          ...values,
          stateText(state),
        ];
        return { entry, date, values, state, when, words: plain(words.join(' ')) };
      }),
    [entries, readDate, keys, collection, titles, drafts, zone, inCloud, today],
  );

  // No dates at all (a site whose function isn't there, say): an ordinary list.
  const dated = read.some((row) => row.date !== null);
  const has = (test: (row: (typeof read)[number]) => boolean) => read.some(test);
  const filters: Choice[] = [
    ...(dated
      ? [
          { id: 'upcoming', label: 'Upcoming' },
          { id: 'past', label: 'Past' },
        ]
      : []),
    { id: 'all', label: `All ${collection.label.toLowerCase()}` },
    ...(has((r) => r.state?.tone === 'edited') ? [{ id: 'edited', label: 'Edited' }] : []),
    ...(has((r) => isUnpublished(r.state)) ? [{ id: 'unpublished', label: 'Not published' }] : []),
    ...(has((r) => r.entry.status !== 'editable')
      ? [{ id: 'attention', label: 'Needs a developer' }]
      : []),
    ...(has((r) => hasUpcoming(r.entry.schedule)) ? [{ id: 'scheduled', label: 'Scheduled' }] : []),
  ];
  const filter = (
    filters.some((f) => f.id === asked.filter) ? asked.filter : filters[0]?.id
  ) as Filter;
  const sorts = sortChoices(collection, keys, dated, filter);
  const sort = sorts.some((s) => s.id === asked.sort)
    ? (asked.sort as string)
    : defaultSort(collection, dated);

  const { query } = asked;
  const found = useMemo(() => {
    const needles = plain(query).split(/\s+/).filter(Boolean);
    const matching = read.filter((row) => needles.every((needle) => row.words.includes(needle)));
    const shown = matching.filter(
      (row) =>
        filter === 'all' ||
        // Without a date it's still to be set, so it waits with what's ahead.
        (filter === 'upcoming' && (row.date === null || row.date.date >= today)) ||
        (filter === 'past' && row.date !== null && row.date.date < today) ||
        (filter === 'edited' && row.state?.tone === 'edited') ||
        (filter === 'unpublished' && isUnpublished(row.state)) ||
        (filter === 'attention' && row.entry.status !== 'editable') ||
        (filter === 'scheduled' && hasUpcoming(row.entry.schedule)),
    );
    const direction = descends(collection, sort, filter) ? -1 : 1;
    const valueOf = (row: (typeof read)[number]): string | number => {
      if (sort === 'title') return row.entry.title.toLowerCase();
      if (sort === 'updatedAt') return row.entry.updatedAt ?? '';
      if (sort === 'date') return row.date ? `${row.date.date}T${row.date.time ?? ''}` : '';
      const key = sort.slice('field:'.length);
      const value = decodeValue(row.entry.fields[key]);
      if (value instanceof Date) return value.getTime();
      if (typeof value === 'number') return value;
      // By the words the row shows: a choice's label, a linked entry's title.
      return formatListValue(
        row.entry.fields[key],
        listField(collection, key),
        titles,
      ).toLowerCase();
    };
    const sorted = shown
      .map((row) => ({ row, value: valueOf(row) }))
      .sort((a, b) => {
        if (a.value === b.value) return a.row.entry.title.localeCompare(b.row.entry.title);
        // Entries without the value come last either way, as an ordered collection's do.
        if (a.value === '') return 1;
        if (b.value === '') return -1;
        return (a.value < b.value ? -1 : 1) * direction;
      })
      .map(({ row }) => row);
    return { rows: sorted, elsewhere: needles.length > 0 ? matching.length - shown.length : 0 };
  }, [read, query, filter, sort, collection, titles, today]);

  const rows = useMemo(
    () =>
      found.rows.map(({ entry, values, state, when }): EntryRow => {
        const fields = values.filter(Boolean);
        // When it was edited only where the list is in that order, or has nothing else to say.
        const edited =
          entry.updatedAt && (sort === 'updatedAt' || (fields.length === 0 && when === ''))
            ? `edited ${formatRelative(entry.updatedAt)}`
            : '';
        return {
          entry,
          title: entry.title,
          when,
          fields,
          state,
          after: [kindText(entry.status), edited].filter(Boolean),
          people: people.get(entry.path),
        };
      }),
    [found, sort, people],
  );

  return {
    ready: titles !== null && readDate !== null,
    rows,
    elsewhere: found.elsewhere,
    filters,
    filter,
    sorts,
    sort,
  };
}

const isUnpublished = (state: EntryState | null): boolean => state?.word === 'Not published';

/** Lower case, without accents, so "cafe" finds "Café". */
export function plain(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** The ways to sort: when it happens, the collection's order, title, last edit, and its list fields. */
function sortChoices(
  collection: CollectionManifest,
  keys: readonly string[],
  dated: boolean,
  filter: Filter,
): Choice[] {
  const { orderBy, listDate, listFields = [] } = collection.presentation;
  // A date that titles the entries isn't said twice, but it's still what to sort by.
  const [first] = listFields;
  const sortable =
    first !== undefined && !keys.includes(first) && !TITLE_KEYS.has(first)
      ? [first, ...keys]
      : keys;
  return [
    ...(dated
      ? [{ id: 'date', label: filter === 'upcoming' ? 'Soonest first' : 'Newest first' }]
      : []),
    ...(orderBy ? [{ id: `field:${orderBy}`, label: labelFor(collection, orderBy) }] : []),
    { id: 'title', label: 'Title' },
    { id: 'updatedAt', label: 'Last edited' },
    ...sortable
      .filter((key) => key !== orderBy && !(dated && key === listDate?.field))
      .map((key) => ({ id: `field:${key}`, label: labelFor(collection, key) })),
  ];
}

/** How the list is sorted as it opens. */
function defaultSort(collection: CollectionManifest, dated: boolean): string {
  // A collection in a set order is listed in that order.
  const { orderBy, listSort, listFields = [] } = collection.presentation;
  if (orderBy) return `field:${orderBy}`;
  // The site's own choice, from vesper.config.ts's listSort.
  if (listSort) return listSort.field === 'title' ? 'title' : `field:${listSort.field}`;
  if (dated) return 'date';
  const date = listFields.find((key) => listField(collection, key)?.kind === 'date');
  return date ? `field:${date}` : 'title';
}

/** The site's listSort as configured; otherwise dates and edits newest first, but what's ahead soonest first. */
function descends(collection: CollectionManifest, sort: string, filter: Filter): boolean {
  const { listSort } = collection.presentation;
  if (sort === 'date') return filter !== 'upcoming';
  if (sort === 'updatedAt') return true;
  if (listSort && sort === (listSort.field === 'title' ? 'title' : `field:${listSort.field}`))
    return listSort.direction === 'descending';
  return (
    sort.startsWith('field:') && listField(collection, sort.slice('field:'.length))?.kind === 'date'
  );
}

/**
 * A list field's value as short text. Dates at midnight UTC are calendar
 * dates. A choice is shown by its label and a linked entry by its title,
 * given the field; while the titles load, a link says nothing.
 */
export function formatListValue(encoded: unknown, field?: FieldModel, titles?: Titles): string {
  const value = decodeValue(encoded);
  if (field?.reference) {
    const id = referenceId(value);
    if (id === undefined || titles === null) return '';
    return titles?.get(field.reference.collection)?.get(id) ?? id;
  }
  if (value instanceof Date) {
    const dateOnly = value.getUTCHours() === 0 && value.getUTCMinutes() === 0;
    return value.toLocaleDateString(undefined, {
      dateStyle: 'medium',
      ...(dateOnly ? { timeZone: 'UTC' } : {}),
    } as Intl.DateTimeFormatOptions);
  }
  if (Array.isArray(value)) {
    const item = field?.kind === 'array' ? field.children?.[0] : undefined;
    return value
      .map((v) => formatListValue(v, item, titles))
      .filter(Boolean)
      .join(', ');
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return '…';
  const option = field?.constraints?.options?.find((o) => o.value === value);
  return option ? option.label : String(value);
}

/** Sort and Show, as menus that say what's chosen, and the ways out of a filter that hides matches. */
export function ListChoices({
  list,
  deleted,
  onSort,
  onFilter,
}: {
  list: EntryRows;
  /** Whether the deleted entries are what's shown, or null where there's no telling what was. */
  deleted: boolean | null;
  onSort: (sort: string) => void;
  onFilter: (filter: Filter) => void;
}) {
  const { sorts, sort } = list;
  const filters =
    deleted === null ? list.filters : [...list.filters, { id: 'deleted', label: 'Deleted' }];
  const filter = deleted ? 'deleted' : list.filter;
  const elsewhere = deleted ? 0 : list.elsewhere;
  return (
    <>
      <div className="-ml-3 flex flex-wrap items-center gap-1">
        {filters.length > 1 && (
          <Menu
            label="Show"
            triggerText={`Show: ${filters.find((f) => f.id === filter)?.label ?? 'All'}`}
            choice={{
              title: 'Show',
              options: filters,
              selected: filter,
              onChange: (id) => {
                onFilter(id as Filter);
              },
            }}
            items={[]}
            onAction={() => undefined}
          />
        )}
        {/* The deleted ones are in the order they went. */}
        {!deleted && (
          <Menu
            label="Sort"
            triggerText={`Sort: ${sorts.find((s) => s.id === sort)?.label ?? 'Title'}`}
            choice={{ title: 'Sort by', options: sorts, selected: sort, onChange: onSort }}
            items={[]}
            onAction={() => undefined}
          />
        )}
      </div>
      {elsewhere > 0 && (
        <div className="-ml-3">
          <Button
            variant="quiet"
            onPress={() => {
              onFilter('all');
            }}
          >
            {`Show ${String(elsewhere)} more ${elsewhere === 1 ? 'match' : 'matches'} in ${
              filters.find((f) => f.id === 'all')?.label.toLowerCase() ?? 'all'
            }`}
          </Button>
        </div>
      )}
      {filter === 'scheduled' && (
        <Link href={hrefFor({ screen: 'scheduled' })} className="text-small">
          Everything scheduled on the site
        </Link>
      )}
    </>
  );
}

/** The words when a list is empty: none at all, or none that match. */
export function emptyText(collection: CollectionManifest, total: number, filter: Filter): string {
  const name = entryName(collection);
  if (total === 0 && collection.readOnlyReason === 'custom-loader')
    return `Vesper can’t show ${collection.label.toLowerCase()}. A developer set up how the site loads them, and Vesper can’t tell where they’re kept.`;
  if (total === 0)
    return name === 'entry' ? 'No entries yet.' : `No ${collection.label.toLowerCase()} yet.`;
  return filter === 'upcoming' ? 'Nothing upcoming matches.' : 'Nothing matches.';
}

/**
 * A row's words under and beside its title. A state that's one word sits at
 * the title's end; one that says more, such as when it goes live, has a line
 * of its own, so its time isn't read as the entry's.
 */
export function RowState({ state }: { state: EntryState | null }) {
  return state && state.rest === '' ? (
    <span className="shrink-0 text-caption">
      <StateWords state={state} />
    </span>
  ) : null;
}

export function RowStateLine({ state }: { state: EntryState | null }) {
  return state && state.rest !== '' ? (
    <span className="block truncate text-caption text-content-muted">
      <StateWords state={state} />
    </span>
  ) : null;
}
