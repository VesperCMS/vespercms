import type { VersionAuthor } from '@vespercms/core';
import { Button } from '@vespercms/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStudio } from '../app/context.tsx';
import { usePane } from '../app/pane-context.ts';
import { navigate, type KnownRoute } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import { PastBar } from './VersionView.tsx';
import { peopleWords, versionDay } from './words.ts';

/**
 * Something that was deleted, as it last was, with the way to bring it back.
 * `found` is null while it's looked for, and when it isn't there.
 */
export function DeletedView({
  name,
  id,
  found,
  removed: { state, message, more },
  list,
  onRestore,
  children,
}: {
  /** "event", as in "Restore this event". */
  name: string;
  id: string;
  found: { title: string; at: string; by: readonly VersionAuthor[] } | null;
  removed: { state: string; message: string; more: (() => void) | null };
  /** The deleted ones' list, for the way back to it. */
  list: KnownRoute;
  /** Brings it back and goes to it, or says why not. Absent for someone who may only look. */
  onRestore: (() => Promise<string | null>) | null;
  children: ReactNode;
}) {
  const { api, cloud } = useStudio();
  const pane = usePane();
  const [restoring, setRestoring] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const back = () => {
    navigate(list);
  };
  useEffect(() => {
    if (problem !== null) alert.current?.focus();
  }, [problem]);

  if (!found) {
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

  const day = versionDay(found.at);
  const people = peopleWords(found.by);
  const restore = async () => {
    if (!onRestore || restoring) return;
    setRestoring(true);
    setProblem(null);
    try {
      const refused = await onRestore();
      if (refused === null) return;
      setProblem(`It wasn’t restored${refused}`);
    } catch (error) {
      setProblem(`It wasn’t restored. ${error instanceof Error ? error.message : String(error)}`);
    }
    setRestoring(false);
  };
  return (
    <Screen
      title={`${found.title}, deleted ${day}`}
      hideTitle
      column
      bar={
        <PastBar
          title={found.title}
          words={`Deleted ${day}, read only`}
          back={pane ? undefined : { label: 'Deleted', onPress: back }}
        >
          {onRestore && (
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
          {onRestore &&
            (cloud
              ? ' Restoring it makes a draft, so nothing shows on the site until it’s published.'
              : api.publishesOnSave()
                ? ' Restoring it publishes it right away.'
                : ' Restoring it puts its file back on this computer.')}
        </p>
        {children}
      </div>
    </Screen>
  );
}
