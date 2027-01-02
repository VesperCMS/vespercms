import type { CloudStudioSettings } from '../cloud/protocol.ts';
import { brandLetterIcon, brandingCss, type StudioBranding } from './branding.ts';

/*
 * The hosted studio's page (Phase 4.6), which the cloud serves at each
 * site's studio host and the end-to-end tests' stand-in serves the same
 * way, so the two can't drift: the studio's assets under `/_studio/`, the
 * site's own published files under `/_vesper/`, and an import map that
 * gives the site's code (`_vesper/studio.js`) the studio's one React.
 */

/** The page's own brand styles, which the studio's Branding screen draws again as an admin chooses. */
export const BRAND_STYLE = 'vesper-brand';
/** Where the studio's own build is served on a studio host. */
export const HOSTED_ASSETS = '/_studio/';
/** Where the site's published files are served on a studio host. */
export const HOSTED_FILES = '/_vesper/';

/**
 * The bare names the site's code may import, and the studio's file for each.
 * `@vespercms/admin`'s hosted build writes exactly these.
 */
export const HOSTED_SHARED_MODULES = {
  react: 'react.js',
  'react/jsx-runtime': 'react-jsx-runtime.js',
  'react-dom': 'react-dom.js',
  'react-dom/client': 'react-dom-client.js',
} as const;

/** The site files a studio host serves, and nothing else under `_vesper/`. */
export const HOSTED_SITE_FILE =
  /^\/_vesper\/(manifest\.json|routes\.json|schemas\.js|studio\.js|studio-[\w-]+\.js)$/;

/** GitHub mode in the hosted studio: the repository, and the relay that signs editors in. */
export type HostedGitHubSettings = {
  owner: string;
  repo: string;
  branch: string;
  /** The site's folder inside the repository. */
  root: string;
  /** The relay's address: the cloud's app, or a test's stand-in. */
  relay: string;
  /** GitHub Enterprise Server's API, or a test double; GitHub's own when absent. */
  apiUrl?: string;
};

/** What a studio host hands the studio. */
export type HostedStudioSettings = {
  siteName: string;
  /** The site's production address, for "View site" and page links. */
  siteUrl: string;
  /** Where the site's `_vesper/` files are served on this origin, ending in a slash. */
  files: string;
  /** GitHub mode, the free way. */
  github?: HostedGitHubSettings | null;
  /** The cloud's drafts and publishing. */
  cloud?: CloudStudioSettings | null;
  /** The organization's colours and icon; without it, the studio is Vesper's. */
  branding?: StudioBranding | null;
};

export function hostedImportMap(): { imports: Record<string, string> } {
  return {
    imports: Object.fromEntries(
      Object.entries(HOSTED_SHARED_MODULES).map(([name, file]) => [
        name,
        `${HOSTED_ASSETS}${file}`,
      ]),
    ),
  };
}

/** JSON inside a `<script>`: nothing in it can end the element. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);
}

/**
 * Says so when the studio's own script can't be loaded, which would leave the
 * page blank: for most of a minute after an update, some of its files aren't
 * everywhere yet. Plain script, since nothing else has arrived to run.
 */
const NOT_LOADED = `
const root = document.getElementById('vesper-studio');
const words = document.createElement('p');
words.setAttribute('role', 'alert');
words.textContent = 'The studio couldn’t be loaded. If it was just updated, it’s ready within a minute.';
const again = document.createElement('button');
again.type = 'button';
again.textContent = 'Try again';
again.addEventListener('click', () => location.reload());
root.style.cssText = 'padding:2rem;display:grid;gap:1rem;justify-items:start';
root.replaceChildren(words, again);
`
  .trim()
  .replace(/\n/g, ' ');

/** The studio host's page for one site. */
export function hostedStudioPage(settings: HostedStudioSettings): string {
  const { branding } = settings;
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${escapeHtml(settings.siteName)} · Studio</title>`,
    `<link rel="stylesheet" href="${HOSTED_ASSETS}studio.css">`,
    // In the page itself, after the tokens, so the studio is never first drawn in Vesper's colours.
    ...(branding
      ? [
          `<style id="${BRAND_STYLE}">${brandingCss(branding)}</style>`,
          `<link rel="icon" href="${escapeHtml(branding.icon?.src ?? brandLetterIcon(settings.siteName, branding))}">`,
        ]
      : []),
    `<script type="importmap">${scriptJson(hostedImportMap())}</script>`,
    `<script type="application/json" id="vesper-settings">${scriptJson(settings)}</script>`,
    '</head>',
    '<body>',
    '<div id="vesper-studio"></div>',
    '<noscript><p>The studio needs JavaScript.</p></noscript>',
    `<script>function vesperNotLoaded() { ${NOT_LOADED} }</script>`,
    `<script type="module" src="${HOSTED_ASSETS}main.js" onerror="vesperNotLoaded()"></script>`,
    '</body>',
    '</html>',
  ].join('\n');
}
