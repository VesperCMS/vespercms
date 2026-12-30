import type { KeySet } from '@vespercms/core';
import { useSaving, Said, WindowButton } from './parts.tsx';
import type { SettingProps } from './use-settings.ts';

const when = (at: string) =>
  new Date(at).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const setBy = (key: KeySet) =>
  `Set by ${key.setBy ?? 'someone no longer here'} on ${when(key.setAt)}.`;

/** The keys the site's forms send email and check spam with. They're typed only in Vesper's window. */
export function EmailSetting({ settings: { keys, windows } }: SettingProps) {
  const { said, failed, say } = useSaving();
  return (
    <>
      <p>
        The site’s forms send email through the site’s own Resend account, and check for spam with
        its own Akismet key. You enter keys on Vesper’s own page, and they’re never shown again.
      </p>
      <Said said={said} failed={failed} />
      {keys.failed && (
        <p role="alert">
          <span className="font-semibold">Check the email key.</span> On {when(keys.failed.at)}:{' '}
          {keys.failed.reason}
        </p>
      )}
      <section aria-labelledby="email-key" className="flex flex-col items-start gap-3">
        <h2 id="email-key" className="text-heading-2">
          Email
        </h2>
        {keys.email ? (
          <p className="wrap-anywhere">
            Sent from {keys.email.name} &lt;{keys.email.from}&gt;.{' '}
            <span className="text-content-muted">{setBy(keys.email)}</span>
          </p>
        ) : (
          <p>No email is sent yet. What people send still reaches Forms.</p>
        )}
        <WindowButton
          url={windows.email}
          at={keys.email?.setAt ?? null}
          onDone={() => {
            say(keys.email ? 'The email key is saved.' : 'The email key is removed.');
          }}
        >
          {keys.email ? 'Replace the email key…' : 'Add an email key…'}
        </WindowButton>
      </section>
      <section aria-labelledby="spam-key" className="flex flex-col items-start gap-3">
        <h2 id="spam-key" className="text-heading-2">
          Spam
        </h2>
        {keys.spam ? (
          <p>
            Checked with Akismet. <span className="text-content-muted">{setBy(keys.spam)}</span>
          </p>
        ) : (
          <p>
            Checked only by a hidden question and by how often one address sends. An Akismet key
            catches more.
          </p>
        )}
        <WindowButton
          url={windows.spam}
          at={keys.spam?.setAt ?? null}
          onDone={() => {
            say(keys.spam ? 'The spam key is saved.' : 'The spam key is removed.');
          }}
        >
          {keys.spam ? 'Replace the spam key…' : 'Add a spam key…'}
        </WindowButton>
      </section>
    </>
  );
}
