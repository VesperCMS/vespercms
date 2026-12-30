import type { CloudForm, FormSummary } from '@vespercms/core';
import { formPath } from '@vespercms/core/forms';
import { ButtonLink, Menu, cx } from '@vespercms/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import { useStudio } from '../app/context.tsx';
import { onEntriesChanged } from '../app/entries-changed.ts';
import { formatCount } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { useKeepsHistory } from '../history/available.ts';
import { DeletedList } from '../history/DeletedList.tsx';
import { useRemoved } from '../history/removed.ts';
import { hrefFor, navigate } from '../app/router.ts';
import { PaneFrame, Screen, useLeadHeading } from '../app/Screen.tsx';
import { usePane } from '../app/pane-context.ts';
import { useDrafts } from '../cloud/editor.tsx';
import { StateWords, isNewInDraft, type EntryState } from '../screens/status.tsx';
import { FORMS, buildsForms } from './access.ts';
import { countWords, useSubmissions } from './inbox-list.ts';

/*
 * The site's forms (DECISIONS.md, "The Forms screen"): the ones made here
 * and the ones in the site's code, as a pane that stays beside the form it
 * opens, or a screen of its own on a phone.
 */

export function FormsPane({
  current,
  deleted = false,
}: {
  current: string | null;
  /** The deleted forms are listed in place of the ones there are. */
  deleted?: boolean;
}) {
  const studio = useStudio();
  const { manifest } = studio;
  const pane = usePane();
  const heading = useRef<HTMLHeadingElement>(null);
  const builds = buildsForms(studio);
  const keepsHistory = useKeepsHistory() && builds;
  const makes = builds && manifest.site.formsFolder !== undefined;
  const add = makes && (
    <ButtonLink variant="quiet" icon="add" href={hrefFor({ screen: 'form-new' })}>
      New form
    </ButtonLink>
  );
  const show = (keepsHistory || deleted) && (
    <Menu
      label="Show"
      triggerText={`Show: ${deleted ? 'Deleted' : 'All forms'}`}
      choice={{
        title: 'Show',
        options: [
          { id: 'all', label: 'All forms' },
          { id: 'deleted', label: 'Deleted' },
        ],
        selected: deleted ? 'deleted' : 'all',
        onChange: (id) => {
          navigate({ screen: id === 'deleted' ? 'forms-deleted' : 'forms' });
        },
      }}
      items={[]}
      onAction={() => undefined}
    />
  );
  if (!pane) {
    return (
      <Screen title="Forms" icon={{ name: 'forms' }}>
        <div className="flex flex-col items-start gap-4">
          {add}
          {show && <div className="-ml-3">{show}</div>}
          {deleted ? (
            <div className="w-full">
              <DeletedForms current={current} />
            </div>
          ) : builds ? (
            <FormList current={current} className="w-full" />
          ) : (
            <HandledForms current={current} className="w-full" />
          )}
        </div>
      </Screen>
    );
  }
  return (
    <PaneFrame title="Forms" headingRef={heading} icon={{ name: 'forms' }} actions={add}>
      <Lead heading={heading} />
      {show && <div className="px-1 pt-1">{show}</div>}
      {deleted ? (
        <DeletedForms current={current} />
      ) : builds ? (
        <FormList current={current} className="py-3" />
      ) : (
        <HandledForms current={current} className="py-3" />
      )}
    </PaneFrame>
  );
}

