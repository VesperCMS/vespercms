import type { ContractHarness } from '../storage/contract.ts';
import { CloudClient, CloudError } from './client.ts';
import type { Member } from './grants.ts';
import type { FormsFixture } from './forms-contract.ts';
import type { PeopleFixture } from './people-contract.ts';
import type { CloudStudioSettings, FormsAccess, ScheduleTrigger } from './protocol.ts';
import type { BrandingRequest } from './settings.ts';

/*
 * A site's settings, as its admins manage them from the studio: its look and
 * its schedule are saved at once, its addresses once they're confirmed on
 * Vesper's own address, and its keys and deploy hook only there.
 */

type Fixture = {
  settings: CloudStudioSettings;
  origin: string;
  fetch: typeof fetch;
  people: PeopleFixture;
  forms: FormsFixture;
  setSchedule: (settings: {
    trigger: ScheduleTrigger;
    holdScheduledDrafts: boolean;
    publicRepository: boolean;
  }) => Promise<void>;
};
type SignIn<F> = (
  fixture: F,
  person: 'admin' | 'editor' | 'contributor' | 'forms',
) => Promise<{ client: CloudClient; member: Member; forms: FormsAccess | undefined }>;

/** The smallest PNG there is. */
const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

export function settingsContract<F extends Fixture>(
  create: () => Promise<F>,
  signIn: SignIn<F>,
  t: ContractHarness,
): void {
  const { describe, it, equal } = t;
  const refusal = (work: Promise<unknown>): Promise<number | null> =>
    work.then(
      () => null,
      (error: unknown) => (error instanceof CloudError ? error.status : -1),
    );
  const look: BrandingRequest = {
    brand: '#701471',
    dark: null,
    backgrounds: 'tint',
    bar: 'brand',
  };

  describe('settings', () => {
    it('are a site admin’s alone', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const settings = await client.siteSettings();
      equal(settings.people, { count: 5, invited: 0 });
      equal(
        Object.keys(settings.updates).sort(),
        ['back', 'can', 'offered', 'run', 'version'],
        'it says its Vesper',
      );
      equal(await client.updates(), settings.updates);
      equal(await refusal(client.startUpdate({ to: '99.0.0' })), 409, 'nobody offered that one');
      equal(await refusal(client.startUpdate({ to: '; rm -rf .' })), 400);
      equal(await refusal(client.answerUpdate({ publish: true })), 409, 'nothing asks');
      for (const window of Object.values(settings.windows))
        equal(window.startsWith(fixture.settings.app), true, 'on Vesper’s own address');
      for (const person of ['editor', 'forms'] as const) {
        const other = await signIn(fixture, person);
        equal(await refusal(other.client.siteSettings()), 403, `${person} doesn’t see them`);
        equal(await refusal(other.client.saveBranding(look)), 403);
        equal(await refusal(other.client.updates()), 403);
        equal(await refusal(other.client.startUpdate({ to: '99.0.0' })), 403);
        equal(await refusal(other.client.answerUpdate({ publish: true })), 403);
        equal(await refusal(other.client.removeBranding()), 403);
        equal(
          await refusal(other.client.saveSchedule({ trigger: null, holdScheduledDrafts: true })),
          403,
        );
        equal(await refusal(other.client.changeAddresses({ production: null, others: [] })), 403);
      }
    });

    it('save the studio’s look at once, and take it off again', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      equal((await client.siteSettings()).branding, null);
      equal(await client.saveBranding({ ...look, icon: { data: PIXEL, light: 0.25 } }), {
        ok: true,
      });
      const branding = (await client.siteSettings()).branding;
      equal({ ...branding, icon: branding?.icon?.light }, { ...look, icon: 0.25 });

      await client.saveBranding({ ...look, brand: '#0B2545', dark: '#8ab8ff' });
      const next = (await client.siteSettings()).branding;
      equal([next?.brand, next?.dark], ['#0b2545', '#8ab8ff']);
      equal(next?.icon?.light, 0.25, 'the picture stays');
      await client.saveBranding({ ...look, icon: null });
      equal((await client.siteSettings()).branding?.icon ?? null, null);

      equal(await refusal(client.saveBranding({ ...look, brand: 'purple' })), 400);
      equal(
        await refusal(client.saveBranding({ ...look, icon: { data: 'SGVsbG8=', light: null } })),
        400,
        'words aren’t a picture',
      );
      equal(await client.removeBranding(), { ok: true });
      equal((await client.siteSettings()).branding, null);
    });

    it('save when scheduled changes go live, and keep the deploy hook', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      await fixture.setSchedule({
        trigger: null,
        holdScheduledDrafts: false,
        publicRepository: false,
      });
      equal(
        await refusal(client.saveSchedule({ trigger: 'hook', holdScheduledDrafts: false })),
        400,
        'there’s no hook to ask with',
      );
      equal(await client.saveSchedule({ trigger: 'dispatch', holdScheduledDrafts: true }), {
        ok: true,
      });
      const { schedule } = await client.siteSettings();
      equal(schedule, {
        trigger: 'dispatch',
        holdScheduledDrafts: true,
        hookHost: null,
        hookMark: null,
        recent: [],
      });

      await fixture.setSchedule({
        trigger: 'hook',
        holdScheduledDrafts: false,
        publicRepository: false,
      });
      const kept = (await client.siteSettings()).schedule.hookHost;
      equal(kept === null, false, 'it says which host the hook is for');
      await client.saveSchedule({ trigger: null, holdScheduledDrafts: false });
      equal(
        (await client.siteSettings()).schedule.hookHost,
        kept,
        'and keeps it while it isn’t used',
      );
      equal(await client.saveSchedule({ trigger: 'hook', holdScheduledDrafts: false }), {
        ok: true,
      });
      equal(
        await refusal(client.saveSchedule({ trigger: 'ftp' as never, holdScheduledDrafts: false })),
        400,
      );
    });

    it('change the addresses only once that’s confirmed', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const { studio: _studio, ...before } = (await client.siteSettings()).addresses;
      equal(await client.changeAddresses(before), { ok: true }, 'nothing to confirm');
      const wanted = {
        production: before.production,
        others: [...before.others, 'https://staging.example'].sort(),
      };
      const { confirm } = await client.changeAddresses(wanted);
      const link = confirm ?? { id: '', url: '' };
      equal(link.url.startsWith(fixture.settings.app), true, 'on Vesper’s own address');
      equal(
        (await client.siteSettings()).addresses.others,
        before.others,
        'nothing has changed yet',
      );
      equal(await client.confirmStatus(link.id), { state: 'waiting' });
      equal(await fixture.people.confirm(link, 'editor'), false, 'nobody else can confirm it');
      equal(await fixture.people.confirm(link, 'admin'), true);
      equal((await client.siteSettings()).addresses.others, wanted.others);
      equal(await client.confirmStatus(link.id), { state: 'done' });
      equal(
        await refusal(client.changeAddresses({ production: 'ftp://site.example', others: [] })),
        400,
      );
    });

    it('say whose keys the forms use, and never the keys', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      await fixture.forms.keys({ resend: false, akismet: false });
      equal((await client.siteSettings()).keys, { email: null, spam: null, failed: null });
      await fixture.forms.keys({ resend: true, akismet: true });
      const { keys } = await client.siteSettings();
      equal(keys.email?.from.includes('@'), true, 'it says where email comes from');
      equal(Object.keys(keys.email ?? {}).sort(), ['from', 'name', 'setAt', 'setBy']);
      equal(Object.keys(keys.spam ?? {}).sort(), ['setAt', 'setBy']);
    });
  });
}
