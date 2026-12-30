import { entryName, type CollectionManifest, type EntrySummary } from '@vespercms/core';
import { ButtonLink, Menu, TextField, Tree, useDragAndDrop, type TreeNode } from '@vespercms/ui';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { StudioApi } from '../app/api.ts';
import { useStudio } from '../app/context.tsx';
import { entriesRewritten, onEntriesChanged } from '../app/entries-changed.ts';
import { useKeepsHistory } from '../history/available.ts';
import { DeletedEntries } from '../history/DeletedList.tsx';
import { hasUnsavedChanges, hrefFor, navigate } from '../app/router.ts';
import { collectionIcon } from '../app/collection-icon.ts';
import { PaneFrame, useLeadHeading } from '../app/Screen.tsx';
import { entryShownTo, mayCreateIn } from '../cloud/access.ts';
import { RowPeopleLine } from '../cloud/people.tsx';
import {
  ListChoices,
  RowState,
  RowStateLine,
  emptyText,
  rowText,
  useEntryRows,
  type EntryRow,
  type Filter,
} from './entry-rows.tsx';

/*
 * A flat collection's list as a pane (DECISIONS.md, "The studio is panes,
 * full width"): search, what to show, sorting, what tells its entries apart
 * (entry-rows.tsx), and a new one.
 * The same pane stays beside the entries it opens. What was searched,
 * filtered and sorted, and where it was scrolled, are kept here for the
 * visit, so the list is as it was when it's drawn again.
 *
 * A collection with `orderBy` is listed in its order, and while it's shown
 * that way, whole, its rows drag to a new place (or move with Alt+Up and
 * Alt+Down, or the row's menu), which writes the order numbers
 * (DECISIONS.md, "Flat collections are put in order by a number").
 */

/** A row on the move, as its own type: a Markdown field would take plain text. */
const ENTRY_TYPE = 'application/x-vesper-entry';

/** From here on, only the rows in view are drawn: drawing 346 took a second on a slow computer. */
const LONG = 60;

type Memory = {
  query: string;
  /** What was asked for; until something is, the list opens its own way. */
  filter: Filter | null;
  sort: string | null;
  scrollTop: number;
};

// Kept per studio, so a fresh sign-in starts afresh.
const memories = new WeakMap<StudioApi, Map<string, Memory>>();
const lists = new WeakMap<StudioApi, Map<string, EntrySummary[]>>();

function memoryOf(api: StudioApi, collection: string): Memory {
  let byCollection = memories.get(api);
  if (!byCollection) {
    byCollection = new Map();
    memories.set(api, byCollection);
  }
  let memory = byCollection.get(collection);
  if (!memory) {
    memory = { query: '', filter: null, sort: null, scrollTop: 0 };
    byCollection.set(collection, memory);
  }
  return memory;
}

function remember(api: StudioApi, collection: string, patch: Partial<Memory>): void {
  Object.assign(memoryOf(api, collection), patch);
}

function cacheOf(api: StudioApi): Map<string, EntrySummary[]> {
  let cache = lists.get(api);
  if (!cache) {
    cache = new Map();
    lists.set(api, cache);
  }
  return cache;
}

type Row = TreeNode & {
  title: string;
  entryId: string;
  row: EntryRow;
  /** The entry open beside the list. */
  current: boolean;
  children: Row[];
};

