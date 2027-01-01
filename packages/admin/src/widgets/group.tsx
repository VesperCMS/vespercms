import {
  isPlainObject,
  linksAsWords,
  linksOf,
  resolveMediaPath,
  variantFor,
  type DataObject,
  type DataValue,
  type FieldModel,
  type FieldVariant,
} from '@vespercms/core';
import { Button, Chevron, cx, Dialog, focusRing, Menu, type MenuItem } from '@vespercms/ui';
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Button as RACButton,
  Disclosure,
  DisclosurePanel,
  Heading,
  type KeyboardEvent,
} from 'react-aria-components';
import { useStudio } from '../app/context.tsx';
import { useFileUrl } from '../app/file-url.tsx';
import { formatCount } from '../app/format.ts';
import { idScope, useEditor } from '../editor/context.tsx';
import { Field } from '../editor/Field.tsx';
import { focusWhenShown, REVEAL_EVENT } from '../editor/reveal.ts';
import { fieldId, keyOf, pathKey, type ValuePath } from '../editor/values.ts';
import { isImageField } from './image-field.ts';
import { stuckToolbar } from '../body/stuck-toolbar.ts';
import { PicturesPicker } from '../media/PicturesPicker.tsx';
import type { WidgetProps } from '../types.ts';
import { linkKinds, type LinkKind } from './link-places.ts';
import { focusFrame, Lines, LinesContext } from './lines.ts';
import { LazyLineTools } from './markdown-lazy.tsx';
import { DragHandle, LandingLine, useRowDrop } from './row-drag.tsx';
import { imageReference, uploadFolder } from './image.tsx';
import { changeKind, changeSummary, kindRow, kindValue } from './union.tsx';

type GroupProps = WidgetProps<DataValue> & { path: ValuePath };

/** An object: its fields, in schema order, inside the field's fieldset. */
export function GroupWidget({ field, path }: GroupProps) {
  const children = (field.children ?? []).filter((child) => !child.hidden);
  return (
    <div className="flex flex-col gap-4">
      {children.map((child) => (
        <Field key={keyOf(child)} field={child} path={[...path, keyOf(child)]} />
      ))}
    </div>
  );
}

