import { entryName, type CollectionManifest, type FieldIssue } from '@vespercms/core';
import { useMemo } from 'react';
import { useStudio } from '../app/context.tsx';
import { entriesChanged } from '../app/entries-changed.ts';
import { navigate } from '../app/router.ts';
import { listed } from '../editor/ClashNotice.tsx';
import { formStateOf } from '../editor/reconcile.ts';
import { labelOf } from './compare.ts';
import { DeletedView } from './DeletedView.tsx';
import { useRemoved } from './removed.ts';
import { setReturned } from './store.ts';
import { PastEntry } from './VersionView.tsx';
import { versionDay } from './words.ts';

/** A deleted entry as it last was, to be read, and brought back where it was. */
export function DeletedEntry({ collection, id }: { collection: CollectionManifest; id: string }) {
  const { api, cloud } = useStudio();
  const removed = useRemoved(collection.name, id);
  const entry = removed.entries.find((one) => one.id === id) ?? null;
  const then = useMemo(() => (entry ? formStateOf(entry.entry) : null), [entry]);
  const name = entryName(collection);
  const { history } = api;
  const mayRestore =
    entry !== null &&
    history !== undefined &&
    collection.editable &&
    (!cloud || cloud.access(entry.path).edit);
  const restore = async (): Promise<string | null> => {
    if (!history || !entry) return '.';
    const { path, commit } = entry;
    const result = await history.restore({ collection: collection.name, id, path, commit });
    if (!result.ok)
      return result.reason === 'invalid'
        ? refusal(collection, name, result.issues)
        : `. ${result.message}`;
    setReturned({ collection: collection.name, id: result.id, day: versionDay(entry.at) });
    entriesChanged(collection.name);
    navigate({ screen: 'edit', collection: collection.name, id: result.id }, { replace: true });
    return null;
  };
  const format = entry?.entry.format;
  return (
    <DeletedView
      name={name}
      id={id}
      found={entry}
      removed={removed}
      list={{ screen: 'deleted', collection: collection.name }}
      onRestore={mayRestore ? restore : null}
    >
      {entry && then && (
        <PastEntry
          collection={collection}
          then={then}
          now={null}
          commit={entry.commit}
          path={entry.path}
          id={entry.id}
          format={
            entry.entry.body !== undefined &&
            (format === 'md' || format === 'mdx' || format === 'mdoc')
              ? format
              : null
          }
          sourceOnly={entry.entry.rawFrontmatter !== undefined}
        />
      )}
    </DeletedView>
  );
}

/** Where a restore goes straight out, what the site asks for by now has to be there already. */
function refusal(
  collection: CollectionManifest,
  name: string,
  issues: readonly FieldIssue[],
): string {
  const fields = [...new Set(issues.map((issue) => labelOf(collection, String(issue.path[0]))))];
  return fields.length > 0
    ? `: the site now asks for something this ${name} doesn’t have, in ${listed(fields)}. A developer can bring its file back.`
    : `: the site couldn’t be built with this ${name}’s text as it was. A developer can bring its file back.`;
}
