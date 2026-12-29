import { createContext, useContext } from 'react';
import type { LinkedItem } from './store.ts';

/** Which form this is among those open side by side (linked/store.ts). */
export type FormPlace = {
  /** 0 for the entry the address names. */
  depth: number;
  /** The linked item this form edits; absent for the entry itself. */
  item?: LinkedItem;
  /** Other forms are open too. */
  shared: boolean;
  /** The form being worked in: it has the screen's primary button. */
  front: boolean;
  /** Kept in the page but out of sight, behind its strip or another form. */
  covered: boolean;
};

export const ALONE: FormPlace = { depth: 0, shared: false, front: true, covered: false };

export const FormPlaceContext = createContext<FormPlace>(ALONE);

export function useFormPlace(): FormPlace {
  return useContext(FormPlaceContext);
}

/** Starts every id in a linked form, so two forms never share one. Undefined for the entry itself. */
export function formScope(depth: number): string | undefined {
  return depth === 0 ? undefined : `linked${String(depth)}`;
}
