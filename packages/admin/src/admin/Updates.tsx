import { UPDATE_STEPS, type SiteUpdates, type UpdateRun, type UpdateStep } from '@vespercms/core';
import { Button, Link } from '@vespercms/ui';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { useStudio } from '../app/context.tsx';
import { formatCount } from '../app/format.ts';
import type { SettingsStore } from '../cloud/site-settings.ts';
import { siteZone } from '../schedule/times.ts';
import { Said, useSaving, type Saving } from './parts.tsx';
import type { SettingProps } from './use-settings.ts';

/*
 * Which Vesper the site is built with, and putting a newer one in it
 * (DECISIONS.md, "An update is tried on a copy, and publishes itself only
 * when every page reads the same").
 */

/** How often a running update is looked at. */
const LOOK_EVERY = 3000;

const STEPS: Record<UpdateStep, string> = {
  copy: 'Make a private copy of the site',
  before: 'Build it as it is now',
  after: 'Build it with the other version',
  compare: 'Compare every page',
  publish: 'Publish the change',
  live: 'Wait for the host to put it live',
};

export function UpdatesSetting({ store, settings: { updates } }: SettingProps) {
  const saving = useSaving();
  const { run } = updates;
  const lead = useRef<HTMLElement | null>(null);
  const leads = (element: HTMLElement | null) => {
    lead.current = element;
  };
  const at = `${run?.startedAt ?? ''} ${run?.state ?? ''}`;
  const before = useRef(at);
  // The button that was pressed is gone, so what took its place has the focus.
  useEffect(() => {
    if (before.current === at) return;
    before.current = at;
    lead.current?.focus();
  }, [at]);
  const title = (words: string) => (
    <h2 ref={leads} tabIndex={-1} className="m-0 text-heading-3 text-content outline-none">
      {words}
    </h2>
  );
  const titled = run?.state === 'done' || run?.state === 'stopped' || run?.state === 'undone';
  /** With no heading about an update, the first line takes the focus. */
  const first = (words: ReactNode) =>
    titled ? (
      <p>{words}</p>
    ) : (
      <p ref={leads} tabIndex={-1} className="outline-none">
        {words}
      </p>
    );
  let body: ReactNode;
  if (run?.state === 'running') body = <Running run={run} store={store} title={title} />;
  else if (run?.state === 'asks')
    body = <Asks run={run} store={store} title={title} saving={saving} />;
  else
    body = (
      <>
        {(run?.state === 'stopped' || run?.state === 'undone') && (
          <Stopped run={run} title={title} />
        )}
        {run?.state === 'done' && <Done run={run} title={title} />}
        {updates.offered ? (
          <Offered
            updates={updates}
            offered={updates.offered}
            store={store}
            saving={saving}
            first={first}
          />
        ) : (
          <UpToDate version={updates.version} first={first} />
        )}
        {updates.can && updates.back !== null && (
          <GoBack back={updates.back} store={store} saving={saving} />
        )}
      </>
    );
  return (
    <>
      {body}
      <Said {...saving} />
    </>
  );
}

type Titled = { title: (words: string) => ReactNode };
type Led = { first: (words: ReactNode) => ReactNode };

/** After going back, a newer version is on offer again, so this comes before either. */
function Done({ run, title }: { run: UpdateRun } & Titled) {
  return (
    <section className="flex flex-col gap-3">
      {title(`The site is on Vesper ${run.to}`)}
      <Figures run={run} />
    </section>
  );
}

function UpToDate({ version, first }: { version: string | null } & Led) {
  return first(
    version === null
      ? 'Vesper doesn’t know this site’s version yet. The live site says it, once it’s been built with Vesper and its address is set.'
      : `This site is up to date. It’s built with Vesper ${version}.`,
  );
}

