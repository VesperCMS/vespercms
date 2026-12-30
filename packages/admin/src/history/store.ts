import type { EntryVersion, FormFile, FormVersion } from '@vespercms/core';
import { useSyncExternalStore } from 'react';
import { parseRoute } from '../app/router.ts';
import { FORMS } from '../forms/access.ts';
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
export const HISTORY_FROM =
  '[data-form="0"] [data-more-actions] button, [data-builder-actions] button';

/** What has a history: an entry of a collection, or a form by its name in `FORMS`. */
export type Subject = { collection: string; id: string };

/** A version of an entry, or of a form. */
export type AnyVersion = EntryVersion | FormVersion;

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
  saved: FormState | FormFile;
};

/** An entry just brought back after it was deleted, for its form to say so. */
export type Returned = Subject & { day: string };

type State = {
  open: Subject | null;
  shown: AnyVersion | null;
  now: Now | null;
  returned: Returned | null;
};

let state: State = { open: null, shown: null, now: null, returned: null };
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
export function showVersion(version: AnyVersion | null): void {
  set({ shown: version });
}

/** Said by the open entry's form as it changes. */
export function setNow(now: Now | null): void {
  set({ now });
}

/** Said until the studio goes somewhere else than the entry that came back. */
export function setReturned(returned: Returned): void {
  set({ returned });
  const moved = () => {
    const route = parseRoute(window.location.hash);
    if (route.screen === 'edit' && sameSubject(route, returned)) return;
    if (route.screen === 'form' && returned.collection === FORMS && route.name === returned.id)
      return;
    window.removeEventListener('hashchange', moved);
    if (state.returned === returned) set({ returned: null });
  };
  window.addEventListener('hashchange', moved);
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
