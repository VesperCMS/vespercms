import {
  dataFormatOf,
  decodeData,
  fromBase64,
  readCollectionFile,
  type DataObject,
  type Draft,
  type FieldModel,
  type Manifest,
} from '@vespercms/core';
import { Button, Dialog } from '@vespercms/ui';
import type { StudioApi } from '../app/api.ts';
import type { CloudConnection } from '../cloud/connection.ts';
import { isNewInDraft } from '../screens/status.tsx';
import { referencesIn } from './references.ts';

/** An item an entry points at that has only ever been a draft. */
export type UnpublishedUse = {
  /** The draft that holds it. */
  draft: string;
  title: string;
  collection: string;
  /** This member may publish it now: not someone else's to approve, in review or held for later. */
  publishable: boolean;
  /** It can go into a review with the entry. */
  sendable: boolean;
};

/**
 * The draft that would first put an item on the site, or undefined when it's
 * there already. Many items can share one data file, which the site has while
 * one of them is new, so there the published file is read to see.
 */
async function draftAdding(
  drafts: readonly Draft[],
  path: string,
  id: string,
  shared: boolean,
  cloud: CloudConnection,
): Promise<Draft | undefined> {
  const draft = drafts.find((d) => d.files.some((f) => f.op === 'put' && f.path === path));
  if (!draft || isNewInDraft([draft], path)) return draft;
  const base = draft.files.find((f) => f.path === path)?.base;
  const format = dataFormatOf(path);
  if (!shared || !base || format === null || format === 'toml') return undefined;
  const text = (await cloud.client.blobs([base])).blobs[base];
  if (text === undefined) return undefined;
  const published = readCollectionFile(fromBase64(text), format);
  if (published.status !== 'editable') return undefined;
  return published.entries.some((entry) => entry.id === id) ? undefined : draft;
}

/**
 * The items an entry uses that aren't published yet, and what those use in
 * turn. Published without them, the site shows the entry with the item
 * missing, and nothing says so. An item published before, with newer changes
 * in a draft, isn't one: the site already has it.
 */
export async function unpublishedUses({
  cloud,
  api,
  manifest,
  fields,
  values,
  except,
}: {
  cloud: CloudConnection;
  api: StudioApi;
  manifest: Manifest;
  fields: readonly FieldModel[];
  values: DataObject;
  /** The entry's own file: whatever shares its draft is published with it anyway. */
  except: string | null;
}): Promise<UnpublishedUse[]> {
  const { drafts } = cloud.drafts.get();
  if (drafts.length === 0) return [];
  const own = except ? cloud.drafts.draftOf(except)?.id : undefined;
  const seen = new Set<string>();
  const found = new Map<string, UnpublishedUse>();
  const queue = referencesIn(fields, values);
  for (let next = queue.shift(); next; next = queue.shift()) {
    const { collection: name, id } = next;
    const key = `${name}\n${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const collection = manifest.collections.find((c) => c.name === name);
    const entry = (await api.listEntries(name)).find((e) => e.id === id);
    if (!collection || !entry) continue;
    const shared = collection.source.loader === 'file';
    const draft = await draftAdding(drafts, entry.path, id, shared, cloud);
    if (!draft) continue;
    if (draft.id !== own) {
      const access = cloud.draftAccess(draft);
      const free = !draft.review && !draft.held && !draft.unfinished;
      found.set(key, {
        draft: draft.id,
        title: entry.title,
        collection: collection.label,
        publishable: free && access.publish,
        sendable: free && access.edit,
      });
    }
    const doc = await api.readEntry(name, id);
    queue.push(...referencesIn(collection.fields ?? [], decodeData(doc.data)));
  }
  return [...found.values()];
}

/** Publish, when the entry uses items that aren't on the site yet: all of them, or this one alone. */
export function PublishTogether({
  title,
  uses,
  onClose,
  onPublish,
}: {
  title: string;
  /** Null while there's nothing to ask. */
  uses: readonly UnpublishedUse[] | null;
  onClose: () => void;
  /** Publishes the entry with these drafts. */
  onPublish: (drafts: readonly string[]) => void;
}) {
  const ready = (uses ?? []).filter((use) => use.publishable);
  const waiting = (uses ?? []).filter((use) => !use.publishable);
  return (
    <Dialog
      title="Publish what it uses too?"
      isOpen={uses !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <div className="flex flex-col gap-4">
        <p className="m-0">
          “{title}” uses {(uses ?? []).length === 1 ? 'an item that isn’t' : 'items that aren’t'}{' '}
          published yet. On its own, it would go live without{' '}
          {(uses ?? []).length === 1 ? 'it' : 'them'}.
        </p>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {[...ready, ...waiting].map((use) => (
            <li key={`${use.collection}\n${use.title}\n${use.draft}`}>
              <span className="font-semibold">{use.title}</span>{' '}
              <span className="text-content-muted">
                in {use.collection}
                {use.publishable ? '' : ', which someone else has to publish'}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap justify-end gap-3">
          <Button onPress={onClose}>Cancel</Button>
          <Button
            onPress={() => {
              onPublish([]);
            }}
          >
            Publish only this entry
          </Button>
          {ready.length > 0 && (
            <Button
              variant="primary"
              onPress={() => {
                onPublish(ready.map((use) => use.draft));
              }}
            >
              {ready.length === 1 ? 'Publish both' : `Publish all ${String(ready.length + 1)}`}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