/** What the comparison found, in a line. */
function Figures({ run: { report } }: { run: UpdateRun }) {
  if (!report) return null;
  const pages = formatCount(report.pages, 'page', 'pages');
  return (
    <p>
      {report.changes === 0
        ? `Vesper built the site with both versions and compared ${pages}. Every one reads the same.`
        : `Vesper built the site with both versions and compared ${pages}. ${formatCount(report.changes, 'page reads', 'pages read')} differently.`}
    </p>
  );
}

function Running({ run, store, title }: { run: UpdateRun; store: SettingsStore } & Titled) {
  useEffect(() => {
    let timer = 0;
    let gone = false;
    const look = () => {
      // One that fails is only a look missed: the next says where the update is.
      void store
        .lookAtUpdate()
        .catch(() => undefined)
        .finally(() => {
          if (!gone) timer = window.setTimeout(look, LOOK_EVERY);
        });
    };
    timer = window.setTimeout(look, LOOK_EVERY);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [store]);
  const now = UPDATE_STEPS.indexOf(run.step);
  return (
    <section className="flex flex-col gap-4">
      {title(`Changing the site to Vesper ${run.to}`)}
      <p>
        This takes a few minutes. You can keep working or close the studio. The live site changes
        only once the copy has passed.
      </p>
      <ol className="m-0 flex list-decimal flex-col gap-2 pl-6">
        {UPDATE_STEPS.map((step, i) => (
          <li
            key={step}
            aria-current={i === now ? 'step' : undefined}
            className={i > now ? 'text-content-muted' : i === now ? 'font-semibold' : undefined}
          >
            {STEPS[step]}
            {i < now ? ': done' : i === now ? '…' : ''}
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        Step {now + 1} of {UPDATE_STEPS.length}: {STEPS[run.step]}
      </p>
    </section>
  );
}

function Asks({
  run,
  store,
  title,
  saving,
}: { run: UpdateRun; store: SettingsStore; saving: Saving } & Titled) {
  const report = run.report ?? { pages: 0, same: 0, changes: 0, changed: [] };
  const more = report.changes - report.changed.length;
  return (
    <section className="flex flex-col gap-4">
      {title('Some pages read differently')}
      <Figures run={run} />
      <p>Nothing is live yet. Look at the differences, then decide.</p>
      <ul className="m-0 flex flex-col gap-6">
        {report.changed.map(({ page, before, after }) => (
          <li key={page} className="flex flex-col gap-2">
            <h3 className="m-0 text-body font-semibold wrap-anywhere text-content">{page}</h3>
            <dl className="flex flex-col gap-2">
              <Side term={`Now, with ${run.from}`} words={before} />
              <Side term={`With ${run.to}`} words={after} />
            </dl>
          </li>
        ))}
      </ul>
      {more > 0 && <p>And {formatCount(more, 'more page', 'more pages')}.</p>}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          isDisabled={saving.busy}
          onPress={() => void saving.save(() => store.answerUpdate(true), '')}
        >
          Put it live
        </Button>
        <Button
          isDisabled={saving.busy}
          onPress={() =>
            void saving.save(() => store.answerUpdate(false), `The site stays on ${run.from}.`)
          }
        >
          Don’t change it
        </Button>
      </div>
    </section>
  );
}

function Side({ term, words }: { term: string; words: string | null }) {
  return (
    <div>
      <dt className="text-small text-content-muted">{term}</dt>
      <dd className="wrap-anywhere">
        {words === null ? 'There’s no such page.' : words || 'No words.'}
      </dd>
    </div>
  );
}

function Stopped({ run, title }: { run: UpdateRun } & Titled) {
  const copying = useSaving();
  const { said, url } = run;
  return (
    <section className="flex flex-col gap-3">
      {title(
        run.state === 'undone'
          ? `The site is back on Vesper ${run.from}`
          : `The change to Vesper ${run.to} stopped`,
      )}
      <p>{run.message}</p>
      {said !== null && (
        <>
          <h3 className="m-0 text-body font-semibold text-content">What the build said</h3>
          <pre
            role="region"
            aria-label="What the build said"
            // Long, so it scrolls by itself, and the keyboard has to reach it to do that.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            className="m-0 max-h-64 overflow-auto rounded-md bg-surface-sunken p-4 text-small wrap-anywhere whitespace-pre-wrap outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus"
          >
            {said}
          </pre>
          <div>
            <Button
              isDisabled={copying.busy}
              onPress={() =>
                void copying.save(
                  () =>
                    copyText(
                      `Changing the site from Vesper ${run.from} to ${run.to}: ${run.message ?? ''}\n\n${said}`,
                      'Select the words to copy them.',
                    ),
                  'Copied.',
                )
              }
            >
              Copy this for your developer
            </Button>
          </div>
          <Said {...copying} />
        </>
      )}
      {url !== null && /^https:\/\//.test(url) && (
        <p>
          <Link href={url} target="_blank" rel="noopener">
            The host’s own report
          </Link>
        </p>
      )}
    </section>
  );
}

function GoBack({ back, store, saving }: { back: string; store: SettingsStore; saving: Saving }) {
  return (
    <section className="flex flex-col items-start gap-3">
      <h2 className="m-0 text-heading-3 text-content">Going back</h2>
      <p>The site was on Vesper {back} before. Going back is checked the same way first.</p>
      <Button
        isDisabled={saving.busy}
        onPress={() => void saving.save(() => store.startUpdate(back), '')}
      >
        {`Go back to ${back}`}
      </Button>
    </section>
  );
}

async function copyText(text: string, instead: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // No clipboard over plain http, or permission refused.
    throw new Error(`Your browser didn’t allow that. ${instead}`);
  }
}

function Offered({
  updates: { version, can },
  offered,
  store,
  saving,
  first,
}: {
  updates: SiteUpdates;
  offered: NonNullable<SiteUpdates['offered']>;
  store: SettingsStore;
  saving: Saving;
} & Led) {
  const { zone } = siteZone(useStudio().manifest);
  const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: zone });
  const command = `npm install --save-exact vespercms@${offered.version}`;
  const copying = useSaving();
  return (
    <>
      {first(
        <>
          <span className="font-semibold">An update is ready.</span>{' '}
          {version !== null && <>This site is built with Vesper {version}. </>}
          The new version is {offered.version}, from {day.format(new Date(offered.releasedAt))}.
        </>,
      )}
      {offered.notes.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-heading-3 text-content">What’s new for the site</h2>
          <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
            {offered.notes.map((note) => (
              <li key={note} className="wrap-anywhere">
                <Words text={note} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {can ? (
        <section className="flex flex-col items-start gap-3">
          <p>
            Vesper tries it on a private copy of the site first, and compares every page. It goes
            live by itself only if they all read the same. Everyone’s drafts stay as they are.
          </p>
          <Button
            variant="primary"
            isDisabled={saving.busy}
            onPress={() => void saving.save(() => store.startUpdate(offered.version), '')}
          >
            Update this site
          </Button>
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-heading-3 text-content">How to update</h2>
          <p>
            The site’s developer runs this in its folder, checks that the site builds, and publishes
            it. The studio itself is always up to date.
          </p>
          <pre className="m-0 rounded-md bg-surface-sunken p-4 text-small wrap-anywhere whitespace-pre-wrap">
            <code>{command}</code>
          </pre>
          <div>
            <Button
              isDisabled={copying.busy}
              onPress={() =>
                void copying.save(
                  () => copyText(command, 'Select the command to copy it.'),
                  'Copied.',
                )
              }
            >
              Copy the command
            </Button>
          </div>
          <Said {...copying} />
        </section>
      )}
    </>
  );
}

/** A note's words, with what's between backticks as code. */
function Words({ text }: { text: string }) {
  return text
    .split(/`([^`]+)`/)
    .map((part, i) => (
      <Fragment key={i}>{i % 2 === 1 ? <code className="text-small">{part}</code> : part}</Fragment>
    ));
}
