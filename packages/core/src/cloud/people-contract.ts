import type { ContractHarness } from '../storage/contract.ts';
import { CloudClient, CloudError } from './client.ts';
import type { Member } from './grants.ts';
import type { ConfirmLink, PersonAccess, SitePerson } from './people.ts';
import type { CloudStudioSettings, FormsAccess } from './protocol.ts';

/*
 * A site's people, as its admins manage them from the studio: what takes
 * access away is made at once, and what gives any waits until the same
 * person confirms it on Vesper's own address.
 */

type Asker = 'admin' | 'editor';

export type PeopleFixture = {
  /** Vesper's window at a confirm link, as `person` signed in there presses its button. True when it was made. */
  confirm: (link: ConfirmLink, person: Asker) => Promise<boolean>;
  /** The same window's Cancel. */
  cancel: (link: ConfirmLink, person: Asker) => Promise<void>;
  /** The addresses invitations went to, oldest first. */
  invited: () => Promise<string[]>;
};

type Fixture = {
  settings: CloudStudioSettings;
  origin: string;
  fetch: typeof fetch;
  people: PeopleFixture;
};
type SignIn<F> = (
  fixture: F,
  person: 'admin' | 'editor' | 'contributor' | 'forms',
) => Promise<{ client: CloudClient; member: Member; forms: FormsAccess | undefined }>;