/** What one item and several are called: "point" and "points", from the list's own label. */
export function itemNames(list: FieldModel): { one: string; many: string } {
  const item = list.children?.[0];
  const many = list.label.toLowerCase();
  const own = item?.label && item.label !== '[]' && item.label !== 'Item' ? item.label : '';
  const one = own
    ? own.toLowerCase()
    : // "Add main menu" would read as adding another menu.
      /(^|\s)menu$/.test(many)
      ? 'menu item'
      : /[^s]s$/.test(many)
        ? many.slice(0, -1)
        : many;
  return { one, many };
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

const NAME_KEYS = ['title', 'name', 'label', 'heading', 'text'];

/**
 * The picture each item starts with, in a list of captioned pictures: the
 * item's first field, the only image among them, and one it can't do without.
 * An item then has nothing to say before it has its picture.
 */
function leadPicture(item: FieldModel | undefined): FieldModel | undefined {
  if (item?.kind !== 'object' || isImageField(item)) return undefined;
  const shown = (item.children ?? []).filter((child) => !child.hidden);
  const [first] = shown;
  return first?.required && isImageField(first) && shown.filter(isImageField).length === 1
    ? first
    : undefined;
}

/** What an image field holds for a picture just chosen. */
function pictureValue(field: FieldModel, path: string, entryPath: string): DataValue {
  const src = imageReference(field, path, entryPath);
  if (field.kind !== 'object') return src;
  const fresh = emptyItem(field);
  return { ...(isPlainObject(fresh) ? fresh : {}), src };
}

function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

function imageSource(value: DataValue): string {
  const src = isPlainObject(value) ? value.src : value;
  return typeof src === 'string' ? src : '';
}

/** Markdown's marks would read as noise in a one-line name. */
const plain = (text: string) => text.replace(/[*_`]/g, '').trim();

/** The keys a `summary` hint names, from the list or its item object. */
function summaryKeys(list: FieldModel): string[] {
  const hint = list.summary ?? list.children?.[0]?.summary;
  if (typeof hint === 'string') return [hint];
  return Array.isArray(hint) ? hint.filter((key): key is string => typeof key === 'string') : [];
}

/**
 * A value as a row shows it: a calendar date as "Mon, Sep 14", a time of day
 * as the editor's clock reads it ("4:00 PM"), a select by its label, and
 * text without Markdown's marks. Nothing for what a row can't say in words.
 */
export function rowText(field: FieldModel | undefined, value: DataValue): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const calendar = value.getUTCHours() === 0 && value.getUTCMinutes() === 0;
    return calendar
      ? value.toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        })
      : value.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'string' || !value.trim()) return '';
  const time = /^(\d{2}):(\d{2})$/.exec(value);
  if (time && (field?.widget === 'time' || field?.format === 'time')) {
    return new Date(Date.UTC(2000, 0, 1, Number(time[1]), Number(time[2]))).toLocaleTimeString(
      undefined,
      { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' },
    );
  }
  const option = field?.constraints?.options?.find((o) => o.value === value);
  return option ? option.label : plain(linksAsWords(value, linksOf(field)));
}

const childOf = (item: FieldModel | undefined, key: string) =>
  item?.children?.find((child) => keyOf(child) === key);

/**
 * A list item's name, from its own content: an image's alt text or file
 * name; otherwise the `summary` hint's fields (several are joined with " · "),
 * a title-like field, or its first text, in that order; else "Point 3".
 */
export function itemSummary(
  value: DataValue,
  index: number,
  list: FieldModel,
): { name: string; key: string | undefined } {
  const fallback = { name: `${capital(itemNames(list).one)} ${String(index + 1)}`, key: undefined };
  if (typeof value === 'string')
    return value.trim()
      ? { name: plain(linksAsWords(value, linksOf(list.children?.[0]))), key: undefined }
      : fallback;
  if (isImageField(list.children?.[0])) {
    const alt = isPlainObject(value) && typeof value.alt === 'string' ? value.alt.trim() : '';
    const src = imageSource(value);
    if (alt) return { name: alt, key: 'alt' };
    return src ? { name: fileName(src), key: 'src' } : fallback;
  }
  if (!isPlainObject(value)) return fallback;
  const item = list.children?.[0];
  // The hint first: its fields' words, in order, leaving out the empty ones.
  const hinted = summaryKeys(list);
  const parts = hinted
    .map((key) => rowText(childOf(item, key), value[key] ?? null))
    .filter((text) => text !== '');
  if (parts.length > 0)
    return { name: parts.join(' · '), key: hinted.length === 1 ? hinted[0] : '' };
  // Then a title-like field, then the item's first field that says something, in schema order.
  for (const key of NAME_KEYS) {
    const text = value[key];
    if (typeof text === 'string' && text.trim()) return { name: plain(text), key };
  }
  for (const child of (item?.children ?? []).filter((c) => !c.hidden)) {
    const key = keyOf(child);
    const text = rowText(child, value[key] ?? null);
    if (text) return { name: text, key };
  }
  return fallback;
}

/**
 * The muted words after an item's name: how many of its first list it holds,
 * else its next field that says something (a date reads "Mon, Sep 14"). A
 * name built from several fields already says what they would.
 */
function itemDetail(value: DataValue, item: FieldModel, nameKey: string | undefined): string {
  if (!isPlainObject(value) || nameKey === '') return '';
  const children = item.children ?? [];
  const list = children.find((child) => child.kind === 'array' && !child.hidden);
  if (list) {
    const held = value[keyOf(list)];
    const { one, many } = itemNames(list);
    return formatCount(Array.isArray(held) ? held.length : 0, one, many);
  }
  for (const child of children) {
    const key = keyOf(child);
    if (key === nameKey || child.hidden || child.kind === 'boolean') continue;
    const text = rowText(child, value[key] ?? null);
    if (text) return text;
  }
  return '';
}

/** How many of the item's fields have something to say: problems from the last save, or notes. */
function countUnder(map: ReadonlyMap<string, readonly unknown[]> | undefined, key: string): number {
  if (!map) return 0;
  let count = 0;
  for (const [at, list] of map) {
    if ((at === key || at.startsWith(`${key}.`)) && list.length > 0) count += list.length;
  }
  return count;
}

/** What a new item holds: `{}` for objects, nothing for scalars. */
function emptyItem(item: FieldModel | undefined): DataValue {
  if (!item) return null;
  if (item.default !== undefined && !item.defaultDynamic)
    return structuredClone(item.default) as DataValue;
  if (item.kind === 'object') return {};
  if (item.kind === 'boolean') return false;
  if (item.kind === 'array') return [];
  if (item.kind === 'number') return 0;
  return '';
}

let lastItemId = 0;
const newItemId = () => `item${String(++lastItemId)}`;

/** A dragged row carries only this, so nothing else on the page (a Markdown field) takes it as text. */
const DRAG_TYPE = 'application/x-vesper-list-item';

/** A change of kind that would remove content, waiting for the person to confirm it. */
type PendingChange = {
  index: number;
  itemId: string;
  from: string;
  to: FieldVariant;
  /** Labels of the fields with content the new kind has no place for. */
  dropped: string[];
};

/** "Heading and Cards": a short list of field labels in words. */
function inWords(labels: readonly string[]): string {
  return labels.length <= 1
    ? (labels[0] ?? '')
    : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1) ?? ''}`;
}

/**
 * The repeater (spec §6.3.2). A list of objects or images shows each item as
 * a row named by its content, which opens in place (DECISIONS.md, "Top-level
 * groups are sections, and list items are rows that open in place"). Rows
 * are closed when the entry opens, except a new item and any holding a field
 * that a refused save names. Order never depends on drag-and-drop (spec
 * §10.6): each item's "…" menu moves it, and Alt+↑/↓ on a row does too. A
 * row's handle drags it as well, for the pointer only (DECISIONS.md, "List
 * rows drag by a handle"). Closed items stay in the page
 * (`hidden="until-found"`), so the browser's find, the error summary and Go
 * to field still reach every field.
 *
 * A list of kinds (a discriminated union) names each row by its kind. Add
 * offers the kinds, each row's "…" menu adds one below it or changes its
 * kind, and a change that would remove content asks first (DECISIONS.md,
 * "Blocks are a discriminated union of objects").
 *
 * A list of images, captioned or not, adds from one dialog, several at a time
 * (DECISIONS.md, "A list of images adds several at once").
 */
export function RepeaterWidget({ value, onChange, field, path, disabled, id }: GroupProps) {
  const editor = useEditor();
  const { manifest, widgets, collection: findCollection } = useStudio();
  const held: DataValue[] = Array.isArray(value) ? value : [];
  // A new line at the end is only on the screen until something is written in it: Enter after the
  // last one is how people finish a list, and it must not leave an empty line in the file.
  const [blankAt, setBlankAt] = useState<number | null>(null);
  const items: DataValue[] = blankAt === held.length ? [...held, ''] : held;
  const item = field.children?.[0];
  const names = itemNames(field);
  const kinds = item?.kind === 'union' ? (item.variants ?? []) : null;
  const asRows = item?.kind === 'object' || kinds !== null || isImageField(item);
  // A site's own widget for the item decides itself what an item holds, so it starts empty.
  const own = (one: FieldModel | undefined) => Boolean(one?.widget && widgets[one.widget]);
  // Texts of one line each are edited as lines, in one frame (DECISIONS.md, "A list of short texts is edited as lines").
  const [lines] = useState(() => new Lines());
  const asLines =
    item?.kind === 'string' &&
    item.widget === 'markdown' &&
    item.widgetOptions?.inline === true &&
    !own(item);
  const kindsOfLink = useMemo(
    () => (asLines ? linkKinds(item, findCollection) : []),
    [asLines, item, findCollection],
  );
  const lead = leadPicture(item);
  const pictures = !own(item) && (lead ? !own(lead) : isImageField(item));
  /** An item's picture, for its row. */
  const pictureOf = (entry: DataValue): string | null => {
    if (lead) return imageSource(isPlainObject(entry) ? (entry[keyOf(lead)] ?? null) : null);
    return isImageField(item) ? imageSource(entry) : null;
  };
  // "Gallery" has no plural of its own, and "Added 3 gallery" would say the wrong thing.
  const several = names.many === names.one ? { one: 'image', many: 'images' } : names;
  const [picking, setPicking] = useState(false);
  const max = field.constraints?.max;
  const full = max !== undefined && items.length >= max;
  const status = useRef<HTMLParagraphElement>(null);
  const list = useRef<HTMLOListElement>(null);
  // What each item held as each kind it left, so changing back before saving brings it back.
  const setAside = useRef(new Map<string, Map<string, DataObject>>());
  const [pending, setPending] = useState<PendingChange | null>(null);

  // Items have no identity in the file. Each gets one for this visit, so the
  // open rows and focus follow an item through moves; the file never sees it.
  const [kept, setKept] = useState<readonly string[]>(() => items.map(() => newItemId()));
  let ids = kept;
  if (kept.length !== items.length) {
    // A change from elsewhere (a reload, a restore) changed the count: ids follow by position.
    ids = items.map((_, index) => kept[index] ?? newItemId());
    setKept(ids);
  }

  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const toggle = (itemId: string, expanded: boolean) => {
    setOpen((now) => {
      if (now.has(itemId) === expanded) return now;
      const next = new Set(now);
      if (expanded) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  };

  // A refused save opens every item holding a field it names, so the message shows by its field.
  const [seenIssues, setSeenIssues] = useState(editor.issues);
  if (seenIssues !== editor.issues) {
    setSeenIssues(editor.issues);
    const failed = ids.filter(
      (_, index) => countUnder(editor.issues, pathKey([...path, index])) > 0,
    );
    if (failed.length > 0) setOpen((now) => new Set([...now, ...failed]));
  }

  // Going to a field inside a closed item (the error summary, Go to field) opens it first.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const reveal = (event: Event) => {
      const target = event.target as Node;
      const index = [...element.children].findIndex((child) => child.contains(target));
      const itemId = ids[index];
      if (itemId) setOpen((now) => (now.has(itemId) ? now : new Set([...now, itemId])));
    };
    element.addEventListener(REVEAL_EVENT, reveal);
    return () => {
      element.removeEventListener(REVEAL_EVENT, reveal);
    };
  }, [ids]);

  const announce = (text: string) => {
    if (status.current) status.current.textContent = text;
  };
  /** After the next render: a row's own button, a new item's first control, or Add. */
  const focusLater = (selector: () => HTMLElement | null) => {
    // A timeout, not an animation frame: React Aria returns focus to a closed menu's button in one.
    setTimeout(() => {
      selector()?.focus();
    }, 0);
  };
  const moreButton = (itemId: string) =>
    document.getElementById(`${id}-more-${itemId}`)?.querySelector('button') ?? null;
  /** Once the list is drawn with it. */
  const focusLine = (index: number, end: 'start' | 'end') => {
    lines.focus(index, end);
  };
  const rowButton = (itemId: string) => () =>
    asRows ? document.getElementById(`${id}-row-${itemId}`) : moreButton(itemId);
  const update = (next: DataValue[]) => {
    const blank = asLines && next.at(-1) === '';
    const kept = blank ? next.slice(0, -1) : next;
    setBlankAt(blank ? kept.length : null);
    if (kept.length === held.length && kept.every((one, index) => one === held[index])) return;
    onChange(kept.length === 0 && !field.required ? undefined : kept);
  };
  /** A row's name and the muted words after it. */
  const rowOf = (entry: DataValue, index: number): { name: string; detail: string } => {
    if (kinds && item) return kindRow(entry, item);
    const { name, key } = itemSummary(entry, index, field);
    return { name, detail: item && asRows ? itemDetail(entry, item, key) : '' };
  };
  const nameAt = (index: number) => rowOf(items[index] ?? null, index).name;
  const kindNamed = (named: string) => kinds?.find((kind) => kind.value === named);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || disabled) return;
    const name = nameAt(from);
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved ?? null);
    const nextIds = [...ids];
    const [movedId = newItemId()] = nextIds.splice(from, 1);
    nextIds.splice(to, 0, movedId);
    setKept(nextIds);
    update(next);
    announce(`Moved ${name} to position ${String(to + 1)} of ${String(next.length)}.`);
    focusLater(rowButton(movedId));
  };
  const duplicate = (index: number) => {
    if (full) return;
    const copy = structuredClone(items[index] ?? null);
    const copyId = newItemId();
    setKept([...ids.slice(0, index + 1), copyId, ...ids.slice(index + 1)]);
    update([...items.slice(0, index + 1), copy, ...items.slice(index + 1)]);
    announce(`Duplicated ${nameAt(index)} as ${names.one} ${String(index + 2)}.`);
    focusLater(rowButton(copyId));
  };
  const remove = (index: number) => {
    const name = nameAt(index);
    const nextIds = ids.filter((_, i) => i !== index);
    const next = items.filter((_, i) => i !== index);
    setKept(nextIds);
    update(next);
    announce(`Removed ${name}.`);
    const neighbour = nextIds[Math.min(index, next.length - 1)];
    focusLater(neighbour ? rowButton(neighbour) : () => document.getElementById(`${id}-add`));
  };
  /** A new item at `at`: of `kind` in a list of kinds, otherwise empty. */
  const insertAt = (at: number, kind?: FieldVariant) => {
    if (full || disabled) return;
    const newId = newItemId();
    setKept([...ids.slice(0, at), newId, ...ids.slice(at)]);
    if (asRows) toggle(newId, true);
    const fresh = kind && item ? kindValue(item, kind) : emptyItem(item);
    update([...items.slice(0, at), fresh, ...items.slice(at)]);
    const position = `${names.one} ${String(at + 1)}`;
    announce(
      kind
        ? `Added ${kind.label}, ${position} of ${String(items.length + 1)}.`
        : `Added ${position}.`,
    );
    if (asLines) {
      focusLine(at, 'end');
      return;
    }
    focusLater(
      () =>
        document
          .getElementById(`${id}-panel-${newId}`)
          ?.querySelector<HTMLElement>('input, textarea, [contenteditable="true"], button') ??
        rowButton(newId)(),
    );
  };

  /**
   * Pictures at the end of the list. Those with words to write open, at the first one's.
   * A `late` one leaves focus alone: the editor has gone on to something else.
   */
  const addPictures = (paths: readonly string[], late: boolean) => {
    const added = paths.slice(0, max === undefined ? undefined : max - items.length);
    if (!item || disabled || added.length === 0) return;
    const newIds = added.map(() => newItemId());
    const picture = lead ?? item;
    const at: ValuePath = [...path, items.length, ...(lead ? [keyOf(lead)] : [])];
    const described = picture.children?.some((child) => keyOf(child) === 'alt') === true;
    // A plain image() has no alt text of its own, so its item's first words come next.
    const words = lead && item.children?.find((c) => !c.hidden && c.kind === 'string' && !own(c));
    setKept([...ids, ...newIds]);
    if (described || lead) setOpen((now) => new Set([...now, ...newIds]));
    update([
      ...items,
      ...added.map((file): DataValue => {
        const value = pictureValue(picture, file, editor.entryPath);
        if (!lead) return value;
        const fresh = emptyItem(item);
        return { ...(isPlainObject(fresh) ? fresh : {}), [keyOf(lead)]: value };
      }),
    ]);
    announce(`Added ${formatCount(added.length, several.one, several.many)}.`);
    if (late) return;
    // Once the dialog has gone: until then, the page beneath it can't take focus.
    focusWhenShown(
      described
        ? `${fieldId(at, idScope(editor))}-alt`
        : words
          ? fieldId([...path, items.length, keyOf(words)], idScope(editor))
          : `${id}-row-${newIds[0] ?? ''}`,
    );
  };

  const [dragged, setDragged] = useState<string | null>(null);
  const { dropProps, landing, clearLanding } = useRowDrop({
    type: DRAG_TYPE,
    list,
    from: dragged === null ? -1 : ids.indexOf(dragged),
    onMove: move,
  });
  /** Moves an item to another kind; one that would remove content waits for a confirmation. */
  const changeTo = (index: number, to: FieldVariant, confirmed = false) => {
    const itemId = ids[index];
    if (!item || !itemId || disabled) return;
    const entry = items[index] ?? null;
    const asides = setAside.current.get(itemId) ?? new Map<string, DataObject>();
    const change = changeKind(item, entry, to, asides.get(to.value));
    if (change.dropped.length > 0 && !confirmed) {
      setPending({ index, itemId, from: nameAt(index), to, dropped: change.dropped });
      return;
    }
    const from = variantFor(item, entry);
    if (from && isPlainObject(entry)) asides.set(from.value, entry);
    setAside.current.set(itemId, asides);
    update(items.map((one, i) => (i === index ? change.value : one)));
    announce(`Changed to ${to.label}. ${changeSummary(change)}`.trim());
    focusLater(rowButton(itemId));
  };
  const act = (index: number) => (action: string) => {
    if (action === 'up') move(index, index - 1);
    if (action === 'down') move(index, index + 1);
    if (action === 'duplicate') duplicate(index);
    if (action === 'remove') remove(index);
    const below = action.startsWith('below:') ? kindNamed(action.slice(6)) : undefined;
    if (below) insertAt(index + 1, below);
    const change = action.startsWith('change:') ? kindNamed(action.slice(7)) : undefined;
    if (change) changeTo(index, change);
  };
  // Rows are drawn again only when something they show changes, so they reach what the list
  // does now through this, never through a function made when they were last drawn.
  const now: ListActions = {
    move,
    act: (index, action) => {
      act(index)(action);
    },
    toggle,
    addPictures,
    menu: setMenuFor,
    dragStart: setDragged,
    dragEnd: () => {
      setDragged(null);
      clearLanding();
    },
  };
  const actions = useRef(now);
  useLayoutEffect(() => {
    actions.current = now;
    lines.connect({
      replace: (index, texts, cursor) => {
        // No more than the list may hold; the last one typed stays in its line.
        const room = max === undefined ? texts.length : max - items.length + 1;
        const fits = texts.slice(0, room);
        if (fits.length < texts.length) {
          announce(`At most ${formatCount(max ?? 0, names.one, names.many)}.`);
          if (fits.length < 2) return;
        }
        const last = index + fits.length - 1;
        setKept([
          ...ids.slice(0, index + 1),
          ...fits.slice(1).map(() => newItemId()),
          ...ids.slice(index + 1),
        ]);
        update([...items.slice(0, index), ...fits, ...items.slice(index + 1)]);
        focusLine(last, cursor);
      },
      drop: (index) => {
        setKept(ids.filter((_, i) => i !== index));
        update(items.filter((_, i) => i !== index));
        if (items.length > 1) focusLine(Math.max(index - 1, 0), 'end');
        else focusLater(() => document.getElementById(`${id}-add`));
      },
      step: (index, by) => {
        if (index + by < 0 || index + by >= items.length) return false;
        focusLine(index + by, by === 1 ? 'start' : 'end');
        lines.settle();
        return true;
      },
      tools: () => lines.toolbar?.querySelector<HTMLElement>('button')?.focus(),
    });
  });
  // After the lines themselves: each knows its place by now.
  useEffect(() => {
    lines.settle();
  });
  // An upload can end after the entry has gone from the screen.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const addLabel = `Add ${pictures ? several.many : names.one}`;
  const allOpen = items.length > 0 && ids.every((itemId) => open.has(itemId));
  return (
    <div className="relative flex flex-col gap-3">
      {asRows && items.length >= 3 && (
        <div className="-mt-1 flex justify-end">
          <Button
            variant="quiet"
            onPress={() => {
              setOpen(allOpen ? new Set() : new Set(ids));
            }}
          >
            {allOpen ? 'Close all' : 'Open all'}
          </Button>
        </div>
      )}
      {items.length === 0 && <p className="text-small text-content-muted">None yet.</p>}
      <LineFrame
        lines={asLines && items.length > 0 ? lines : null}
        label={`Formatting for ${field.label}`}
        helpId={`${id}-lines`}
        kinds={kindsOfLink}
        disabled={disabled}
      >
        <ol
          {...dropProps}
          ref={list}
          className={cx(
            'flex flex-col',
            asLines ? 'divide-y divide-border' : asRows ? 'gap-2' : 'gap-3',
          )}
        >
          {items.map((entry, index) => {
            const itemId = ids[index] ?? String(index);
            const { name, detail } = rowOf(entry, index);
            // Several rows can share a kind ("Card grid"), so its words go into the menu's name.
            const spoken = kinds && detail ? `${name}, ${detail}` : name;
            if (!item) return null;
            const menu: ItemMenuProps = {
              id,
              itemId,
              index,
              count: items.length,
              spoken,
              kinds,
              kind: kinds ? variantFor(item, entry)?.value : undefined,
              full,
              disabled,
              isOpen: menuFor === itemId,
              actions,
            };
            if (!asRows) {
              return (
                <li
                  key={itemId}
                  className={cx(
                    'flex',
                    asLines ? 'items-start gap-1 py-px pr-1' : 'items-end gap-2',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <Field
                      field={item}
                      path={[...path, index]}
                      label={`${capital(names.one)} ${String(index + 1)}`}
                      item={asLines ? 'line' : 'inline'}
                    />
                  </div>
                  <ItemMenu {...menu} />
                </li>
              );
            }
            const at = pathKey([...path, index]);
            return (
              <li key={itemId}>
                <ItemRow
                  {...menu}
                  field={item}
                  at={at}
                  path={path}
                  name={name}
                  detail={detail}
                  problems={countUnder(editor.issues, at)}
                  notes={countUnder(editor.notes, at)}
                  image={pictureOf(entry)}
                  isExpanded={open.has(itemId)}
                  entryPath={editor.entryPath}
                />
              </li>
            );
          })}
        </ol>
      </LineFrame>
      <LandingLine landing={landing} />
      <div className="flex flex-col items-start gap-1">
        {kinds && kinds.length > 1 ? (
          <Menu
            label={addLabel}
            trigger={
              <Button id={`${id}-add`} icon="add" isDisabled={disabled || full}>
                {addLabel}
              </Button>
            }
            items={kindItems(kinds, 'add')}
            onAction={(action) => {
              const kind = kindNamed(action.slice(4));
              if (kind) insertAt(items.length, kind);
            }}
          />
        ) : (
          <Button
            id={`${id}-add`}
            icon="add"
            isDisabled={disabled || full}
            onPress={() => {
              if (pictures) setPicking(true);
              else insertAt(items.length, kinds?.[0]);
            }}
          >
            {addLabel}
          </Button>
        )}
        {full && (
          <p className="text-small text-content-muted">
            At most {formatCount(max, names.one, names.many)}.
          </p>
        )}
      </div>
      <p ref={status} role="status" className="sr-only" />
      {pictures && (
        <PicturesPicker
          isOpen={picking}
          onOpenChange={setPicking}
          names={several}
          // "Upload tiles" would say the wrong thing: a tile is more than its picture.
          uploadLabel={`Upload ${lead ? 'images' : several.many}`}
          room={max === undefined ? Infinity : max - items.length}
          folder={uploadFolder(
            resolveMediaPath(pictureOf(items.at(-1) ?? null) ?? '', editor.entryPath),
            manifest.site.srcDir,
            editor.collection.name,
          )}
          onAdd={(paths, late = false) => {
            // Through the ref: an upload that ends as the dialog closes must add to the list as it is then.
            if (mounted.current) actions.current.addPictures(paths, late);
          }}
        />
      )}
      <Dialog
        title={pending ? `Change ${pending.from} to ${pending.to.label}?` : ''}
        role="alertdialog"
        isOpen={pending !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setPending(null);
        }}
      >
        {pending && (
          <>
            <p className="mb-6">
              {inWords(pending.dropped)} {pending.dropped.length === 1 ? 'has' : 'have'} no place in{' '}
              {pending.to.label}, so {pending.dropped.length === 1 ? 'it is' : 'they are'} removed.
              Changing back before you save brings {pending.dropped.length === 1 ? 'it' : 'them'}{' '}
              back.
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                onPress={() => {
                  setPending(null);
                  focusLater(rowButton(pending.itemId));
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onPress={() => {
                  setPending(null);
                  changeTo(pending.index, pending.to, true);
                }}
              >
                Change to {pending.to.label}
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}

/** Around a list of lines: one frame, with one toolbar. Nothing around any other list. */
function LineFrame({
  lines,
  label,
  helpId,
  kinds,
  disabled,
  children,
}: {
  lines: Lines | null;
  label: string;
  helpId: string;
  kinds: readonly LinkKind[];
  disabled: boolean;
  children: ReactNode;
}) {
  const toolbar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    lines?.showTools(toolbar.current);
  });
  if (!lines) return children;
  return (
    <LinesContext.Provider value={lines}>
      <div className="flex flex-col gap-2">
        <div
          role="group"
          aria-label="Lines"
          aria-describedby={disabled ? undefined : helpId}
          className={cx(
            'rounded-md border border-border-strong bg-surface-raised',
            disabled && 'opacity-60',
            focusFrame,
          )}
        >
          {!disabled && (
            <div ref={toolbar} className={stuckToolbar}>
              <LazyLineTools lines={lines} label={label} kinds={kinds} />
            </div>
          )}
          {children}
        </div>
        {!disabled && (
          <p id={helpId} className="text-small text-content-muted">
            Enter starts the next line. Escape moves to the formatting buttons.
          </p>
        )}
      </div>
    </LinesContext.Provider>
  );
}

/** What a list's rows can ask of it, as it is when they ask. */
type ListActions = {
  move: (from: number, to: number) => void;
  act: (index: number, action: string) => void;
  toggle: (itemId: string, expanded: boolean) => void;
  addPictures: (paths: readonly string[], late: boolean) => void;
  /** Opens an item's menu, or closes the open one. */
  menu: (itemId: string | null) => void;
  dragStart: (itemId: string) => void;
  dragEnd: () => void;
};

/** The kinds as menu items, each with its description: "Add below" and "Change to" open these. */
function kindItems(kinds: readonly FieldVariant[], prefix: string, except?: string): MenuItem[] {
  return kinds
    .filter((kind) => kind.value !== except)
    .map((kind) => ({
      id: `${prefix}:${kind.value}`,
      label: kind.label,
      ...(kind.description ? { description: kind.description } : {}),
    }));
}

type ItemMenuProps = {
  /** The list's own id, and the item's. */
  id: string;
  itemId: string;
  index: number;
  count: number;
  /** The item's name, as its menu says it. */
  spoken: string;
  /** In a list of kinds, the kinds and the item's own. */
  kinds: readonly FieldVariant[] | null;
  kind: string | undefined;
  full: boolean;
  disabled: boolean;
  isOpen: boolean;
  actions: RefObject<ListActions>;
};

function menuItems(props: ItemMenuProps): MenuItem[] {
  const { index, count, kinds, kind, full, disabled } = props;
  const moves: MenuItem[] = [
    { id: 'up', label: 'Move up', icon: 'move-up', isDisabled: disabled || index === 0 },
    {
      id: 'down',
      label: 'Move down',
      icon: 'move-down',
      isDisabled: disabled || index === count - 1,
    },
  ];
  const last: MenuItem[] = [
    { id: 'duplicate', label: 'Duplicate', icon: 'duplicate', isDisabled: disabled || full },
    { id: 'remove', label: 'Remove', icon: 'delete', isDanger: true, isDisabled: disabled },
  ];
  if (!kinds) return [...moves, ...last];
  const [only] = kinds;
  const below: MenuItem =
    kinds.length === 1 && only
      ? { id: `below:${only.value}`, label: 'Add below', icon: 'add' }
      : { id: 'below', label: 'Add below', icon: 'add', items: kindItems(kinds, 'below') };
  const others = kindItems(kinds, 'change', kind);
  return [
    ...moves,
    { ...below, isDisabled: disabled || full },
    ...(others.length > 0
      ? [
          {
            id: 'change',
            label: 'Change to',
            icon: 'change-kind' as const,
            isDisabled: disabled,
            items: others,
          },
        ]
      : []),
    ...last,
  ];
}

/** An item's "…": named for the item, so a list of them reads as "Actions for No second schema". */
const ItemMenu = memo(function ItemMenu(props: ItemMenuProps) {
  const { id, itemId, index, spoken, isOpen, actions } = props;
  // The kit's "…" button takes no id, so the wrapper carries one to find it by.
  return (
    <span id={`${id}-more-${itemId}`} className="flex shrink-0">
      <Menu
        label={`Actions for ${spoken}`}
        items={menuItems(props)}
        onAction={(action) => {
          actions.current.act(index, action);
        }}
        isOpen={isOpen}
        onOpenChange={(open) => {
          actions.current.menu(open ? itemId : null);
        }}
      />
    </span>
  );
});

function RowThumbnail({ src, entryPath }: { src: string; entryPath: string }) {
  const url = useFileUrl(src ? resolveMediaPath(src, entryPath) : null);
  return url ? (
    <img src={url} alt="" className="size-10 shrink-0 rounded-sm object-cover" />
  ) : (
    <span aria-hidden="true" className="size-10 shrink-0 rounded-sm bg-surface-sunken" />
  );
}

type ItemRowProps = ItemMenuProps & {
  /** The item's field, the list's path, and the item's own path as a key. */
  field: FieldModel;
  path: ValuePath;
  at: string;
  name: string;
  detail: string;
  problems: number;
  notes: number;
  image: string | null;
  isExpanded: boolean;
  entryPath: string;
};

/** Everything a row shows. Its list's path is written anew on each render, and `at` says the same. */
function sameRow(before: ItemRowProps, after: ItemRowProps): boolean {
  return (Object.keys(after) as (keyof ItemRowProps)[]).every(
    (key) => key === 'path' || before[key] === after[key],
  );
}

/**
 * One item: a row that names it and opens in place, with its "…" menu beside
 * it. Its fields read their own values, so typing in one draws a row again
 * only when the row's own words change.
 */
const ItemRow = memo(function ItemRow(props: ItemRowProps) {
  const { field, path, at, name, detail, problems, notes, image, isExpanded, entryPath, ...menu } =
    props;
  const { id, itemId, index, disabled, actions } = menu;
  const headingLevel = path.length === 1 ? 3 : null;
  const header = useRef<HTMLDivElement>(null);
  const [isDragging, setDragging] = useState(false);
  const trigger = (
    <RACButton
      slot="trigger"
      id={`${id}-row-${itemId}`}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.altKey && event.key === 'ArrowUp') {
          event.preventDefault();
          actions.current.move(index, index - 1);
        } else if (event.altKey && event.key === 'ArrowDown') {
          event.preventDefault();
          actions.current.move(index, index + 1);
        } else if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
          event.preventDefault();
          actions.current.menu(itemId);
        } else {
          // React Aria stops a button's keys unless told otherwise, and ⌘S listens on the window.
          event.continuePropagation();
        }
      }}
      className={cx(
        'flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md py-1 pl-2 text-left text-body text-content',
        focusRing,
      )}
    >
      {/* Turned at once: a transition here would hold back React Aria's focus moves. */}
      <Chevron className="shrink-0 -rotate-90 group-data-[expanded]:rotate-0" />
      {image !== null && <RowThumbnail src={image} entryPath={entryPath} />}
      {/* The name wins the room; the detail takes what's left. */}
      <span className="max-w-2/3 min-w-0 shrink-0 truncate">{name}</span>
      {/* Spoken as "No second schema, 3 points": the parts are apart on screen, not in words. */}
      {detail && (
        <span className="min-w-0 flex-1 truncate text-small text-content-muted">
          <span className="sr-only">,</span> {detail}
        </span>
      )}
      {problems > 0 && (
        <span className="shrink-0 text-small text-danger">
          <span className="sr-only">,</span> {formatCount(problems, 'problem', 'problems')}
        </span>
      )}
      {notes > 0 && (
        <span className="shrink-0 text-small text-content-muted">
          <span className="sr-only">,</span> {formatCount(notes, 'note', 'notes')}
        </span>
      )}
    </RACButton>
  );
  return (
    <Disclosure
      id={itemId}
      isExpanded={isExpanded}
      onExpandedChange={(expanded) => {
        actions.current.toggle(itemId, expanded);
      }}
      className={cx(
        'group rounded-md border border-border bg-surface-raised',
        isDragging && 'opacity-50',
      )}
    >
      {/*
       * Its own background, so the picture that follows a drag is the row as it looks.
       * A closed row answers the pointer, like the rows of a pane; an open one is a form.
       */}
      <div
        ref={header}
        className={cx(
          'flex items-center gap-1 rounded-md bg-surface-raised pr-1',
          !isExpanded && 'hover:bg-surface-sunken',
        )}
      >
        {!disabled && (
          <DragHandle
            type={DRAG_TYPE}
            itemId={itemId}
            header={header}
            onStart={() => {
              setDragging(true);
              actions.current.dragStart(itemId);
            }}
            onEnd={() => {
              setDragging(false);
              actions.current.dragEnd();
            }}
          />
        )}
        {headingLevel ? (
          <Heading level={headingLevel} className="m-0 min-w-0 flex-1">
            {trigger}
          </Heading>
        ) : (
          <div className="min-w-0 flex-1">{trigger}</div>
        )}
        <ItemMenu {...menu} />
      </div>
      <DisclosurePanel>
        <div id={`${id}-panel-${itemId}`} className="border-t border-border px-4 pt-3 pb-4">
          <Field field={field} path={[...path, index]} label={name} item="row" />
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}, sameRow);
