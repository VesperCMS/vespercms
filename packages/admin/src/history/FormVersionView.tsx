import { formDifferences, type FormFile, type FormVersion } from '@vespercms/core';
import { formOfFile } from '@vespercms/core/forms';
import { Button } from '@vespercms/ui';
import { useMemo } from 'react';
import { useStudio } from '../app/context.tsx';
import { entriesChanged } from '../app/entries-changed.ts';
import { usePane } from '../app/pane-context.ts';
import { navigate } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import { listed } from '../editor/ClashNotice.tsx';
import { FORMS } from '../forms/access.ts';
import { PreviewWithMode } from '../forms/FormPreview.tsx';
import { DeletedView } from './DeletedView.tsx';
import { useRemoved } from './removed.ts';
import { setReturned, showVersion } from './store.ts';
import { PastBar } from './VersionView.tsx';
import { versionDay } from './words.ts';

/** A form as it was, drawn as people saw it. */
function PastForm({ name, file }: { name: string; file: FormFile }) {
  const state = useMemo(
    () => ({ form: formOfFile(name, file), sent: false, open: null }),
    [name, file],
  );
  return <PreviewWithMode state={state} />;
}

/** An earlier version of the open form, in the builder's place. */
export function FormVersionView({
  name,
  version,
  title,
  now,
  beside,
  onRestore,
}: {
  name: string;
  version: FormVersion;
  title: string;
  /** What the builder holds. */
  now: FormFile;
  beside: boolean;
  onRestore: (() => void) | undefined;
}) {
  const pane = usePane();
  const day = versionDay(version.at);
  const differing = useMemo(() => formDifferences(now, version.file), [now, version]);
  return (
    <Screen
      title={`${title}, version of ${day}`}
      hideTitle
      column
      bar={
        <PastBar
          title={title}
          words={`Version of ${day}, read only`}
          back={
            beside
              ? undefined
              : {
                  label: 'History',
                  onPress: () => {
                    showVersion(null);
                  },
                }
          }
        >
          {onRestore && differing.length > 0 && (
            <Button
              variant="primary"
              className="shrink-0"
              aria-label="Restore this version"
              onPress={onRestore}
            >
              {pane ? 'Restore this version' : 'Restore'}
            </Button>
          )}
        </PastBar>
      }
    >
      <div className="mx-auto flex max-w-editor flex-col gap-6">
        <p className="m-0 rounded-md bg-accent-subtle px-4 py-3">
          {differing.length > 0
            ? `Different from now: ${listed(differing)}.`
            : 'This is the same as the form now.'}
        </p>
        <PastForm key={version.commit} name={name} file={version.file} />
      </div>
    </Screen>
  );
}

/** A deleted form as it last was, and bringing it back. What people sent with it is still its own. */
export function DeletedForm({ name }: { name: string }) {
  const { api } = useStudio();
  const removed = useRemoved(FORMS, name);
  const form = removed.entries.find((one) => one.id === name) ?? null;
  const { history } = api;
  const restore = async (): Promise<string | null> => {
    if (!history || !form) return '.';
    const result = await history.restoreForm({ name, commit: form.commit });
    if (!result.ok) return result.reason === 'invalid' ? '.' : `. ${result.message}`;
    setReturned({ collection: FORMS, id: name, day: versionDay(form.at) });
    entriesChanged(FORMS);
    navigate({ screen: 'form', name }, { replace: true });
    return null;
  };
  return (
    <DeletedView
      name="form"
      id={name}
      found={form}
      removed={removed}
      list={{ screen: 'forms-deleted' }}
      onRestore={history ? restore : null}
    >
      {form && <PastForm name={name} file={form.file} />}
    </DeletedView>
  );
}
