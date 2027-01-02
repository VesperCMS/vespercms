import { keepUnsavedChanges } from './router.ts';

/*
 * Loading the page again on purpose, for a newer studio. What can be kept on
 * this device is kept first, and the page then goes without the browser's
 * own question; anything that can't be is asked about.
 */

let refreshing = false;

/** The page is being loaded again on purpose: what's unsaved has been kept, or given up. */
export const isRefreshing = (): boolean => refreshing;

export function refreshNow(
  reload = () => {
    window.location.reload();
  },
): void {
  refreshing = true;
  reload();
}

/** Keeps what's unsaved and loads the page again, or answers false: something would be lost. */
export async function refreshKeeping(reload?: () => void): Promise<boolean> {
  if (!(await keepUnsavedChanges())) return false;
  refreshNow(reload);
  return true;
}
