import {
  DEFAULT_URL_SETTINGS,
  decodeData,
  entryUrlKey,
  formatUrl,
  type CollectionManifest,
  type DataObject,
  type Manifest,
} from '@vespercms/core';
import { useEffect, useState } from 'react';
import { siteZone } from '../schedule/times.ts';
import { entryState } from '../screens/status.tsx';
import { useStudio } from './context.tsx';
import { useLoad } from './load.ts';

/**
 * The entry's page on the site, from the collection's URL pattern (spec
 * §6.15.1), written as the site writes it: base, trailing slash and all. A
 * function-form pattern runs only where vesper.config.ts is loaded, so
 * those entries have no "View on site" here.
 */
export function pageUrl(
  collection: CollectionManifest,
  id: string,
  data: DataObject,
  manifest: Manifest,
): string | null {
  const pattern = collection.presentation.url;
  if (typeof pattern !== 'string') return null;
  const settings = manifest.site.urls ?? {
    ...DEFAULT_URL_SETTINGS,
    ...(manifest.site.timeZone ? { timeZone: manifest.site.timeZone } : {}),
  };
  const key = entryUrlKey(pattern, { id, collection: collection.name, data }, settings);
  return key === null ? null : formatUrl(key, settings);
}

/**
 * A function-form URL's page address, from the site's page list (spec
 * §6.15.1), looked up again after each save. Null for a string pattern,
 * which the editor works out itself, and while the list loads.
 */
export function useFunctionUrl(
  collection: CollectionManifest,
  id: string | null,
  version: string | null,
): string | null {
  const { api } = useStudio();
  const wanted = typeof collection.presentation.url === 'object' && id !== null;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    api.listPages().then(
      (pages) => {
        if (!live) return;
        setUrl(pages.find((p) => p.collection === collection.name && p.id === id)?.url ?? null);
      },
      () => {
        // Without the list there's no address to show; the rest of the editor works as usual.
      },
    );
    return () => {
      live = false;
    };
  }, [api, wanted, collection.name, id, version]);
  return wanted ? url : null;
}

/**
 * A page's address, a path, on the site itself: a hosted studio has an
 * origin of its own, so the path alone would open the studio. In local mode
 * `siteUrl` is a path too, and the site is on the studio's origin.
 */
export function onSite(url: string, siteUrl = '/'): string {
  return new URL(url, new URL(siteUrl, window.location.href)).href;
}

/**
 * The page's full address, to paste anywhere. A hosted studio knows where
 * the site is, which Astro's `site` may not say yet: a site that hasn't
 * moved to its domain names the one it will have. In local mode it's on
 * Astro's `site` when the site sets one, so the link is the live one.
 */
export function pageAddress(url: string, siteUrl: string | undefined, manifest: Manifest): string {
  const site = manifest.site.urls?.site;
  const hosted = siteUrl !== undefined && URL.canParse(siteUrl);
  return onSite(url, hosted ? siteUrl : (site ?? '/'));
}

/**
 * The page of an entry that was just published, to look at. Null while it's
 * worked out, and for one with no page to see: a draft, or one waiting for
 * its time.
 */
export function usePublishedPage(entry: { collection: string; id: string } | null): string | null {
  const { api, collection: named, manifest, siteUrl } = useStudio();
  const collection = entry ? named(entry.collection) : undefined;
  const [load] = useLoad(async () => {
    if (!entry || !collection?.presentation.url || siteUrl === undefined) return null;
    const data = decodeData((await api.readEntry(collection.name, entry.id)).data);
    const state = entryState(
      collection,
      { draft: data.draft === true, times: data },
      { zone: siteZone(manifest).zone, cloud: true },
    );
    if (state?.word !== 'Live') return null;
    const url =
      typeof collection.presentation.url === 'string'
        ? pageUrl(collection, entry.id, data, manifest)
        : ((await api.listPages()).find(
            (page) => page.collection === collection.name && page.id === entry.id,
          )?.url ?? null);
    return url === null ? null : onSite(url, siteUrl);
  }, JSON.stringify(entry));
  return load.state === 'ready' ? load.value : null;
}
