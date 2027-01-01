import { useSyncExternalStore } from 'react';
import { parseRoute, type Route } from '../app/router.ts';
import type { ValuePath } from '../editor/values.ts';

/*
 * Items opened from an entry's relation fields, each in a pane of its own
 * beside the form that opened it (DECISIONS.md, "A linked item opens beside
 * its entry"). The first form is the route's; these stack after it. They
 * aren't in the address: a reload comes back to the entry alone.
 *
 * A form is known by its depth: 0 is the entry the route opened, 1 the item
 * opened from it, and so on.
 */

export type LinkedItem = {
  /** Which opening of a pane this is, so opening another item draws a new form. */
  key: number;
  collection: string;
  /** Null until a new item is first saved. */
  id: string | null;
  /** What was typed in the field, for a new item's title. */
  name?: string;
  /** What the item is to the entry: its field's label, "Venue", where the field holds just one. */
  kind?: string;
  /** The label of the field it was opened from. */
  field?: string;
  /**
   * Where a new item goes in the form that asked for it, once it's saved.
   * With `place`, into the middle of a field's text: the field takes it itself.
   */
  into?: { path: ValuePath; many: boolean; place?: string };
  /** The control that opened it, which gets focus back. */
  from: string;
};

/** A new item that has been saved, waiting for the form that asked for it. */
export type Picked = {
  depth: number;
  path: ValuePath;
  many: boolean;
  /** The field that puts it in its own text (`LinkedItem.into`). */
  place?: string;
  id: string;
};

type State = {
  /** The entry these belong to, as routes: two while a new entry is given its address. */
  owners: readonly string[];
  items: readonly LinkedItem[];
  /** The form brought to the front by its strip; the deepest when null. */
  front: number | null;
  picked: readonly Picked[];
  /** A change that would lose unsaved work, waiting for an answer. */
  asking: (() => void) | null;
};

const EMPTY: State = { owners: [], items: [], front: null, picked: [], asking: null };
let state: State = EMPTY;
let keys = 0;
const listeners = new Set<() => void>();
const unsaved = new Map<number, () => boolean>();

function set(change: Partial<State>): void {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

/** The state as it stands, for code outside a component. */
export const linkedState = (): State => state;

export function useLinked(): State {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, linkedState);
}

const titles = new Map<number, string>();

/** What the form at `depth` is called, kept apart from the state: it changes on every key. */
export function nameForm(depth: number, title: string): void {
  titles.set(depth, title);
}

/** Read as a form's strip is drawn. A folded form isn't typed in, so its name holds still. */
export function formTitle(depth: number): string | undefined {
  return titles.get(depth);
}

export const ownerOf = (route: Route): string => JSON.stringify(route);
const here = () => ownerOf(parseRoute(window.location.hash));

/** The items open beside this route's entry: none once another entry is opened. */
export function itemsFor(from: State, route: Route): readonly LinkedItem[] {
  return from.owners.includes(ownerOf(route)) ? from.items : [];
}

/** A linked form's own unsaved-changes check. Returns the way to stop. */
export function watchUnsaved(depth: number, check: () => boolean): () => void {
  unsaved.set(depth, check);
  return () => {
    if (unsaved.get(depth) === check) unsaved.delete(depth);
  };
}

/** Does `change`, asking first when a form deeper than `depth` has unsaved changes. */
function whenSafe(depth: number, change: () => void): void {
  const atRisk = [...unsaved].some(([at, check]) => at > depth && check());
  if (atRisk) set({ asking: change });
  else change();
}

/** Opens an item beside the form at `depth`, in place of anything already open there. */
export function openLinked(depth: number, item: Omit<LinkedItem, 'key'>): void {
  whenSafe(depth, () => {
    const owner = here();
    const kept = state.owners.includes(owner);
    set({
      owners: kept ? state.owners : [owner],
      items: [...(kept ? state.items.slice(0, depth) : []), { ...item, key: ++keys }],
      front: null,
      asking: null,
      picked: kept ? state.picked : [],
    });
  });
}

/** Closes the item at `depth` and any opened from it. */
export function closeLinked(depth: number): void {
  whenSafe(depth - 1, () => {
    set({ items: state.items.slice(0, depth - 1), front: null, asking: null });
  });
}

export function answerAsking(leave: boolean): void {
  const change = state.asking;
  set({ asking: null });
  if (leave) change?.();
}

export function bringForward(depth: number): void {
  set({ front: depth });
}

/** The item at `depth` was saved: a new one is handed to the form that asked for it, and closed if it's done. */
export function linkedSaved(depth: number, id: string, { close = false } = {}): void {
  const item = state.items[depth - 1];
  if (!item) return;
  const { into, ...rest } = item;
  set({
    items: close
      ? state.items.slice(0, depth - 1)
      : state.items.map((other, index) => (index === depth - 1 ? { ...rest, id } : other)),
    ...(close ? { front: null } : {}),
    picked: into ? [...state.picked, { depth: depth - 1, id, ...into }] : state.picked,
  });
}

/** Called once what was picked is in: by the form at `depth`, or by the field at `place` in it. */
export function takePicked(depth: number, place?: string): void {
  const rest = state.picked.filter((picked) => picked.depth !== depth || picked.place !== place);
  if (rest.length < state.picked.length) set({ picked: rest });
}

/** A new entry is about to get its own address: what's open beside it stays open. */
export function keepLinkedFor(route: Route): void {
  if (state.owners.includes(here())) set({ owners: [here(), ownerOf(route)] });
}

/** True when going to `route` keeps the linked forms open, so nothing in them is lost. */
export function staysOpenAt(route: Route): boolean {
  return state.owners.includes(ownerOf(route));
}

/** Forgets everything: another entry was opened. */
export function clearLinked(): void {
  if (state !== EMPTY) {
    state = EMPTY;
    for (const listener of listeners) listener();
  }
}
