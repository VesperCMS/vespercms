import type { CollectionManifest } from '@vespercms/core';

export type CollectionGroup = {
  /** Its heading. The first group's is shown only where every group needs one. */
  title: string;
  /** The everyday collections: they lead the list, and the start page offers to add to them. */
  main: boolean;
  collections: CollectionManifest[];
};

/** What vesper.config.ts writes to keep a singleton among the everyday collections. */
const MAIN = 'main';
const SETTINGS = 'Settings';

/**
 * The site's collections under their headings, for every place that lists
 * them (the structure pane, Home and the Content menu): the everyday ones
 * first, then the headings the site named in the order they first appear,
 * then the singletons nobody placed, as Settings.
 */
export function collectionGroups(collections: readonly CollectionManifest[]): CollectionGroup[] {
  const main: CollectionManifest[] = [];
  const named = new Map<string, CollectionManifest[]>();
  const settings: CollectionManifest[] = [];
  for (const collection of collections) {
    const { group, singleton } = collection.presentation;
    if (group === MAIN || (!group && !singleton)) main.push(collection);
    else if (!group || group === SETTINGS) settings.push(collection);
    else named.set(group, [...(named.get(group) ?? []), collection]);
  }
  return [
    { title: 'Collections', main: true, collections: main },
    ...[...named].map(([title, items]) => ({ title, main: false, collections: items })),
    { title: SETTINGS, main: false, collections: settings },
  ].filter((group) => group.collections.length > 0);
}