function DeletedForms({ current }: { current: string | null }) {
  const removed = useRemoved(FORMS);
  return (
    <DeletedList
      removed={removed}
      what="forms"
      hrefOf={(name) => hrefFor({ screen: 'forms-deleted', name })}
      currentId={current}
    />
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
  const { snapshot } = useSubmissions();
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
  const words = (form: FormSummary): ReactNode => {
    if (form.source === 'problem') return 'Needs a developer';
    const path = form.path;
    const changed =
      path !== undefined &&
      !isNewInDraft(drafts, path) &&
      drafts.some((draft) => draft.files.some((file) => file.path === path));
    const counted = snapshot.forms?.find((one) => one.name === form.name);
    if (counted) return <CountWords form={counted} more={changed ? 'changes to publish' : ''} />;
    const state = stateOf(form);
    const rest = [
      formatCount(form.questions, 'question', 'questions'),
      ...(form.source === 'code' ? ['from the site’s code'] : []),
      ...(changed ? ['changes to publish'] : []),
    ].join(' · ');
    return (
      <>
        <StateWords state={state} />
        {state ? ' · ' : ''}
        {rest}
      </>
    );
  };
  // Deleted, here or from the site, with submissions someone still has to read or delete.
  const gone = (snapshot.forms ?? []).filter(
    (one) => one.total > 0 && !load.value.some((form) => form.name === one.name),
  );
  return (
    <div className={className}>
      {load.value.length + gone.length === 0 && (
        <p className="px-4 py-3 text-content-muted">No forms yet.</p>
      )}
      <ul className="flex flex-col gap-0.5">
        {load.value.map((form) => (
          <Row
            key={`${form.source}:${form.name}`}
            name={form.name}
            title={form.title}
            isCurrent={form.name === current}
          >
            {words(form)}
          </Row>
        ))}
        {gone.map((form) => (
          <Row
            key={`gone:${form.name}`}
            name={form.name}
            title={form.title}
            isCurrent={form.name === current}
          >
            <CountWords form={form} more="deleted" />
          </Row>
        ))}
      </ul>
      {formPath(manifest, 'x') === null && (
        <p className="px-4 py-3 text-small text-content-muted">
          To make forms here, this site needs a newer version of Vesper. A developer can update it.
        </p>
      )}
    </div>
  );
}

/** For someone who doesn't build forms: the ones whose submissions they may read. */
function HandledForms({ current, className }: { current: string | null; className: string }) {
  const { snapshot } = useSubmissions();
  if (snapshot.forms === null) {
    return (
      <p className="px-4 py-3 text-content-muted">{snapshot.failed ?? 'Loading the forms…'}</p>
    );
  }
  return (
    <div className={className}>
      {snapshot.forms.length === 0 && <p className="px-4 py-3 text-content-muted">No forms yet.</p>}
      <ul className="flex flex-col gap-0.5">
        {snapshot.forms.map((form) => (
          <Row
            key={form.name}
            name={form.name}
            title={form.title}
            isCurrent={form.name === current}
          >
            <CountWords form={form} more={form.removed ? 'deleted' : ''} />
          </Row>
        ))}
      </ul>
    </div>
  );
}

/** "3 new · 6 in all": what waits stands out, in weight and never in colour. */
function CountWords({ form, more = '' }: { form: CloudForm; more?: string }) {
  const { fresh, rest } = countWords(form);
  return (
    <>
      {fresh && <span className="font-semibold text-content">{fresh}</span>}
      {fresh ? ' · ' : ''}
      {rest}
      {more ? ` · ${more}` : ''}
    </>
  );
}

function Row({
  name,
  title,
  isCurrent,
  children,
}: {
  name: string;
  title: string;
  isCurrent: boolean;
  children: ReactNode;
}) {
  return (
    <li>
      <a
        href={hrefFor({ screen: 'form', name })}
        aria-current={isCurrent ? 'page' : undefined}
        className={cx(
          'flex min-h-14 flex-col justify-center px-4 py-2 text-content no-underline',
          'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus',
          isCurrent ? 'bg-accent-subtle hover:bg-accent-subtle-hover' : 'hover:bg-surface-sunken',
        )}
      >
        <span className="truncate font-semibold">{title}</span>
        <span className="truncate text-small text-content-muted">
          <span className="sr-only">, </span>
          {children}
        </span>
      </a>
    </li>
  );
}
