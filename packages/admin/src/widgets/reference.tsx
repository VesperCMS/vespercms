import type { DataValue, EntrySummary, FieldModel } from '@vespercms/core';
import {
  Button,
  Chevron,
  Combobox,
  cx,
  focusRing,
  IconButton,
  Menu,
  Tooltip,
  type MenuItem,
  type Option,
} from '@vespercms/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button as RACButton, type KeyboardEvent } from 'react-aria-components';
import { useStudio } from '../app/context.tsx';
import { onEntriesChanged } from '../app/entries-changed.ts';
import { useLoad } from '../app/load.ts';
import { mayCreateIn } from '../cloud/access.ts';
import { useEditor } from '../editor/context.tsx';
import { useFormPlace } from '../linked/place.ts';
import { openLinked } from '../linked/store.ts';
import { referenceId, withId } from './reference-id.ts';
import { DragHandle, LandingLine, useRowDrop } from './row-drag.tsx';
import type { WidgetProps } from '../types.ts';
import type { ValuePath } from '../editor/values.ts';

/*
 * References (spec §6.2): pick entries of another collection by title. The
 * file stores what Astro's reference() reads, an entry ID, and an existing
 * `{ collection, id }` object keeps that shape.
 */

/** Where the field is in its entry, which the registry gives every built-in widget. */
type Placed = { path: ValuePath };

function useEntryOptions(collection: string | undefined) {
  const { api, collection: find } = useStudio();
  const editor = useEditor();
  const [load, reload] = useLoad<EntrySummary[]>(
    () => (collection ? api.listEntries(collection) : Promise.resolve([])),
    collection ?? '',
  );
  // An item added or renamed in a pane beside this form shows here once it's saved.
  useEffect(
    () => (collection ? onEntriesChanged(collection, reload) : undefined),
    [collection, reload],
  );
  const entries = useMemo(() => (load.state === 'ready' ? load.value : []), [load]);
  const options = useMemo(() => {
    // An entry can't point at itself.
    const others = entries.filter(
      (e) => !(collection === editor.collection.name && e.id === editor.entryId),
    );
    const titles = new Map<string, number>();
    for (const e of others) titles.set(e.title, (titles.get(e.title) ?? 0) + 1);
    return others.map((e): Option => ({
      value: e.id,
      // Two entries with one title are told apart by their IDs.
      label: (titles.get(e.title) ?? 0) > 1 ? `${e.title} (${e.id})` : e.title,
    }));
  }, [entries, collection, editor.collection.name, editor.entryId]);
  const label = (collection ? find(collection)?.label : undefined) ?? collection ?? 'entries';
  return { options, load, label };
}

function labelFor(options: Option[], id: string): string {
  return options.find((o) => o.value === id)?.label ?? `${id} (not found)`;
}

function targetOf(field: FieldModel): string | undefined {
  return field.reference?.collection ?? field.children?.[0]?.reference?.collection;
}

/** What the list offers, or says, when no entry matches: a name typed before the entries load still finds them. */
function emptyList(loading: boolean, add: ((name: string) => void) | undefined) {
  return {
    ...(add ? { onCreate: add } : {}),
    ...(loading ? { emptyText: 'Loading…' } : add ? {} : { emptyText: 'Nothing matches.' }),
  };
}

// Closing an item gives focus back to one of these buttons, never to the search
// box beside them: focus alone would open its list.
const addId = (id: string) => `${id}-add`;
const openId = (id: string, index = 0) => `${id}-open-${String(index)}`;

const DRAG_TYPE = 'application/x-vesper-linked-item';

/**
 * Opening the other collection's items beside this form: the one picked, or a
 * new one, which goes into the field once it's saved. A block's settings are
 * a dialog over the form, so nothing opens from there.
 */
function useItems(field: FieldModel, id: string, path: ValuePath, many: boolean) {
  const { collection: find, cloud } = useStudio();
  const editor = useEditor();
  const { depth } = useFormPlace();
  const target = targetOf(field);
  const collection = target ? find(target) : undefined;
  // Nor from an earlier version, which is only there to be read.
  if (!collection || editor.idPrefix || editor.version) return { open: undefined, add: undefined };
  // A list's label ("Related posts") names them all, so its items go by their collection.
  const kind = many ? { field: field.label } : { kind: field.label, field: field.label };
  return {
    open: (entry: string, from = openId(id)) => {
      openLinked(depth, { collection: collection.name, id: entry, from, ...kind });
    },
    add:
      collection.editable && !collection.presentation.singleton && mayCreateIn(cloud, collection)
        ? (name?: string) => {
            openLinked(depth, {
              collection: collection.name,
              id: null,
              into: { path, many },
              from: addId(id),
              ...kind,
              ...(name ? { name } : {}),
            });
          }
        : undefined,
  };
}

