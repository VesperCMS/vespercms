import type { SiteUpdates } from '@vespercms/core';
import { Button } from '@vespercms/ui';
import { Fragment } from 'react';
import { useStudio } from '../app/context.tsx';
import { siteZone } from '../schedule/times.ts';
import { Said, useSaving } from './parts.tsx';
import type { SettingProps } from './use-settings.ts';

/** Which Vesper the site is built with, and what a newer one brings it. */
export function UpdatesSetting({ settings: { updates } }: SettingProps) {
  if (updates.offered) return <Offered version={updates.version} offered={updates.offered} />;
  if (updates.version === null)
    return (
      <p>
        Vesper doesn’t know this site’s version yet. The live site says it, once it’s been built
        with Vesper and its address is set.
      </p>
    );
  return <p>This site is up to date. It’s built with Vesper {updates.version}.</p>;
}

function Offered({
  version,
  offered,
}: {
  version: string | null;
  offered: NonNullable<SiteUpdates['offered']>;
}) {
  const { zone } = siteZone(useStudio().manifest);
  const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: zone });
  const command = `npm install --save-exact vespercms@${offered.version}`;
  const copying = useSaving();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      // No clipboard over plain http, or permission refused.
      throw new Error('Your browser didn’t allow that. Select the command to copy it.');
    }
  };
  return (
    <>
      <p>
        <span className="font-semibold">An update is ready.</span>{' '}
        {version !== null && <>This site is built with Vesper {version}. </>}
        The new version is {offered.version}, from {day.format(new Date(offered.releasedAt))}.
      </p>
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
          <Button isDisabled={copying.busy} onPress={() => void copying.save(copy, 'Copied.')}>
            Copy the command
          </Button>
        </div>
        <Said {...copying} />
      </section>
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
