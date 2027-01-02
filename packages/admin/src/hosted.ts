import { HOSTED_ASSETS } from '@vespercms/core';
import type { HostedStudioSettings, ListDateFunction, Manifest, UrlEntry } from '@vespercms/core';
import { mountStudio } from './mount.tsx';
import type { WidgetLoader } from './types.ts';

/*
 * The hosted studio (Phase 4.6): the cloud's own build of the studio, on an
 * origin only one site uses, mounted with what that site's build published
 * under `_vesper/`. The cloud serves those files from the studio's own
 * origin, so no host needs CORS headers, and the site's code (its widgets,
 * `url` functions and schemas) runs there as it would at the site's /admin.
 */

/** `_vesper/studio.js`, as `buildStudioBundle` writes it. */
type SiteCode = {
  widgetNames?: readonly string[];
  loadWidgets?: () => Promise<Record<string, () => ReturnType<WidgetLoader>>>;
  loadMdxProps?: () => Promise<Record<string, unknown>>;
  loadUrlFunctions?: () => Promise<Readonly<Record<string, (entry: UrlEntry) => unknown>>>;
  loadListDates?: () => Promise<Readonly<Record<string, ListDateFunction>>>;
};

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url} answered ${String(response.status)}.`);
  return (await response.json()) as T;
}

/** Turns the site's code into the studio's options. A site without `vesper.config.ts` has none. */
export function siteCodeOptions(code: SiteCode | null): {
  widgets: Record<string, WidgetLoader>;
  loadMdxProps?: () => Promise<Record<string, unknown>>;
  loadUrlFunctions?: SiteCode['loadUrlFunctions'];
  loadListDates?: SiteCode['loadListDates'];
} {
  const load = code?.loadWidgets;
  const widgets: Record<string, WidgetLoader> = {};
  if (load) {
    for (const name of code.widgetNames ?? []) {
      widgets[name] = () =>
        load().then((all) => {
          const widget = all[name];
          if (!widget) throw new Error(`vesper.config.ts has no widget named ${name}.`);
          return widget();
        });
    }
  }
  return {
    widgets,
    ...(code?.loadMdxProps ? { loadMdxProps: code.loadMdxProps } : {}),
    ...(code?.loadUrlFunctions ? { loadUrlFunctions: code.loadUrlFunctions } : {}),
    ...(code?.loadListDates ? { loadListDates: code.loadListDates } : {}),
  };
}

export type { HostedStudioSettings };

/** Loads the site's published files and mounts the studio. Returns a function that unmounts it. */
export async function mountHostedStudio(
  element: Element,
  settings: HostedStudioSettings,
  /** This build's ID (vite.hosted.config.ts). */
  build?: string,
): Promise<() => void> {
  const manifest = await readJson<Manifest>(`${settings.files}manifest.json`);
  const [routes, code] = await Promise.all([
    readJson<[string, string][]>(`${settings.files}routes.json`).catch(() => []),
    // Missing when the site has no vesper.config.ts, or it couldn't be built.
    (
      import(
        /* @vite-ignore */ `${settings.files}studio.js?v=${manifest.hash.slice(0, 12)}`
      ) as Promise<SiteCode>
    ).catch(() => null),
  ]);
  const schemas = `${settings.files}schemas.js?v=${manifest.hash.slice(0, 12)}`;
  return mountStudio(element, {
    manifest,
    api: null,
    ...(build ? { build: { id: build, latest: `${HOSTED_ASSETS}build.json` } } : {}),
    ...siteCodeOptions(code),
    siteName: settings.siteName,
    siteUrl: settings.siteUrl,
    branding: settings.branding ?? null,
    routes,
    github: settings.github ? { ...settings.github, schemas } : null,
    cloud: settings.cloud ? { ...settings.cloud, schemas } : null,
  });
}