export function peopleContract<F extends Fixture>(
  create: () => Promise<F>,
  signIn: SignIn<F>,
  t: ContractHarness,
): void {
  const { describe, it, equal } = t;
  const ok = (value: unknown, message: string) => {
    equal(Boolean(value), true, message);
  };
  const refusal = (work: Promise<unknown>): Promise<number | null> =>
    work.then(
      () => null,
      (error: unknown) => (error instanceof CloudError ? error.status : -1),
    );
  const withRole = async (
    client: CloudClient,
    role: PersonAccess['role'],
  ): Promise<SitePerson | undefined> =>
    (await client.people()).people.find((person) => person.access.role === role);
  const access = async (client: CloudClient, id: string): Promise<PersonAccess | undefined> =>
    (await client.people()).people.find((person) => person.id === id)?.access;
  /** The link a change waits at. */
  const linkOf = (changed: { confirm?: ConfirmLink }): ConfirmLink => {
    ok(changed.confirm, 'the change waits to be confirmed');
    return changed.confirm ?? { id: '', url: '' };
  };

  describe('people', () => {
    it('lists them, their access and what can be given, for a site’s admins alone', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const site = await client.people();
      equal(
        site.people.map((person) => [person.access.role, person.you === true]).sort(),
        [
          ['admin', true],
          ['contributor', false],
          ['editor', false],
          ['forms', false],
          ['viewer', false],
        ],
        'people who only handle forms are listed too',
      );
      const editor = site.people.find((person) => person.access.role === 'editor');
      equal(editor?.access, {
        role: 'editor',
        grants: [{ collection: 'pages', match: 'admissions/**' }],
        forms: null,
      });
      equal((await withRole(client, 'forms'))?.access.forms, ['contact']);
      equal(site.invites, []);
      ok(
        site.choices.some((choice) => choice.value === 'pages|admissions/**'),
        'the folders are offered',
      );
      equal(
        site.forms.map((form) => form.name),
        ['contact', 'feedback'],
      );

      for (const person of ['editor', 'forms'] as const) {
        const other = await signIn(fixture, person);
        const nobody: PersonAccess = { role: 'admin', grants: null, forms: null };
        const id = editor?.id ?? '';
        equal(await refusal(other.client.people()), 403, `${person} doesn’t see people`);
        equal(await refusal(other.client.changePerson(id, nobody)), 403);
        equal(await refusal(other.client.removePerson(id)), 403);
        equal(await refusal(other.client.invite('new@example.edu', nobody)), 403);
      }
    });

    it('takes access away at once, and ends their sign-in', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const { client: theirs } = await signIn(fixture, 'editor');
      const id = (await withRole(client, 'editor'))?.id ?? '';
      const less: PersonAccess = {
        role: 'contributor',
        grants: [{ collection: 'pages', match: 'admissions/**' }],
        forms: null,
      };
      equal(await client.changePerson(id, less), { ok: true }, 'nothing to confirm');
      equal(await access(client, id), less);
      ok((await refusal(theirs.drafts())) !== null, 'they sign in again, to their new role');

      const forms = (await withRole(client, 'forms'))?.id ?? '';
      equal(await client.removePerson(forms), { ok: true });
      equal(await access(client, forms), undefined, 'forms access goes with them');
      equal(await refusal(client.removePerson(forms)), 404, 'someone gone can’t be removed again');
    });

    it('gives more access only once the person who asked confirms it', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const editor = await withRole(client, 'editor');
      const id = editor?.id ?? '';
      const more: PersonAccess = { role: 'editor', grants: null, forms: ['contact'] };
      const link = linkOf(await client.changePerson(id, more));
      ok(link.url.startsWith(fixture.settings.app), 'on Vesper’s own address');
      equal(await access(client, id), editor?.access, 'nothing has changed yet');
      equal(await client.confirmStatus(link.id), { state: 'waiting' });

      equal(await fixture.people.confirm(link, 'editor'), false, 'nobody else can confirm it');
      equal(await access(client, id), editor?.access);

      equal(await fixture.people.confirm(link, 'admin'), true);
      equal(await access(client, id), more);
      equal(await client.confirmStatus(link.id), { state: 'done' });
      equal(await fixture.people.confirm(link, 'admin'), false, 'a link works once');
    });

    it('moves someone between forms alone and a role on the site', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const id = (await withRole(client, 'forms'))?.id ?? '';
      const viewer: PersonAccess = { role: 'viewer', grants: null, forms: ['contact'] };
      equal(
        await fixture.people.confirm(linkOf(await client.changePerson(id, viewer)), 'admin'),
        true,
      );
      equal(await access(client, id), viewer);
      const forms: PersonAccess = { role: 'forms', grants: null, forms: ['contact'] };
      equal(await client.changePerson(id, forms), { ok: true }, 'back again takes access away');
      equal(await access(client, id), forms);
      const { member } = await signIn(fixture, 'forms');
      equal(member.role, 'forms');
    });

    it('invites once it’s confirmed, and withdraws at once', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const given: PersonAccess = {
        role: 'editor',
        grants: [{ collection: 'blog', publish: false }],
        forms: ['feedback'],
      };
      const link = linkOf(await client.invite('Jo@Example.edu', given));
      equal(await fixture.people.invited(), [], 'nothing is sent yet');
      equal((await client.people()).invites, []);
      equal(await fixture.people.confirm(link, 'admin'), true);
      equal(await fixture.people.invited(), ['jo@example.edu']);
      const [invite] = (await client.people()).invites;
      equal([invite?.email, invite?.access], ['jo@example.edu', given]);
      equal(await client.withdrawInvite(invite?.id ?? ''), { ok: true });
      equal((await client.people()).invites, []);
      equal(await refusal(client.invite('not an address', given)), 400);
    });

    it('forgets a change that’s cancelled, or asked for again', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const id = (await withRole(client, 'viewer'))?.id ?? '';
      const editor: PersonAccess = { role: 'editor', grants: null, forms: null };
      const first = linkOf(await client.changePerson(id, editor));
      await fixture.people.cancel(first, 'admin');
      equal(await client.confirmStatus(first.id), { state: 'cancelled' });
      equal(await fixture.people.confirm(first, 'admin'), false);

      const second = linkOf(await client.changePerson(id, editor));
      equal(await client.cancelChange(second.id), { state: 'cancelled' });
      equal(await fixture.people.confirm(second, 'admin'), false);

      const third = linkOf(await client.changePerson(id, editor));
      const fourth = linkOf(await client.changePerson(id, editor));
      equal(await fixture.people.confirm(third, 'admin'), false, 'only the last one asked for');
      equal((await access(client, id))?.role, 'viewer');
      equal(await fixture.people.confirm(fourth, 'admin'), true);
      equal((await access(client, id))?.role, 'editor');
    });

    it('refuses what can’t be: your own access, no role, no forms', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const you = (await client.people()).people.find((person) => person.you)?.id ?? '';
      const viewer: PersonAccess = { role: 'viewer', grants: null, forms: null };
      equal(await refusal(client.changePerson(you, viewer)), 400);
      equal(await refusal(client.removePerson(you)), 400);
      const id = (await withRole(client, 'viewer'))?.id ?? '';
      equal(await refusal(client.changePerson(id, { ...viewer, role: 'forms' })), 400);
      equal(
        await refusal(client.changePerson(id, { ...viewer, role: 'owner' } as never)),
        400,
        'an unknown role',
      );
      equal(await refusal(client.changePerson('nobody', viewer)), 404);
    });
  });
}
