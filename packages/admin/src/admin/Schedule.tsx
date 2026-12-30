import {
  deepEqual,
  scheduleTime,
  type ScheduleSettings,
  type ScheduledResult,
} from '@vespercms/core';
import { Button, Checkbox, Link, RadioGroup } from '@vespercms/ui';
import { useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { namesOf } from '../app/file-names.ts';
import { useLoad } from '../app/load.ts';
import { hrefFor } from '../app/router.ts';
import { useNow } from '../schedule/now.ts';
import { siteZone } from '../schedule/times.ts';
import { Said, WindowButton, useSaving, useUnsaved } from './parts.tsx';
import type { SettingProps } from './use-settings.ts';

/** How a scheduled change goes live. The deploy hook is a secret, so it's typed only in Vesper's window. */
export function ScheduleSetting({ store, settings }: SettingProps) {
  const { hookHost, hookMark, trigger, holdScheduledDrafts, recent } = settings.schedule;
  const saved: ScheduleSettings = { trigger, holdScheduledDrafts };
  const [draft, setDraft] = useState<ScheduleSettings | null>(null);
  const now = draft ?? saved;
  const changed = !deepEqual(now, saved);
  const saving = useSaving();
  // Kept in reach under another choice too: it's a secret someone may want gone.
  const [hadHook] = useState(hookHost !== null);
  useUnsaved(changed);
  const change = (patch: Partial<ScheduleSettings>) => {
    saving.say('');
    saving.fail(null);
    setDraft({ ...now, ...patch });
  };
  const save = async () => {
    if (now.trigger === 'hook' && hookHost === null) {
      saving.fail('Add the host’s deploy hook first, or choose another way.');
      return;
    }
    if (await saving.save(() => store.saveSchedule(now), 'Scheduled publishing is saved.'))
      setDraft(null);
  };
  const form = (
    <form
      className="flex flex-col gap-8"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p>
        Editors can choose when something goes live and when it comes down. The site changes only
        when it’s built, so Vesper can have it built at those times.
      </p>
      <RadioGroup
        label="At a scheduled time"
        options={[
          {
            value: 'none',
            label: 'Wait for the site’s next build',
            hint: 'The change goes live whenever the site is next built.',
          },
          {
            value: 'hook',
            label: 'Ask the host to build the site',
            hint:
              hookHost === null
                ? 'For Netlify, Cloudflare Pages, Vercel and others, through a deploy hook.'
                : `Through its deploy hook at ${hookHost}.`,
          },
          {
            value: 'dispatch',
            label: 'Start the site’s GitHub workflow',
            hint: 'The one its developer added with vesper deploy init.',
          },
        ]}
        value={now.trigger ?? 'none'}
        onChange={(value) => {
          change({ trigger: value === 'hook' || value === 'dispatch' ? value : null });
        }}
      />
      {(now.trigger === 'hook' || hookHost !== null || hadHook) && (
        <WindowButton
          url={settings.windows.hook}
          at={hookMark}
          onDone={() => {
            // Saving or removing one there chooses the way too.
            setDraft((typed) => typed && { ...typed, trigger: saved.trigger });
            saving.fail(null);
            saving.say(
              hookHost === null ? 'The deploy hook is removed.' : 'The deploy hook is saved.',
            );
          }}
        >
          {hookHost === null ? 'Add the deploy hook…' : 'Replace the deploy hook…'}
        </WindowButton>
      )}
      <Checkbox
        isSelected={now.holdScheduledDrafts}
        onChange={(holdScheduledDrafts) => {
          change({ holdScheduledDrafts });
        }}
      >
        <span>
          Keep scheduled drafts in Vesper until their time
          <span className="block text-small text-content-muted">
            For a public repository, where anyone could read them before they’re live.
          </span>
        </span>
      </Checkbox>
      <Said {...saving} />
      <div>
        <Button type="submit" variant="primary" isDisabled={saving.busy || !changed}>
          Save changes
        </Button>
      </div>
    </form>
  );
  return (
    <div className="flex flex-col gap-8">
      {form}
      {recent.length > 0 && <Recent results={recent} />}
    </div>
  );
}

const STATES: Record<ScheduledResult['state'], string> = {
  started: 'Rebuilding',
  live: 'Live',
  failed: 'Failed',
};

/** What became of the last changes whose time came, so an admin can tell whether the way above works. */
function Recent({ results }: { results: readonly ScheduledResult[] }) {
  const { api, manifest } = useStudio();
  const { zone } = siteZone(manifest);
  const now = useNow();
  const paths = results.map((result) => result.path);
  const [names] = useLoad(() => namesOf(api, manifest, paths), JSON.stringify(paths));
  return (
    <section className="flex flex-col gap-4 border-t border-border pt-6">
      <h2 className="m-0 text-heading-3 text-content">Recent scheduled changes</h2>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {results.map((result) => {
          const name = names.state === 'ready' ? names.value.get(result.path) : undefined;
          return (
            <li key={result.id}>
              {name ? (
                <Link href={hrefFor(name.route)}>{name.title}</Link>
              ) : (
                (result.path.split('/').pop() ?? result.path)
              )}
              <span className="block text-small text-content-muted">
                {STATES[result.state]} ·{' '}
                {result.change === 'publish' ? 'to go live' : 'to come down'}{' '}
                {scheduleTime(new Date(result.at), zone, now)}
              </span>
              {result.message && <span className="block text-small">{result.message}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