/** The plus beside the field: a new item of the other collection. */
function AddButton({
  id,
  label,
  field,
  onAdd,
}: {
  id: string;
  label: string;
  field: FieldModel;
  onAdd: () => void;
}) {
  const name = `Add to ${label} for ${field.label}`;
  return (
    <Tooltip text={`Add to ${label}`}>
      <IconButton id={addId(id)} icon="add" label={name} onPress={onAdd} />
    </Tooltip>
  );
}

/** One reference: a searchable list of the other collection's entries. */
export function ReferenceWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
  path,
}: WidgetProps<DataValue> & Placed) {
  const { options, load, label } = useEntryOptions(targetOf(field));
  const items = useItems(field, id, path, false);
  const current = referenceId(value);
  const all =
    current && !options.some((o) => o.value === current)
      ? [
          ...options,
          // Until the entries load, nobody knows yet whether it's missing.
          {
            value: current,
            label: load.state === 'loading' ? current : labelFor(options, current),
          },
        ]
      : options;
  const exists = current !== undefined && options.some((o) => o.value === current);
  const { open, add } = items;
  return (
    <div className="flex items-start gap-2">
      <Combobox
        id={id}
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy}
        options={all}
        value={current ?? null}
        onChange={(next) => {
          onChange(next === null ? undefined : withId(value, next));
        }}
        placeholder={load.state === 'loading' ? 'Loading…' : `Search ${label.toLowerCase()}`}
        isInvalid={invalid}
        isDisabled={disabled}
        className="min-w-0 flex-1"
        {...emptyList(load.state === 'loading', add && !disabled ? add : undefined)}
      />
      {open && exists && (
        <Button
          id={openId(id)}
          variant="quiet"
          aria-label={`Open ${labelFor(options, current)}`}
          onPress={() => {
            open(current);
          }}
        >
          Open
        </Button>
      )}
      {add && !disabled && (
        <AddButton
          id={id}
          label={label}
          field={field}
          onAdd={() => {
            add();
          }}
        />
      )}
    </div>
  );
}

/**
 * One linked item: a row whose name opens it, moved by its handle, with
 * Alt+↑ and Alt+↓ on its name, or from its "…" menu, as an entry's other
 * lists are (widgets/group.tsx).
 */
function LinkedRow({
  itemId,
  openId,
  name,
  index,
  count,
  disabled,
  onOpen,
  onMove,
  onRemove,
  menuOpen,
  onMenu,
  onDrag,
}: {
  itemId: string;
  openId: string;
  name: string;
  index: number;
  count: number;
  disabled: boolean;
  /** Absent where the item is gone, or nothing can open beside the form. */
  onOpen: (() => void) | undefined;
  onMove: (to: number) => void;
  onRemove: () => void;
  menuOpen: boolean;
  onMenu: (isOpen: boolean) => void;
  onDrag: (isDragged: boolean) => void;
}) {
  const header = useRef<HTMLDivElement>(null);
  const actions: MenuItem[] = [
    ...(onOpen ? [{ id: 'open', label: 'Open', icon: 'open' as const }] : []),
    { id: 'up', label: 'Move up', icon: 'move-up', isDisabled: disabled || index === 0 },
    {
      id: 'down',
      label: 'Move down',
      icon: 'move-down',
      isDisabled: disabled || index === count - 1,
    },
    { id: 'remove', label: 'Remove', icon: 'delete', isDanger: true, isDisabled: disabled },
  ];
  const [isDragging, setDragging] = useState(false);
  // A long name wraps: on a phone it's often all that tells two items apart.
  const words = <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>;
  const place = 'flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2 pl-2 text-body';
  return (
    <div
      ref={header}
      className={cx(
        'flex items-center gap-1 rounded-md border border-border bg-surface-raised pr-1',
        onOpen && 'hover:bg-surface-sunken',
        isDragging && 'opacity-50',
      )}
    >
      {!disabled && (
        <DragHandle
          type={DRAG_TYPE}
          itemId={itemId}
          header={header}
          onStart={() => {
            setDragging(true);
            onDrag(true);
          }}
          onEnd={() => {
            setDragging(false);
            onDrag(false);
          }}
        />
      )}
      {onOpen ? (
        <RACButton
          id={openId}
          aria-label={`Open ${name}`}
          onPress={onOpen}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
              event.preventDefault();
              onMove(event.key === 'ArrowUp' ? index - 1 : index + 1);
            } else if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
              event.preventDefault();
              onMenu(true);
            } else {
              // React Aria stops a button's keys unless told otherwise, and ⌘S listens on the window.
              event.continuePropagation();
            }
          }}
          className={cx(place, 'rounded-md text-left text-content', focusRing)}
        >
          {words}
          <Chevron className="shrink-0 -rotate-90" />
        </RACButton>
      ) : (
        <span className={place}>{words}</span>
      )}
      <Menu
        label={`Actions for ${name}`}
        items={actions}
        onAction={(action) => {
          if (action === 'open') onOpen?.();
          if (action === 'up') onMove(index - 1);
          if (action === 'down') onMove(index + 1);
          if (action === 'remove') onRemove();
        }}
        isOpen={menuOpen}
        onOpenChange={onMenu}
      />
    </div>
  );
}

