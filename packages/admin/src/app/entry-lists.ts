import type { EntrySummary } from '@vespercms/core';
import { useMemo, useSyncExternalStore } from 'react';
import type { StudioApi } from './api.ts';
import { useStudio } from './context.tsx';
import { onEntriesChanged } from './entries-changed.ts';

/*
 * Collections' entries, read once for every field that asks: a list of
 * twenty rows of text has twenty editors, and each needs the same names for
 * its links. Read again after a save; the last list stays up meanwhile.
 */

export type EntryList = {
  entries: readonly EntrySummary[];
  /** Read in full, so an entry that isn't here doesn't exist. */
  complete: boolean;
  loading: boolean;
};

const WAITING: EntryList = { entries: [], complete: false, loading: true };

class Entries {
  private list: EntryList = WAITING;
  private asked = 0;
  private readonly listeners = new Set<() => void>();
  private stop: (() => void) | null = null;
  private readonly api: StudioApi;
  private readonly collection: string;

  constructor(api: StudioApi, collection: string) {
    this.api = api;
    this.collection = collection;
  }

  readonly get = (): EntryList => this.list;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.stop === null) {
      // Nobody listened for saves while no field was showing.
      this.stop = onEntriesChanged(this.collection, this.refresh);
      this.refresh();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.stop?.();
      this.stop = null;
    };
  };

  private set(list: EntryList) {
    this.list = list;
    for (const listener of this.listeners) listener();
  }

  private readonly refresh = (): void => {
    const mine = ++this.asked;
    // Until the answer, an entry that isn't here may be the one just saved.
    if (this.list.complete) this.set({ ...this.list, complete: false });
    this.api.listEntries(this.collection).then(
      (entries) => {
        // An older answer mustn't replace a newer one.
        if (mine === this.asked) this.set({ entries, complete: true, loading: false });
      },
      () => {
        if (mine === this.asked) this.set({ ...this.list, loading: false });
      },
    );
  };
}

const stores = new WeakMap<StudioApi, Map<string, Entries>>();

function storeOf(api: StudioApi, collection: string): Entries {
  const all = stores.get(api) ?? new Map<string, Entries>();
  stores.set(api, all);
  const store = all.get(collection) ?? new Entries(api, collection);
  all.set(collection, store);
  return store;
}

/** Several stores as one: the same map until a list changes, or React would draw without end. */
function together(stores: readonly (readonly [string, Entries])[]) {
  let last: ReadonlyMap<string, EntryList> = new Map();
  return {
    subscribe: (listener: () => void) => {
      const stops = stores.map(([, store]) => store.subscribe(listener));
      return () => {
        for (const stop of stops) stop();
      };
    },
    get: () => {
      if (last.size !== stores.length || stores.some(([name, one]) => last.get(name) !== one.get()))
        last = new Map(stores.map(([name, store]) => [name, store.get()]));
      return last;
    },
  };
}

/** The entries of several collections, by collection. */
export function useEntryLists(collections: readonly string[]): ReadonlyMap<string, EntryList> {
  const { api } = useStudio();
  const key = [...new Set(collections)].sort().join('\n');
  const lists = useMemo(
    () =>
      together(
        (key === '' ? [] : key.split('\n')).map((name) => [name, storeOf(api, name)] as const),
      ),
    [api, key],
  );
  return useSyncExternalStore(lists.subscribe, lists.get);
}
