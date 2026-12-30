import type { EntryVersion } from '@vespercms/core';
import { useSyncExternalStore } from 'react';
import type { FormState } from '../editor/reconcile.ts';

/*
 * The history beside an entry, and the version chosen in it (DECISIONS.md,
 * "History comes from git in every mode"). The pane lists the versions and
 * the entry's own form shows the chosen one, so neither holds the other, and
 * this small store sits between them, as the preview's does. It isn't in the
 * address: a reload comes back to the entry as it is now.
 */

/** Wide enough for the entry and its history side by side; narrower, one at a time. */
export const BESIDE = '(min-width: 58rem)';

/** The menu button that opens the history, which gets focus back when it closes. */
export const HISTORY_FROM = '[data-form="0"] [data-more-actions] button';

/** What has a history: an entry of a collection. */
export type Subject = { collection: string; id: string };

/** What the pane needs to know of the open entry as it is now. */
export type Now = Subject & {
  title: string;
  /** What's in the form that no version has yet, in words, or null when there's nothing. */
  unpublished: { word: string; rest: string } | null;
  /** The site shows it, so the latest version is what visitors see. */
  live: boolean;
  /** The entry's own version, as it was last read or saved. */
  version: string | null;
  /** And what it held then. */
  saved: FormState;
};

type State = { open: Subject | null; shown: EntryVersion | null; now: Now | null };

let state: State = { open: null, shown: null, now: null };
const listeners = new Set<() => void>();

function set(change: Partial<State>): void {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

export const sameSubject = (a: Subject | null, b: Subject | null): boolean =>
  a !== null && b !== null && a.collection === b.collection && a.id === b.id;

export function openHistory(subject: Subject): void {
  set({ open: subject, shown: null });
}

export function closeHistory(): void {
  if (state.open !== null) set({ open: null, shown: null });
}

/** Shows a version in the entry's form, or the entry as it is now (null). */
export function showVersion(version: EntryVersion | null): void {
  set({ shown: version });
}

/** Said by the open entry's form as it changes. */
export function setNow(now: Now | null): void {
  set({ now });
}

export function useHistory<T>(pick: (state: State) => T): T {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => pick(state),
  );
}
