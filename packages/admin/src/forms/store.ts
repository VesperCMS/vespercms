import type { FormManifest } from '@vespercms/core';
import { useSyncExternalStore } from 'react';
import type { MailState } from './MailPreview.tsx';

/*
 * What the form editor and the preview beside it share, as the entry editor
 * and its preview do (preview/store.ts): the panes hold both, and neither
 * holds the other.
 */

export type FormPreviewState = {
  form: FormManifest;
  /** Shows what people see once they've sent it, in place of the questions. */
  sent: boolean;
  /** The name of the question open in the builder. */
  open: string | null;
  /** Shows the emails a submission sends, in place of the form. */
  mail?: MailState;
  /** Opens a question that was clicked; absent for a form that can't be changed here. */
  onChoose?: (name: string) => void;
};

let state: FormPreviewState | null = null;
const listeners = new Set<() => void>();

export function setFormPreview(next: FormPreviewState | null): void {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFormPreview(): FormPreviewState | null {
  return useSyncExternalStore(subscribe, () => state);
}

/** Whether a form is open, for the panes: they don't draw again at every key in it. */
export function useHasFormPreview(): boolean {
  return useSyncExternalStore(subscribe, () => state !== null);
}

/*
 * Which tab each open form is on, for the panes: a submission shows beside
 * the Submissions tab, and the preview beside the others. By name, and
 * forgotten when the form closes.
 */
const tabs = new Map<string, string>();
const tabListeners = new Set<() => void>();

export function setFormTab(form: string, tab: string | null): void {
  if (tab === null) tabs.delete(form);
  else tabs.set(form, tab);
  for (const listener of tabListeners) listener();
}

export function useFormTab(form: string | null): string | undefined {
  return useSyncExternalStore(
    (listener) => {
      tabListeners.add(listener);
      return () => tabListeners.delete(listener);
    },
    () => (form === null ? undefined : tabs.get(form)),
  );
}
