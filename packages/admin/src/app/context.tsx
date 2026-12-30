import type {
  CollectionManifest,
  ListDateFunction,
  Manifest,
  StudioBranding,
  WidgetContent,
} from '@vespercms/core';
import { createContext, useContext } from 'react';
import type { Account, WidgetComponent } from '../types.ts';
import type { CloudConnection } from '../cloud/connection.ts';
import type { StudioApi } from './api.ts';

export type Studio = {
  manifest: Manifest;
  api: StudioApi;
  /** Custom widgets, as lazy components: each loads the first time a field uses it. */
  widgets: Record<string, WidgetComponent>;
  /** The site's content for widgets to read, one object for the visit so a widget's effects can depend on it. */
  widgetContent: WidgetContent;
  /** Loads declared MDX components' Zod props schemas, from vesper.config.ts (spec §6.5.2). */
  loadMdxProps: () => Promise<Readonly<Record<string, unknown>>>;
  /** The site's `listDate` functions, by collection. A site published before they existed has none. */
  loadListDates: () => Promise<Readonly<Record<string, ListDateFunction>>>;
  siteName: string;
  /** The organization's look, when it has one: its colours are the page's already. */
  branding?: StudioBranding;
  siteUrl: string | undefined;
  /** The site's pages can be shown beside the editor (spec §6.12). Absent, so is the Preview button. */
  preview?: boolean;
  collection: (name: string) => CollectionManifest | undefined;
  /** The signed-in editor, in GitHub mode or the cloud. */
  account?: Account;
  /** The cloud, when the studio is connected to it. Absent, every cloud feature is absent (spec §6.9). */
  cloud?: CloudConnection;
};

/** The name the studio shows when the site gives none: Vesper's own, set lowercase as its wordmark. */
export const VESPER_NAME = 'Vesper';

export const StudioContext = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const studio = useContext(StudioContext);
  if (!studio) throw new Error('useStudio() must be used inside <App>.');
  return studio;
}
