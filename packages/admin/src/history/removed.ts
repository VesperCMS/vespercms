import type { RemovedEntry } from '@vespercms/core';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { StudioApi } from '../app/api.ts';
import { useStudio } from '../app/context.tsx';
import { onEntriesChanged } from '../app/entries-changed.ts';
import { entryShownTo } from '../cloud/access.ts';

/*
 * A collection's deleted entries, read once for the list and for the one
 * open beside it. They're found by going back through the site's history,
 * so they come a stretch at a time, and a stretch can hold none.
 */

/** Stretches read for one press, before saying nothing was found so far. */
const STRETCHES = 5;

type Removed = {
  entries: RemovedEntry[];
  /** Where to go on from, or null at the site's beginning. */
  next: string | null;
  state: 'idle' | 'reading' | 'ready' | 'failed';
  message: string;
};

const EMPTY: Removed = { entries: [], next: null, state: 'idle', message: '' };

class RemovedStore {
  private readonly api: StudioApi;
  private readonly collection: string;
  private readonly listeners = new Set<() => void>();
  private round = 0;
  value = EMPTY;
  /** The one open beside the list, by its ID: reading goes on until it's found. */
  private wanted: string | undefined;

  constructor(api: StudioApi, collection: string) {
    this.api = api;
    this.collection = collection;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Says which one to look for; returns the way to stop. */
  want(id: string): () => void {
    this.wanted = id;
    return () => {
      this.wanted = undefined;
    };
  }

  private set(change: Partial<Removed>): void {
    this.value = { ...this.value, ...change };
    for (const listener of this.listeners) listener();
  }

  /** Reads on until something is found: the one wanted, or anything at all. */
  async read(options: { again?: boolean } = {}): Promise<void> {
    const { history } = this.api;
    if (!history || (this.value.state === 'reading' && !options.again)) return;
    const round = ++this.round;
    let entries = options.again ? [] : this.value.entries;
    let next = options.again || this.value.state === 'idle' ? undefined : this.value.next;
    if (next === null) return;
    this.set({ state: 'reading' });
    try {
      for (let i = 0; i < STRETCHES; i++) {
        const page = await history.removed(this.collection, next);
        if (round !== this.round) return;
        const known = new Set(entries.map((entry) => entry.path + '\n' + entry.id));
        const found = page.entries.filter((entry) => !known.has(entry.path + '\n' + entry.id));
        entries = [...entries, ...found];
        next = page.next ?? null;
        if (next === null) break;
        const { wanted } = this;
        if (wanted === undefined ? found.length > 0 : entries.some((one) => one.id === wanted))
          break;
      }
      this.set({ entries, next: next ?? null, state: 'ready' });
    } catch (error) {
      if (round !== this.round) return;
      this.set({
        state: 'failed',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

const stores = new WeakMap<StudioApi, Map<string, RemovedStore>>();

function storeOf(api: StudioApi, collection: string): RemovedStore {
  let byCollection = stores.get(api);
  if (!byCollection) {
    byCollection = new Map();
    stores.set(api, byCollection);
  }
  let store = byCollection.get(collection);
  if (!store) {
    store = new RemovedStore(api, collection);
    byCollection.set(collection, store);
  }
  return store;
}

/** The collection's deleted entries that this person may open, the latest first. */
export function useRemoved(
  collection: string,
  wanted?: string,
): Omit<Removed, 'next'> & { more: (() => void) | null } {
  const { api, cloud } = useStudio();
  const store = storeOf(api, collection);
  const value = useSyncExternalStore(store.subscribe, () => store.value);
  useEffect(() => {
    if (wanted === undefined) return;
    return store.want(wanted);
  }, [store, wanted]);
  useEffect(() => {
    // Read again each time the list is opened: someone may have deleted something since.
    if (store.value.state !== 'reading') void store.read({ again: true });
    return onEntriesChanged(collection, () => void store.read({ again: true }));
  }, [store, collection]);
  const entries = useMemo(
    () => value.entries.filter((entry) => entryShownTo(cloud, entry.path)),
    [value.entries, cloud],
  );
  const more = useCallback(() => void store.read(), [store]);
  return {
    entries,
    state: value.state,
    message: value.message,
    more: value.next === null ? null : more,
  };
}
