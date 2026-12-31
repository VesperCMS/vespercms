import type { SiteSettings } from '@vespercms/core';
import { useEffect, useSyncExternalStore } from 'react';
import { useStudio } from '../app/context.tsx';
import type { SettingName } from '../app/router.ts';
import type { SettingsSnapshot, SettingsStore } from '../cloud/site-settings.ts';

export const SETTING_LABELS: Record<SettingName, string> = {
  email: 'Email and spam',
  branding: 'Branding',
  addresses: 'Addresses',
  schedule: 'Scheduled publishing',
  repository: 'Repository',
  updates: 'Updates',
};

export type SettingProps = { store: SettingsStore; settings: SiteSettings };

const NONE: SettingsSnapshot = { settings: null, failed: null };
const nothing = () => () => undefined;

/** The site's settings, read as a screen opens and again when someone comes back from Vesper's window. */
export function useSettings(): SettingsSnapshot & { store: SettingsStore | null } {
  const store = useStudio().cloud?.settings ?? null;
  const snapshot = useSyncExternalStore(store?.subscribe ?? nothing, store?.get ?? (() => NONE));
  useEffect(() => {
    if (!store) return;
    const read = () => void store.refresh();
    read();
    window.addEventListener('focus', read);
    return () => {
      window.removeEventListener('focus', read);
    };
  }, [store]);
  return { ...snapshot, store };
}