/**
 * Several references, in order. Order usually matters (related posts), so
 * each is a row that moves, and new ones are added from a search box at the
 * end.
 */
export function ReferencesWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
  path,
}: WidgetProps<DataValue[]> & Placed) {
  const { options, load, label } = useEntryOptions(targetOf(field));
  const { open, add } = useItems(field, id, path, true);
  const items: DataValue[] = Array.isArray(value) ? value : [];
  const ids = items.map(referenceId);
  // Rows keep their place on the page as they move; a file can name one entry twice.
  const keys = ids.map((one, index) => {
    const before = ids.slice(0, index).filter((other) => other === one).length;
    return `${String(one)}-${String(before)}`;
  });
  const nameOf = (item: DataValue) => {
    const one = referenceId(item) ?? '';
    // Until the entries load, nobody knows yet whether it's missing.
    return load.state === 'loading' ? one : labelFor(options, one);
  };
  const list = useRef<HTMLOListElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const announce = (text: string) => {
    if (status.current) status.current.textContent = text;
  };
  const update = (next: DataValue[]) => {
    onChange(next.length === 0 && !field.required ? undefined : next);
  };
  /** After the next render: a row's name, or its "…" where nothing opens. The search box last: focus opens its list. */
  const focusRow = (index: number) => {
    // A timeout, not an animation frame: React Aria returns focus to a closed menu's button in one.
    setTimeout(() => {
      const row = list.current?.children[index];
      (
        row?.querySelector<HTMLElement>('button') ??
        document.getElementById(addId(id)) ??
        document.getElementById(id)
      )?.focus();
    }, 0);
  };
  const move = (from: number, to: number) => {
    const moved = items[from];
    if (moved === undefined || to < 0 || to >= items.length || disabled) return;
    const next = items.filter((_, index) => index !== from);
    next.splice(to, 0, moved);
    update(next);
    announce(`Moved ${nameOf(moved)} to position ${String(to + 1)} of ${String(next.length)}.`);
    focusRow(to);
  };
  const remove = (index: number) => {
    const name = nameOf(items[index] ?? '');
    const next = items.filter((_, i) => i !== index);
    update(next);
    announce(`Removed ${name}.`);
    focusRow(Math.min(index, next.length - 1));
  };
  const { dropProps, landing, clearLanding } = useRowDrop({
    type: DRAG_TYPE,
    list,
    from: dragged === null ? -1 : keys.indexOf(dragged),
    onMove: move,
  });
  const available = options.filter((o) => !ids.includes(o.value));

  return (
    <div className="relative flex flex-col gap-3">
      {items.length > 0 && (
        <ol {...dropProps} ref={list} className="flex flex-col gap-2">
          {items.map((item, index) => {
            const key = keys[index] ?? String(index);
            const one = referenceId(item);
            const exists = one !== undefined && options.some((o) => o.value === one);
            return (
              <li key={key}>
                <LinkedRow
                  itemId={key}
                  openId={openId(id, index)}
                  name={nameOf(item)}
                  index={index}
                  count={items.length}
                  disabled={disabled}
                  onOpen={
                    open && exists
                      ? () => {
                          open(one, openId(id, index));
                        }
                      : undefined
                  }
                  onMove={(to) => {
                    move(index, to);
                  }}
                  onRemove={() => {
                    remove(index);
                  }}
                  menuOpen={menuFor === key}
                  onMenu={(isOpen) => {
                    setMenuFor(isOpen ? key : null);
                  }}
                  onDrag={(isDragged) => {
                    setDragged(isDragged ? key : null);
                    if (!isDragged) clearLanding();
                  }}
                />
              </li>
            );
          })}
        </ol>
      )}
      <LandingLine landing={landing} />
      <div className="flex items-start gap-2">
        <Combobox
          id={id}
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          options={available}
          value={null}
          onChange={(next) => {
            if (next === null) return;
            update([...items, next]);
            announce(`Added ${labelFor(options, next)}.`);
          }}
          placeholder={load.state === 'loading' ? 'Loading…' : `Add from ${label.toLowerCase()}`}
          isInvalid={invalid}
          isDisabled={disabled}
          className="min-w-0 flex-1"
          {...emptyList(load.state === 'loading', add && !disabled ? add : undefined)}
        />
        {add && !disabled && (
          <AddButton
            id={id}
            label={label}
            field={field}
            onAdd={() => {
              add();
            }}
          />
        )}
      </div>
      <p ref={status} role="status" className="sr-only" />
    </div>
  );
}