export function ListPane({
  collection,
  currentId,
  deleted = false,
}: {
  collection: CollectionManifest;
  /** The entry open beside the list, or null. */
  currentId: string | null;
  /** The deleted entries are listed in place of the ones there are. */
  deleted?: boolean;
}) {
  const { api, cloud } = useStudio();
  const memory = memoryOf(api, collection.name);
  const heading = useRef<HTMLHeadingElement>(null);
  useLeadHeading(collection.label, heading);
  const [entries, setEntries] = useState<EntrySummary[] | null>(
    () => cacheOf(api).get(collection.name) ?? null,
  );
  const [failed, setFailed] = useState(false);
  const keepsHistory = useKeepsHistory() && collection.editable;
  const [query, setQuery] = useState(memory.query);
  const [filter, setFilter] = useState<Filter | null>(memory.filter);
  const [sort, setSort] = useState(memory.sort);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    const read = () => {
      api.listEntries(collection.name).then(
        (value) => {
          cacheOf(api).set(collection.name, value);
          if (live) {
            setEntries(value);
            setFailed(false);
          }
        },
        () => {
          if (live) setFailed(true);
        },
      );
    };
    read();
    const stop = onEntriesChanged(collection.name, read);
    return () => {
      live = false;
      stop();
    };
  }, [api, collection.name]);

  // In the cloud, only what the member may edit, as the list screen shows (spec §7.5).
  const visible = useMemo(
    () => (entries ?? []).filter((entry) => entryShownTo(cloud, entry.path)),
    [entries, cloud],
  );
  const list = useEntryRows(collection, visible, { query, filter, sort });
  // Fresh rows when the open entry changes: the tree reuses a row whose item is the same object.
  const rows = useMemo<Row[]>(
    () =>
      list.rows.map((row) => ({
        id: row.entry.id,
        title: row.title,
        entryId: row.entry.id,
        row,
        current: row.entry.id === currentId,
        children: [],
      })),
    [list.rows, currentId],
  );

  // In order, whole and editable: then rows move. Searching, filtering or another sort
  // would leave neighbours out of sight, and a member who can't see every entry can't
  // place one among them.
  const orderBy = collection.presentation.orderBy;
  const ordering =
    orderBy !== undefined &&
    list.sort === `field:${orderBy}` &&
    query.trim() === '' &&
    list.filter === 'all' &&
    collection.editable &&
    entries !== null &&
    visible.length === entries.length;
  const [problem, setProblem] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const announcing = useRef<number | undefined>(undefined);
  const announce = (text: string) => {
    // A repeated message must still be read out: clear, then set.
    setAnnouncement('');
    window.clearTimeout(announcing.current);
    announcing.current = window.setTimeout(() => {
      setAnnouncement(text);
    }, 50);
  };
  // A pane closed within the pause sets nothing: in the tests, a timer that
  // outlived its pane fired after the page was gone and failed the run.
  useEffect(
    () => () => {
      window.clearTimeout(announcing.current);
    },
    [],
  );

  const move = useCallback(
    async (row: Row, after: string | null, how: string) => {
      setProblem(null);
      // A move can write the open entry's number, and its unsaved edits would then conflict.
      if (hasUnsavedChanges()) {
        const message = 'Save the open entry first, then put entries in order.';
        setProblem(message);
        announce(message);
        return;
      }
      const result = await api.reorderEntry({
        collection: collection.name,
        id: row.entryId,
        after,
      });
      if (!result.ok) {
        setProblem(result.message);
        announce(result.message);
        return;
      }
      const { index, of } = result.position;
      announce(`${row.title} moved${how}, position ${String(index)} of ${String(of)}.`);
      if (result.changed.length > 0) entriesRewritten(collection.name, result.changed);
    },
    [api, collection.name],
  );

  const step = (row: Row, direction: 'up' | 'down') => {
    const index = rows.findIndex((r) => r.id === row.id);
    if (direction === 'up') {
      if (index <= 0) announce(`${row.title} is already first.`);
      else void move(row, rows[index - 2]?.entryId ?? null, ' up');
    } else if (index === -1 || index >= rows.length - 1) {
      announce(`${row.title} is already last.`);
    } else {
      void move(row, rows[index + 1]?.entryId ?? null, ' down');
    }
  };

  const onRowKeyDown = (row: Row, event: KeyboardEvent<HTMLDivElement>) => {
    if (!ordering || !event.altKey) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      step(row, event.key === 'ArrowUp' ? 'up' : 'down');
    }
  };

  // Always given to the tree and switched with `isDisabled`: it calls the hooks only
  // when it has them, so taking them away mid-render would break the order of its hooks.
  const { dragAndDropHooks } = useDragAndDrop<Row>({
    isDisabled: !ordering,
    acceptedDragTypes: [ENTRY_TYPE],
    getItems: (keys) => [...keys].map((key) => ({ [ENTRY_TYPE]: String(key) })),
    // Between rows only: a flat list has nothing to drop a row into.
    getDropOperation: (target) =>
      target.type === 'item' && target.dropPosition === 'on' ? 'cancel' : 'move',
    onMove: (event) => {
      const row = rows.find((r) => r.id === String([...event.keys][0]));
      const at = rows.findIndex((r) => r.id === String(event.target.key));
      if (!row || at === -1 || event.target.dropPosition === 'on') return;
      const after =
        event.target.dropPosition === 'after' ? rows[at]?.entryId : rows[at - 1]?.entryId;
      if (after === row.entryId || (after === undefined && rows[0] === row)) return;
      void move(row, after ?? null, '');
    },
  });

  // Back where it was scrolled, before the pane is painted.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = memory.scrollTop;
  }, [memory]);
  useEffect(() => {
    remember(api, collection.name, { query, filter, sort });
  }, [api, collection.name, query, filter, sort]);

  const newEntry =
    collection.editable && mayCreateIn(cloud, collection)
      ? hrefFor({ screen: 'new', collection: collection.name })
      : null;

  return (
    <PaneFrame
      title={collection.label}
      headingRef={heading}
      icon={collectionIcon(collection)}
      actions={
        newEntry && (
          <ButtonLink variant="quiet" icon="add" href={newEntry}>
            New {entryName(collection)}
          </ButtonLink>
        )
      }
      scrollRef={scroller}
      onScroll={(event) => {
        remember(api, collection.name, { scrollTop: event.currentTarget.scrollTop });
      }}
      // The list's tools stay in the header as the list scrolls beneath it.
      toolbar={
        <div className="flex flex-col gap-2 px-4 pt-1 pb-2">
          <TextField label="Search" type="search" icon="search" value={query} onChange={setQuery} />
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
          {problem && (
            <p role="alert" className="text-small text-danger">
              {problem}
            </p>
          )}
        </div>
      }
    >
      <div className="pt-2 pb-3">
        {deleted ? (
          <DeletedEntries collection={collection} query={query} currentId={currentId} />
        ) : failed && !entries ? (
          <p role="alert" className="px-4 text-small text-danger">
            Couldn’t load {collection.label.toLowerCase()}.
          </p>
        ) : !entries || !list.ready ? (
          <p className="px-4 text-small text-content-muted">Loading…</p>
        ) : (
          <Tree<Row>
            label={collection.label}
            items={rows}
            // Rows run edge to edge, with the pane's padding inside them.
            inset={4}
            // A row's name is this text, so it carries what the row shows: the title first, for type-ahead.
            textValue={({ row, current }) => `${rowText(row)}${current ? ', open now' : ''}`}
            onAction={(row) => {
              navigate({ screen: 'edit', collection: collection.name, id: row.entryId });
            }}
            currentKey={currentId}
            emptyState={emptyText(collection, visible.length, list.filter)}
            onRowKeyDown={onRowKeyDown}
            {...(orderBy ? { dragAndDropHooks } : {})}
            // By the whole list, not what a search leaves, so the rows aren't remounted as one narrows it.
            // An ordered list draws every row: dragging needs its neighbours.
            long={!orderBy && visible.length > LONG}
            renderRow={(item) => (
              <>
                <span className="min-w-0 flex-1 px-2 py-1">
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate text-small font-semibold text-content">
                      {item.title}
                    </span>
                    <RowState state={item.row.state} />
                  </span>
                  <RowWords row={item.row} />
                  <RowStateLine state={item.row.state} />
                  <RowPeopleLine row={item.row.people} className="mt-1 text-caption" />
                </span>
                {ordering && (
                  <Menu
                    label={`More actions for ${item.title}`}
                    items={[
                      { id: 'up', label: 'Move up', icon: 'move-up', isDisabled: rows[0] === item },
                      {
                        id: 'down',
                        label: 'Move down',
                        icon: 'move-down',
                        isDisabled: rows.at(-1) === item,
                      },
                    ]}
                    onAction={(action) => {
                      step(item, action === 'up' ? 'up' : 'down');
                    }}
                  />
                )}
              </>
            )}
          />
        )}
      </div>
      {/* The count only while the list is narrowed: beside an entry, one on every load would be
          noise. Rows move only while it isn't, so a move's news shares the one region. */}
      <p className="sr-only" role="status">
        {entries && !deleted && (query.trim() !== '' || filter !== null)
          ? `${String(rows.length)} of ${String(visible.length)} entries shown.`
          : announcement}
      </p>
    </PaneFrame>
  );
}

/** The line under a row's title: when it happens, then its other fields. */
function RowWords({ row }: { row: EntryRow }) {
  const rest = [...row.fields, ...row.after].join(' · ');
  if (row.when === '' && rest === '') return null;
  return (
    <span className="block truncate text-caption text-content-muted">
      {row.when && <span className="text-content">{row.when}</span>}
      {row.when && rest ? ' · ' : ''}
      {rest}
    </span>
  );
}
