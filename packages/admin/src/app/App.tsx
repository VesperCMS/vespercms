import type { CollectionManifest } from '@vespercms/core';
import { Button, Dialog } from '@vespercms/ui';
import { lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Unavailable } from '../screens/Unavailable.tsx';
import { ChangesProvider } from '../cloud/changes.tsx';
import { CloudGate } from '../cloud/CloudGate.tsx';
import { GitHubGate } from '../github/GitHubGate.tsx';
import { readSession } from '../github/session.ts';
import { widgetContent } from '../editor/widget-content.ts';
import type { StudioOptions, WidgetComponent, WidgetLoader } from '../types.ts';
import { StudioContext, VESPER_NAME, type Studio } from './context.tsx';
import { useMediaQuery } from './media.ts';
import { NavigationContext } from './navigation.ts';
import { PANES, PaneShell } from './panes.tsx';
import { useRouter, type Route } from './router.ts';

const NO_WIDGETS: Record<string, WidgetLoader> = {};
const NO_PROPS = (): Promise<Record<string, unknown>> => Promise.resolve({});
const NO_DATES = (): Promise<Record<string, never>> => Promise.resolve({});

export function App({
  manifest,
  api,
  widgets = NO_WIDGETS,
  loadMdxProps = NO_PROPS,
  siteName = VESPER_NAME,
  siteUrl,
  branding,
  github,
  routes,
  loadUrlFunctions,
  loadListDates = NO_DATES,
  account,
  cloud,
  connection,
  preview = false,
}: StudioOptions) {
  const { route, pending, leave, stay } = useRouter(Boolean(api));
  const panes = useMediaQuery(PANES);
  const navigation = useNavigationCount(route);
  useFreshForms(route);

  const studio = useMemo<Studio | null>(() => {
    if (!api) return null;
    const byName = new Map<string, CollectionManifest>(
      manifest.collections.map((c) => [c.name, c]),
    );
    return {
      manifest,
      api,
      widgets: lazyWidgets(widgets),
      widgetContent: widgetContent(api),
      loadMdxProps,
      loadListDates,
      siteName,
      siteUrl,
      ...(branding ? { branding } : {}),
      ...(preview && siteUrl !== undefined ? { preview } : {}),
      collection: (name) => byName.get(name),
      ...(account ? { account } : {}),
      ...(connection ? { cloud: connection } : {}),
    };
  }, [
    manifest,
    api,
    widgets,
    loadMdxProps,
    loadListDates,
    siteName,
    siteUrl,
    branding,
    account,
    connection,
    preview,
  ]);

  // Stable, so the gate keeps one GitHub API for the whole visit.
  const gateOptions = useMemo(
    () => ({
      manifest,
      widgets,
      loadMdxProps,
      loadListDates,
      siteName,
      ...(branding ? { branding } : {}),
      ...(siteUrl !== undefined ? { siteUrl } : {}),
      ...(routes ? { routes } : {}),
      ...(loadUrlFunctions ? { loadUrlFunctions } : {}),
    }),
    [
      manifest,
      widgets,
      loadMdxProps,
      loadListDates,
      siteName,
      siteUrl,
      branding,
      routes,
      loadUrlFunctions,
    ],
  );

  if (!studio) {
    // Sign in first, then this same App with the cloud or GitHub as its back end.
    // The cloud's gate offers GitHub too; once GitHub is chosen, its own gate takes over.
    if (cloud && !(github && gitHubChosen()))
      return <CloudGate settings={cloud} github={github ?? null} options={gateOptions} />;
    if (github) return <GitHubGate settings={github} options={gateOptions} />;
    return <Unavailable siteName={siteName} />;
  }

  // Wide: panes, full width; narrow: one screen at a time (app/panes.tsx).
  const screen = <PaneShell route={route} studio={studio} wide={panes} />;
  return (
    <StudioContext.Provider value={studio}>
      <NavigationContext.Provider value={navigation}>
        {/* The cloud's Changes drawer, reachable from every screen (spec §7.4). */}
        {connection ? (
          <ChangesProvider linked={route.screen === 'changes'}>{screen}</ChangesProvider>
        ) : (
          screen
        )}
        <Dialog
          title="Leave without saving?"
          role="alertdialog"
          isOpen={pending !== null}
          onOpenChange={(open) => {
            if (!open) stay();
          }}
        >
          <p className="mb-6">Your changes here haven’t been saved. They’ll be lost.</p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button onPress={stay}>Keep editing</Button>
            <Button variant="danger" onPress={leave}>
              Leave without saving
            </Button>
          </div>
        </Dialog>
      </NavigationContext.Provider>
    </StudioContext.Provider>
  );
}

const lazyCache = new WeakMap<WidgetLoader, WidgetComponent>();

/** Custom widget loaders as lazy components, made once per loader. */
function lazyWidgets(loaders: Record<string, WidgetLoader>): Record<string, WidgetComponent> {
  return Object.fromEntries(
    Object.entries(loaders).map(([name, loader]) => {
      let component = lazyCache.get(loader);
      if (!component) {
        component = lazy(loader);
        lazyCache.set(loader, component);
      }
      return [name, component];
    }),
  );
}

/**
 * Each route gets a fresh screen, so no state leaks from one entry to the
 * next. Changes is Home under the drawer, so closing it keeps the same Home.
 */
function routeKey(route: Route): string {
  return JSON.stringify(route.screen === 'changes' ? { screen: 'home' } : route);
}

/**
 * Counts in-app navigations, so a new screen can take focus. It compares the
 * route with the last one counted rather than skipping a "first run": React's
 * StrictMode runs effects twice on mount in development, and a first-run flag
 * then counted the load as a navigation and moved focus past the top bar.
 */
function useNavigationCount(route: Route): { count: number } {
  const [count, setCount] = useState(0);
  const key = routeKey(route);
  const counted = useRef(key);
  useEffect(() => {
    if (counted.current === key) return;
    counted.current = key;
    setCount((n) => n + 1);
  }, [key]);
  return useMemo(() => ({ count }), [count]);
}

/**
 * In `astro dev` a form saved here is one of the site's at once, but the
 * manifest came with the page, so Insert wouldn't offer it. The page is
 * loaded again on the way out of the Forms screens: a navigation the leave
 * guard has let through, so nothing unsaved is lost.
 */
function useFreshForms(route: Route): void {
  const stale = useRef(false);
  useEffect(() => {
    const changed = () => {
      stale.current = true;
    };
    window.addEventListener('vesper:forms-changed', changed);
    return () => {
      window.removeEventListener('vesper:forms-changed', changed);
    };
  }, []);
  const inForms = route.screen.startsWith('form');
  useEffect(() => {
    if (stale.current && !inForms) window.location.reload();
  }, [inForms, route]);
}

/** True when the editor signed in with GitHub, or is on the way back from doing so. */
function gitHubChosen(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has('github') || params.has('github_error') || readSession() !== null;
}
