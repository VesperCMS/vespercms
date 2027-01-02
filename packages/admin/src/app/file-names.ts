import {
  ORDER_FILE,
  collectionOf,
  defaultEntryId,
  entryName,
  type CollectionManifest,
  type Manifest,
} from '@vespercms/core';
import { formOfPath } from '@vespercms/core/forms';
import type { StudioApi } from './api.ts';
import type { KnownRoute } from './router.ts';

/*
 * What a file is to an editor: "A Spirited Book Club", an event. For what the
 * cloud lists by file: drafts, and what was published last.
 */

export type FileName = {
  title: string;
  /** What it is, "Event". */
  kind: string;
  route: KnownRoute;
};

/** The entry or form a file belongs to, for "Open". */
export function placeOf(
  manifest: Manifest,
  path: string,
  op: 'put' | 'delete' = 'put',
): KnownRoute | null {
  // What the draft deletes has nothing left to open: of a moved page, only its new place does.
  if (op === 'delete') return null;
  // A page tree's order isn't an entry, though it's in the tree's folder.
  if (path.endsWith(`/${ORDER_FILE}`)) return null;
  const form = formOfPath(manifest, path);
  if (form !== null) return { screen: 'form', name: form };
  const owner = collectionOf(manifest, path);
  if (!owner?.relative) return null;
  return {
    screen: 'edit',
    collection: owner.collection.name,
    // An entry with its own `slug` is found by this too, and the editor takes its real ID.
    id: defaultEntryId(owner.relative),
  };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** An entry's kind in words: "Event", or the collection's own name for the one entry of a singleton. */
export function kindOf(collection: CollectionManifest): string {
  const name = entryName(collection);
  return collection.presentation.singleton || name === 'entry' ? collection.label : capital(name);
}

/**
 * The names of these files, by path. A file that isn't an entry or a form
 * (a page tree's order, a picture, the redirects) or that's gone has none.
 */
export async function namesOf(
  api: StudioApi,
  manifest: Manifest,
  paths: readonly string[],
): Promise<ReadonlyMap<string, FileName>> {
  const names = new Map<string, FileName>();
  const collections = new Map<string, CollectionManifest>();
  let forms = false;
  for (const path of paths) {
    if (formOfPath(manifest, path) !== null) forms = true;
    const owner = collectionOf(manifest, path);
    if (!owner) continue;
    if (owner.relative !== null) collections.set(owner.collection.name, owner.collection);
    // One file with many entries: the change is somewhere in its list.
    else
      names.set(path, {
        title: owner.collection.label,
        kind: 'List',
        route: { screen: 'list', collection: owner.collection.name },
      });
  }
  await Promise.all([
    ...[...collections.values()].map(async (collection) => {
      for (const entry of await api.listEntries(collection.name)) {
        names.set(entry.path, {
          title: entry.title,
          kind: kindOf(collection),
          route: { screen: 'edit', collection: collection.name, id: entry.id },
        });
      }
    }),
    ...(forms
      ? [
          api.listForms().then((all) => {
            const titles = new Map(all.map((form) => [form.name, form.title]));
            for (const path of paths) {
              const form = formOfPath(manifest, path);
              const title = form === null ? undefined : titles.get(form);
              if (form !== null && title !== undefined)
                names.set(path, { title, kind: 'Form', route: { screen: 'form', name: form } });
            }
          }),
        ]
      : []),
  ]);
  return names;
}
