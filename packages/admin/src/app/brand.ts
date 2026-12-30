import { BRAND_STYLE, brandLetterIcon, brandingCss, type StudioBranding } from '@vespercms/core';
import { useSyncExternalStore } from 'react';
import { useStudio } from './context.tsx';

/*
 * The studio's look as an admin changes it in Admin → Branding: the studio
 * itself is the picture of what they're choosing. The page arrives with its
 * brand's styles in it (core's hostedStudioPage), and this writes them again.
 */

/** Null until someone has changed the look on this page. */
let shown: { branding: StudioBranding | null } | null = null;
const listeners = new Set<() => void>();

/** Wears a look, or Vesper's own (null), until told otherwise. Nothing is saved. */
export function wearBranding(branding: StudioBranding | null, siteName: string): void {
  if (JSON.stringify(shown?.branding) === JSON.stringify(branding)) return;
  shown = { branding };
  let style = document.getElementById(BRAND_STYLE);
  if (!style) {
    style = document.createElement('style');
    style.id = BRAND_STYLE;
    document.head.append(style);
  }
  style.textContent = branding ? brandingCss(branding) : '';
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (branding) {
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.append(icon);
    }
    icon.href = branding.icon?.src ?? brandLetterIcon(siteName, branding);
  } else icon?.remove();
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The look the studio has now; null for Vesper's own. */
export function useBranding(): StudioBranding | null {
  const { branding } = useStudio();
  const now = useSyncExternalStore(subscribe, () => shown);
  return now ? now.branding : (branding ?? null);
}
