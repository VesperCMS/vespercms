import type { Demo } from './store.ts';

/*
 * How the demo's three pages know each other. They share one origin, and the
 * studio's page holds the site (`Demo`), because core checks for its own
 * window's byte arrays. The outer page (shell.ts) holds the studio's and the
 * published site's; the studio's Preview holds the site again, with drafts.
 */
export type DemoWindow = {
  /** What a page of the site inside this window shows: the preview has the drafts. */
  shows: 'drafts' | 'published';
  /** The site, once it's ready. */
  demo: () => Demo | null;
};

/** What the studio's page asks of the page around it. */
export type DemoShell = DemoWindow & {
  ready: (demo: Demo) => void;
  failed: () => void;
  /** Shows the published site, at an address on it. */
  visit: (path: string) => void;
  startOver: () => void;
  /** Says that a part of the studio needs a real site. */
  switchedOff: () => void;
};

declare global {
  interface Window {
    vesperDemo?: DemoWindow;
  }
}

/** Where the made-up site is: Astro's `base` in astro.config.mjs. */
export const SITE = '/site/';
export const onTheSite = (url: URL): boolean =>
  url.origin === window.location.origin && url.pathname.startsWith(SITE);
