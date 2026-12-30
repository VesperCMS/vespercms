import type { PreviewField } from '@vespercms/core';
import { useSyncExternalStore } from 'react';

/*
 * What the entry editor and the preview beside it share (spec §6.12). The
 * preview outlives any one entry: choosing text from another entry opens
 * that entry's form while the page stays as it is. So neither holds the
 * other, and this small store sits between them.
 */

/** Wide enough for the form and a page worth looking at. */
export const PREVIEW = '(min-width: 72rem)';

/** The open entry, as the preview needs it. */
export type PreviewEntry = {
  collection: string;
  id: string;
  /** Its page on the site, or null when it has none (a singleton, a list of people). */
  url: string | null;
  /** Its text now and as last saved, by path. */
  text: Record<string, string>;
  saved: Record<string, string>;
};

/** A place chosen on the page, waiting for its entry's form. */
export type Chosen = { field: PreviewField; text?: string };

type State = { on: boolean; asked: boolean; entry: PreviewEntry | null; chosen: Chosen | null };

const KEY = 'vesper:preview';

function readOn(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

let state: State = { on: readOn(), asked: false, entry: null, chosen: null };
const listeners = new Set<() => void>();

function set(change: Partial<State>): void {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

/** Kept per viewer, in this browser. */
export function setPreviewOn(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // For this visit only.
  }
  set({ on, asked: true });
}

export function setPreviewEntry(entry: PreviewEntry | null): void {
  set({ entry });
}

export function setChosen(chosen: Chosen | null): void {
  set({ chosen });
}

export function previewState(): State {
  return state;
}

export function onPreviewChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * One part of it. The entry's text changes with every key, so whatever read
 * the whole state would be drawn again each time, the form included.
 */
export function usePreview<T extends string | boolean | Chosen | null>(
  pick: (state: State) => T,
): T {
  return useSyncExternalStore(onPreviewChange, () => pick(state));
}

/**
 * Whether the preview shows. A browser remembers it for next time in local
 * mode. In the cloud it only shows once someone has pressed Preview in this
 * visit: showing it starts a copy of the site, which costs money while it
 * runs, and opening a page must never do that by itself.
 */
export function usePreviewOn(cloud: boolean): boolean {
  return usePreview((now) => now.on && (now.asked || !cloud));
}
