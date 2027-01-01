import type { DataValue, EntrySummary, FieldModel } from '@vespercms/core';
import { Button, Combobox, IconButton, Tooltip, type Option } from '@vespercms/ui';
import { useEffect, useMemo, useRef } from 'react';
import { useStudio } from '../app/context.tsx';
import { onEntriesChanged } from '../app/entries-changed.ts';
import { useLoad } from '../app/load.ts';
import { mayCreateIn } from '../cloud/access.ts';
import { useEditor } from '../editor/context.tsx';
import { useFormPlace } from '../linked/place.ts';
import { openLinked } from '../linked/store.ts';
import { referenceId, withId } from './reference-id.ts';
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
 * Several references, in order. Order usually matters (related posts), so
 * each has Move up, Move down and Remove buttons, and new ones are added
 * from a search box at the end.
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
  const status = useRef<HTMLParagraphElement>(null);
  const announce = (text: string) => {
    if (status.current) status.current.textContent = text;
  };
  const update = (next: DataValue[]) => {
    onChange(next.length === 0 && !field.required ? undefined : next);
  };
  const move = (from: number, to: number) => {
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    update(next);
    announce(`Moved ${labelFor(options, referenceId(moved) ?? '')} to position ${String(to + 1)}.`);
  };
  const available = options.filter((o) => !ids.includes(o.value));

  return (
    <div className="flex flex-col gap-3">
      {items.length > 0 && (
        <ol className="flex flex-col divide-y divide-border border-y border-border">
          {items.map((item, index) => {
            const name = labelFor(options, referenceId(item) ?? '');
            return (
              <li
                key={`${String(referenceId(item))}-${String(index)}`}
                className="flex flex-wrap items-center gap-2 py-2"
              >
                <span className="min-w-0 flex-1">{name}</span>
                {open && options.some((o) => o.value === referenceId(item)) && (
                  <Button
                    id={openId(id, index)}
                    variant="quiet"
                    onPress={() => {
                      open(referenceId(item) ?? '', openId(id, index));
                    }}
                    aria-label={`Open ${name}`}
                  >
                    Open
                  </Button>
                )}
                <Button
                  variant="quiet"
                  isDisabled={disabled || index === 0}
                  onPress={() => {
                    move(index, index - 1);
                  }}
                  aria-label={`Move ${name} up`}
                >
                  Up
                </Button>
                <Button
                  variant="quiet"
                  isDisabled={disabled || index === items.length - 1}
                  onPress={() => {
                    move(index, index + 1);
                  }}
                  aria-label={`Move ${name} down`}
                >
                  Down
                </Button>
                <Button
                  variant="quiet"
                  isDisabled={disabled}
                  onPress={() => {
                    update(items.filter((_, i) => i !== index));
                    announce(`Removed ${name}.`);
                    document.getElementById(id)?.focus();
                  }}
                  aria-label={`Remove ${name}`}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ol>
      )}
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
