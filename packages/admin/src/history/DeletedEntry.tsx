import { entryName, type CollectionManifest, type FieldIssue } from '@vespercms/core';
import { Button } from '@vespercms/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { entriesChanged } from '../app/entries-changed.ts';
import { usePane } from '../app/pane-context.ts';
import { navigate } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import { listed } from '../editor/ClashNotice.tsx';
import { formStateOf } from '../editor/reconcile.ts';
import { labelOf } from './compare.ts';
import { useRemoved } from './removed.ts';
import { setReturned } from './store.ts';
import { PastBar, PastEntry } from './VersionView.tsx';
import { peopleWords, versionDay } from './words.ts';

/** A deleted entry as it last was, to be read, and brought back where it was. */
export function DeletedEntry({ collection, id }: { collection: CollectionManifest; id: string }) {
  const { api, cloud } = useStudio();
  const pane = usePane();
  const { entries, state, message, more } = useRemoved(collection.name, id);
  const entry = entries.find((one) => one.id === id);
  const then = useMemo(() => (entry ? formStateOf(entry.entry) : null), [entry]);
  const [restoring, setRestoring] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const name = entryName(collection);
  const back = () => {
    navigate({ screen: 'deleted', collection: collection.name });
  };
  useEffect(() => {
    if (problem !== null) alert.current?.focus();
  }, [problem]);

  if (!entry || !then) {
    const reading = state === 'idle' || state === 'reading';
    return (
      <Screen
        title={reading ? `Deleted ${name}` : 'Not found'}
        column
        {...(pane
          ? {}
          : {
              bar: (
                <Button variant="quiet" icon="back" className="-ml-3" onPress={back}>
                  Deleted
                </Button>
              ),
            })}
      >
        <p role="status" className="text-content-muted">
          {reading
            ? 'Looking through the site’s history…'
            : state === 'failed'
              ? `The site’s history couldn’t be read. ${message}`
              : `There’s no deleted ${name} here called “${id}”. It may be back already.`}
        </p>
        {!reading && more && (
          <Button className="mt-4" onPress={more}>
            Look further back
          </Button>
        )}
      </Screen>
    );
  }

  const day = versionDay(entry.at);
  const mayRestore = collection.editable && (!cloud || cloud.access(entry.path).edit);
  const restore = async () => {
    if (!api.history || restoring) return;
    setRestoring(true);
    setProblem(null);
    try {
      const { path, commit } = entry;
      const result = await api.history.restore({ collection: collection.name, id, path, commit });
      if (result.ok) {
        setReturned({ collection: collection.name, id: result.id, day });
        entriesChanged(collection.name);
        navigate({ screen: 'edit', collection: collection.name, id: result.id }, { replace: true });
        return;
      }
      setProblem(
        result.reason === 'invalid'
          ? refusal(collection, name, result.issues)
          : `It wasn’t restored. ${result.message}`,
      );
    } catch (error) {
      setProblem(`It wasn’t restored. ${error instanceof Error ? error.message : String(error)}`);
    }
    setRestoring(false);
  };
  const { format } = entry.entry;
  const people = peopleWords(entry.by);
  return (
    <Screen
      title={`${entry.title}, deleted ${day}`}
      hideTitle
      column
      bar={
        <PastBar
          title={entry.title}
          words={`Deleted ${day}, read only`}
          back={pane ? undefined : { label: 'Deleted', onPress: back }}
        >
          {mayRestore && (
            <Button
              variant="primary"
              className="shrink-0"
              aria-label={`Restore this ${name}`}
              isPending={restoring}
              onPress={() => void restore()}
            >
              {pane ? `Restore this ${name}` : 'Restore'}
            </Button>
          )}
        </PastBar>
      }
    >
      <div className="mx-auto flex max-w-editor flex-col gap-6">
        {problem !== null && (
          <p ref={alert} role="alert" tabIndex={-1} className="m-0 text-danger outline-none">
            {problem}
          </p>
        )}
        <p className="m-0 rounded-md bg-accent-subtle px-4 py-3">
          {`This is the ${name} as it was when ${people ? `${people} deleted it` : 'it was deleted'}.`}
          {mayRestore &&
            (cloud
              ? ' Restoring it makes a draft, so nothing shows on the site until it’s published.'
              : api.publishesOnSave()
                ? ' Restoring it publishes it right away.'
                : ' Restoring it puts its file back on this computer.')}
        </p>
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
      </div>
    </Screen>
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
    ? `It wasn’t restored: the site now asks for something this ${name} doesn’t have, in ${listed(fields)}. A developer can bring its file back.`
    : `It wasn’t restored: the site couldn’t be built with this ${name}’s text as it was. A developer can bring its file back.`;
}
