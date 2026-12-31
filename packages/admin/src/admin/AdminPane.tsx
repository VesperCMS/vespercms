import type { SiteSettings } from '@vespercms/core';
import { useRef } from 'react';
import { formatCount } from '../app/format.ts';
import { PaneRow } from '../app/PaneRow.tsx';
import { usePane } from '../app/pane-context.ts';
import { SETTINGS, hrefFor, type SettingName } from '../app/router.ts';
import { PaneFrame, Screen, useLeadHeading } from '../app/Screen.tsx';
import { SETTING_LABELS, useSettings } from './use-settings.ts';

/*
 * What's in Admin, a line about each: a pane beside the one that's open, or
 * a screen of its own on a phone (DECISIONS.md, "Admin is in the studio").
 */

/** How each stands, in a few words. */
const DETAILS: Record<SettingName | 'people', (settings: SiteSettings) => string> = {
  people: ({ people }) =>
    [
      formatCount(people.count, 'person', 'people'),
      ...(people.invited > 0 ? [`${String(people.invited)} invited`] : []),
    ].join(', '),
  email: ({ keys }) =>
    keys.failed
      ? 'The email key stopped working'
      : keys.email
        ? `From ${keys.email.from}`
        : 'No emails are sent yet',
  branding: ({ branding }) => (branding ? `Your color, ${branding.brand}` : 'Vesper’s own look'),
  addresses: ({ addresses }) =>
    addresses.production?.replace(/^https?:\/\/|\/$/g, '') ?? 'No live site yet',
  schedule: ({ schedule }) =>
    schedule.trigger === 'hook'
      ? 'Through the host'
      : schedule.trigger === 'dispatch'
        ? 'Through GitHub'
        : 'At the next build',
  repository: ({ repository }) =>
    repository ? `${repository.owner}/${repository.repo}` : 'Not connected yet',
  updates: ({ updates }) =>
    updates.run?.state === 'running'
      ? `Updating to ${updates.run.to}…`
      : updates.run?.state === 'asks'
        ? 'An update waits for you'
        : updates.offered
          ? 'An update is ready'
          : updates.version === null
            ? 'Version not known yet'
            : `Up to date, ${updates.version}`,
};

export function AdminPane({ current }: { current: SettingName | 'people' }) {
  const pane = usePane();
  const heading = useRef<HTMLHeadingElement>(null);
  const { settings } = useSettings();
  const row = (key: SettingName | 'people') => (
    <PaneRow
      key={key}
      href={hrefFor(key === 'people' ? { screen: 'people' } : { screen: 'setting', name: key })}
      title={key === 'people' ? 'People' : SETTING_LABELS[key]}
      isCurrent={pane !== null && key === current}
    >
      {settings ? DETAILS[key](settings) : '…'}
    </PaneRow>
  );
  const list = (
    <ul className="flex flex-col gap-0.5">{(['people', ...SETTINGS] as const).map(row)}</ul>
  );
  if (!pane)
    return (
      <Screen title="Admin" icon={{ name: 'admin' }}>
        <div className="-mx-4">{list}</div>
      </Screen>
    );
  return (
    <PaneFrame title="Admin" headingRef={heading} icon={{ name: 'admin' }}>
      <Lead heading={heading} />
      <div className="py-3">{list}</div>
    </PaneFrame>
  );
}

function Lead({ heading }: { heading: React.RefObject<HTMLHeadingElement | null> }) {
  useLeadHeading('Admin', heading);
  return null;
}
