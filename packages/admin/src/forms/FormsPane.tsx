import type { FormSummary } from '@vespercms/core';
import { formPath } from '@vespercms/core/forms';
import { ButtonLink, cx } from '@vespercms/ui';
import { useEffect, useRef } from 'react';
import { useStudio } from '../app/context.tsx';
import { onEntriesChanged } from '../app/entries-changed.ts';
import { formatCount } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { hrefFor } from '../app/router.ts';
import { PaneFrame, Screen, useLeadHeading } from '../app/Screen.tsx';
import { usePane } from '../app/pane-context.ts';
import { useDrafts } from '../cloud/editor.tsx';
import { StateWords, isNewInDraft, type EntryState } from '../screens/status.tsx';
import { FORMS } from './access.ts';

/*
 * The site's forms (DECISIONS.md, "The Forms screen"): the ones made here
 * and the ones in the site's code, as a pane that stays beside the form it
 * opens, or a screen of its own on a phone.
 */

export function FormsPane({ current }: { current: string | null }) {
  const { manifest } = useStudio();
  const pane = usePane();
  const heading = useRef<HTMLHeadingElement>(null);
  const makes = manifest.site.formsFolder !== undefined;
  const add = makes && (
    <ButtonLink variant="quiet" icon="add" href={hrefFor({ screen: 'form-new' })}>
      New form
    </ButtonLink>
  );
  if (!pane) {
    return (
      <Screen title="Forms" icon={{ name: 'forms' }}>
        <div className="flex flex-col items-start gap-4">
          {add}
          <FormList current={current} className="w-full" />
        </div>
      </Screen>
    );
  }
  return (
    <PaneFrame title="Forms" headingRef={heading} icon={{ name: 'forms' }} actions={add}>
      <Lead heading={heading} />
      <FormList current={current} className="py-3" />
    </PaneFrame>
  );
}

/** Names the tab and takes focus while the list is the deepest pane. */
function Lead({ heading }: { heading: React.RefObject<HTMLHeadingElement | null> }) {
  useLeadHeading('Forms', heading);
  return null;
}

function FormList({ current, className }: { current: string | null; className: string }) {
  const { api, cloud, manifest } = useStudio();
  const [load, reload] = useLoad(() => api.listForms());
  const { drafts } = useDrafts();
  useEffect(() => onEntriesChanged(FORMS, reload), [reload]);
  // A publish, or a draft discarded in Changes, changes what's here too.
  const seen = useRef(drafts);
  useEffect(() => {
    if (seen.current === drafts) return;
    seen.current = drafts;
    reload();
  }, [drafts, reload]);

  if (load.state === 'loading')
    return <p className="px-4 py-3 text-content-muted">Loading the forms…</p>;
  if (load.state === 'failed') return <p className="px-4 py-3">{load.message}</p>;

  const stateOf = (form: FormSummary): EntryState | null => {
    // Without the cloud there are no drafts, so every form is as live as the site.
    if (!cloud || form.source === 'problem') return null;
    const isNew = isNewInDraft(drafts, form.path);
    return { tone: isNew ? 'neutral' : 'live', word: isNew ? 'Draft' : 'Live', rest: '' };
  };
  const words = (form: FormSummary): string[] => {
    if (form.source === 'problem') return ['Needs a developer'];
    const path = form.path;
    const changed =
      path !== undefined &&
      !isNewInDraft(drafts, path) &&
      drafts.some((draft) => draft.files.some((file) => file.path === path));
    return [
      formatCount(form.questions, 'question', 'questions'),
      ...(form.source === 'code' ? ['from the site’s code'] : []),
      ...(changed ? ['changes to publish'] : []),
    ];
  };
  return (
    <div className={className}>
      {load.value.length === 0 && <p className="px-4 py-3 text-content-muted">No forms yet.</p>}
      <ul className="flex flex-col gap-0.5">
        {load.value.map((form) => {
          const isCurrent = form.name === current;
          const state = stateOf(form);
          return (
            <li key={`${form.source}:${form.name}`}>
              <a
                href={hrefFor({ screen: 'form', name: form.name })}
                aria-current={isCurrent ? 'page' : undefined}
                className={cx(
                  'flex min-h-14 flex-col justify-center px-4 py-2 text-content no-underline',
                  'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus',
                  isCurrent
                    ? 'bg-accent-subtle hover:bg-accent-subtle-hover'
                    : 'hover:bg-surface-sunken',
                )}
              >
                <span className="truncate font-semibold">{form.title}</span>
                <span className="truncate text-small text-content-muted">
                  <span className="sr-only">, </span>
                  <StateWords state={state} />
                  {state ? ' · ' : ''}
                  {words(form).join(' · ')}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {formPath(manifest, 'x') === null && (
        <p className="px-4 py-3 text-small text-content-muted">
          To make forms here, this site needs a newer version of Vesper. A developer can update it.
        </p>
      )}
    </div>
  );
}
