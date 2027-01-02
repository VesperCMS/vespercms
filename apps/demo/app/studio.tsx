import type { Manifest } from '@vespercms/core';
import { mountStudio, type StudioOptions } from '@vespercms/admin';
// The studio's own modules, by path: the demo stands where the cloud's gate
// does (cloud/CloudGate.tsx), which no site may reach, so the package doesn't
// export them.
import '../../../packages/admin/src/studio.css';
import { connect, contentFiles } from '../../../packages/admin/src/cloud/connection.ts';
import { setPreviewOn } from '../../../packages/admin/src/preview/store.ts';
import { ADMIN, DemoClient } from './client.ts';
import { inThisBrowser } from './keep.ts';
import { Demo, SITE_NAME, YOU, type Files } from './store.ts';
import { SITE, onTheSite, type DemoShell } from './window.ts';

/*
 * The studio as a hosted one is, for a site admin who has just signed in,
 * with the made-up site in place of the cloud.
 */

/**
 * What a studio can be given that the made-up site has no use for. Anything
 * else the studio learns to take has to be given below, or added here: the
 * type check fails until it is, so a new part of the studio can't be missing
 * from the demo without anyone deciding it.
 */
type NotHere =
  | 'widgets'
  | 'loadMdxProps'
  | 'loadUrlFunctions'
  | 'loadListDates'
  | 'branding'
  | 'github'
  | 'cloud';

const shell = window.parent.vesperDemo as DemoShell | undefined;
let demo: Demo | null = null;
window.vesperDemo = { shows: 'drafts', demo: () => demo };

async function readJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}.`);
  return (await response.json()) as T;
}

async function readSeed(): Promise<Files> {
  const list = await readJson<{ path: string; file: string }[]>('/seed.json');
  return Promise.all(
    list.map(async ({ path, file }): Promise<Files[number]> => {
      const response = await fetch(file);
      if (!response.ok) throw new Error(`${file} answered ${response.status}.`);
      return [path, new Uint8Array(await response.arrayBuffer())];
    }),
  );
}

/**
 * Where a link or a window the studio opens leads: the site shows in the
 * demo's own window, and Vesper's pages for keys, accounts and the like
 * aren't there. True when it was dealt with here.
 */
function leads(address: string): boolean {
  const url = new URL(address, window.location.href);
  if (url.origin !== window.location.origin) return false;
  if (onTheSite(url)) shell?.visit(url.pathname);
  else shell?.switchedOff();
  return true;
}

const openWindow = window.open.bind(window);
window.open = (address, ...rest) =>
  address !== undefined && leads(String(address)) ? null : openWindow(address, ...rest);
document.addEventListener(
  'click',
  (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    const href = link?.getAttribute('href') ?? '#';
    if (!link || href.startsWith('#') || /^(blob|data):/.test(href)) return;
    if (link.hasAttribute('download') || !leads(href)) return;
    event.preventDefault();
    event.stopPropagation();
  },
  true,
);

async function start(element: HTMLElement, around: DemoShell): Promise<void> {
  const [manifest, seed] = await Promise.all([
    readJson<Manifest>('/_vesper/manifest.json'),
    readSeed(),
  ]);
  const here = await Demo.open(manifest, seed, inThisBrowser);
  demo = here;
  const settings = {
    project: 'site_demo',
    app: `${window.location.origin}/switched-off`,
    api: `${window.location.origin}/switched-off`,
    schemas: '/_vesper/schemas.js',
    preview: true,
  };
  const { api, connection } = connect({
    settings,
    client: new DemoClient(here, settings),
    user: YOU,
    member: ADMIN,
    siteName: SITE_NAME,
    forms: 'all',
    manifest,
    loadMdxProps: () => Promise.resolve({}),
    routes: [],
  });
  await connection.drafts.check();
  void connection.submissions?.refresh();
  void connection.storage.warm(contentFiles(manifest)).catch(() => undefined);
  here.subscribe(() => void connection.submissions?.refresh());

  // The preview costs nothing here, so unlike the cloud's it's on from the start.
  setPreviewOn(true);
  if (window.location.hash.length < 2) window.history.replaceState(null, '', '#/c/pages/e/index');
  const build = document.querySelector<HTMLMetaElement>('meta[name="vesper-build"]')?.content;
  mountStudio(element, {
    manifest,
    api,
    connection,
    // An open demo then offers the newest studio, as an open studio does.
    build: { id: build ?? '', latest: '/build.json' },
    siteName: SITE_NAME,
    siteUrl: `${window.location.origin}${SITE}`,
    routes: [],
    preview: true,
    account: {
      label: YOU.name,
      name: YOU.name,
      description: 'Trying Vesper on a made-up site',
      signOutLabel: 'Start over',
      signOut: () => {
        around.startOver();
      },
      signInAgain: () => undefined,
      expired: false,
    },
  } satisfies StudioOptions & Record<Exclude<keyof StudioOptions, NotHere>, unknown>);
  around.ready(here);
}

const element = document.getElementById('vesper-studio');
// On its own, this page has no bar to say what it is: the demo is the page around it.
if (!shell) window.location.replace('/');
else if (element)
  start(element, shell).catch((error: unknown) => {
    console.error(error);
    shell.failed();
  });
