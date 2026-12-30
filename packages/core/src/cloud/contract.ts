import type { ContractHarness } from '../storage/contract.ts';
import { gitBlobSha } from '../storage/git-blob-sha.ts';
import { draftContents } from './drafts.ts';
import type { Member } from './grants.ts';
import { CloudClient, CloudError, authorizeUrl, createPkce } from './client.ts';
import { createDpopKey } from './dpop.ts';
import { formsContract, type FormsFixture } from './forms-contract.ts';
import { peopleContract, type PeopleFixture } from './people-contract.ts';
import { settingsContract } from './settings-contract.ts';
import { submissionsContract } from './submissions-contract.ts';
import { liveContract, type LiveFixture } from './live-contract.ts';
import {
  encodeChange,
  fromBase64,
  type CloudScheduledEvent,
  type CloudStudioSettings,
  type CloudUser,
  type FormsAccess,
  type ScheduleTrigger,
} from './protocol.ts';

/*
 * What the studio relies on from the cloud's API, as a reusable suite
 * (DECISIONS.md, "The split"). The fake cloud in this repository and the
 * real cloud in its private one both run it, so the studio, tested against
 * the fake, works against the real thing.
 *
 * The fixture's site starts with `src/content/pages/about.md`,
 * `src/content/pages/admissions/index.md`,
 * `src/content/pages/admissions/apply.md` and `src/content/blog/a.md` in a
 * collection layout like the playground's (`pages` and `blog` glob
 * collections), plus `src/content/events/fair.md` in `events`, a scheduled
 * collection (`schedule: true`, so `publishAt` and `unpublishAt`) whose fair
 * goes live at `FAIR_AT`. Its people, by role:
 * - `admin`: site admin;
 * - `editor`: an editor granted `pages` under `admissions/**`, publishing allowed;
 * - `contributor`: a contributor with no grants (the whole site, never publishing);
 * - `viewer`: a viewer;
 * - `forms`: no role on the site, only access to the submissions of its `contact` form.
 *
 * Scheduled publishing starts with no trigger, nothing held and a private
 * repository, until `setSchedule` says otherwise.
 */

/** When the fixture's fair goes live: far enough ahead to stay to come. */
export const FAIR_AT = '2099-01-01T13:00:00.000Z';

/** The fixture's `src/content/events/fair.md`, or another event going live at `at`. */
export function eventFile(title: string, at: string): string {
  return `---\ntitle: ${title}\npublishAt: ${at}\n---\n${title}\n`;
}

export type FixturePerson = 'admin' | 'editor' | 'contributor' | 'viewer' | 'forms';

export type CloudFixture = {
  settings: CloudStudioSettings;
  /** A registered origin for the site's studio. */
  origin: string;
  /** How the suite reaches the app and the API. */
  fetch: typeof fetch;
  /** Who the app signs in next, as if they'd signed in on its page. */
  signInAs: (person: FixturePerson) => void;
  /** Someone publishes straight to the repository, outside the cloud. */
  publishElsewhere: (path: string, text: string) => Promise<void>;
  /** A published file's text, or null. */
  published: (path: string) => Promise<string | null>;
  /** The repository's commits, newest first. */
  commits: () => Promise<{ message: string }[]>;
  /** Makes the host report a status for a commit, where the fixture can. */
  reportDeploy?: (commit: string, state: 'building' | 'live' | 'failed') => void;
  /** The site's scheduled publishing, as a site admin sets it in the dashboard, and its repository's visibility. */
  setSchedule: (settings: {
    trigger: ScheduleTrigger;
    holdScheduledDrafts: boolean;
    publicRepository: boolean;
  }) => Promise<void>;
  /**
   * Runs what falls due in the next `ms`, as the cloud's alarm would once
   * that time had passed. It moves only scheduling's clock: tokens and
   * proofs keep the real time.
   */
  advance: (ms: number) => Promise<void>;
  /** The rebuilds the cloud asked the host or the site's workflow for, oldest first, each with the time it was for. */
  rebuilds: () => Promise<{ at: string }[]>;
  /** The site's forms (`forms-contract.ts`): its deployed manifest has `CONTACT_FORM` and `FEEDBACK_FORM`. */
  forms: FormsFixture;
  /** Vesper's own window, where what gives access is confirmed (`people-contract.ts`). */
  people: PeopleFixture;
  /** WebSockets, for who's here (`live-contract.ts`). */
  live: LiveFixture;
};

export {
  CONTACT_FORM,
  FEEDBACK_FORM,
  type FormsFixture,
  type SentFormEmail,
} from './forms-contract.ts';
export type { LiveFixture } from './live-contract.ts';
export type { PeopleFixture } from './people-contract.ts';

const encoder = new TextEncoder();
const text = (value: string) => encoder.encode(value);
const decoder = new TextDecoder();

export function runCloudContract(
  name: string,
  create: () => Promise<CloudFixture>,
  t: ContractHarness,
): void {
  const { describe, it, equal } = t;
  const ok = (value: unknown, message: string) => {
    equal(Boolean(value), true, message);
  };

  /** Signs a person in through the app, as the studio does, and hands back a client. */
  async function signIn(
    fixture: CloudFixture,
    person: FixturePerson,
  ): Promise<{
    client: CloudClient;
    member: Member;
    user: CloudUser;
    forms: FormsAccess | undefined;
  }> {
    fixture.signInAs(person);
    const redirectUri = `${fixture.origin}/admin/`;
    const { verifier, challenge } = await createPkce();
    const state = `st_${person}_${String(Date.now())}`;
    const answer = await fixture.fetch(
      authorizeUrl(fixture.settings, { redirectUri, state, challenge }),
      { redirect: 'manual' },
    );
    const location = answer.headers.get('location') ?? '';
    equal(
      location.startsWith(`${redirectUri}#/callback?`),
      true,
      'the app sends the browser back to the studio',
    );
    const params = new URLSearchParams(location.slice(location.indexOf('?') + 1));
    equal(params.get('state'), state, 'the state comes back unchanged');
    const code = params.get('code') ?? '';
    const client = new CloudClient({
      settings: fixture.settings,
      key: await createDpopKey(),
      fetch: fixture.fetch,
    });
    const tokens = await client.exchangeCode({ code, verifier, redirectUri });
    return { client, member: tokens.member, user: tokens.user, forms: tokens.forms };
  }

  const pathOf = 'src/content/pages/admissions/apply.md';

  describe(`cloud contract: ${name}`, () => {
    it('signs in with PKCE, once per code, for tokens carrying the member', async () => {
      const fixture = await create();
      const { member } = await signIn(fixture, 'editor');
      equal(member.role, 'editor');
      equal(member.grants?.[0]?.collection, 'pages');

      fixture.signInAs('admin');
      const redirectUri = `${fixture.origin}/admin/`;
      const { verifier, challenge } = await createPkce();
      const answer = await fixture.fetch(
        authorizeUrl(fixture.settings, { redirectUri, state: 'st_twice', challenge }),
        { redirect: 'manual' },
      );
      const location = answer.headers.get('location') ?? '';
      const code = new URLSearchParams(location.slice(location.indexOf('?') + 1)).get('code') ?? '';
      const wrong = new CloudClient({
        settings: fixture.settings,
        key: await createDpopKey(),
        fetch: fixture.fetch,
      });
      const refused = await wrong
        .exchangeCode({ code, verifier: `${verifier}x`, redirectUri })
        .then(
          () => null,
          (error: unknown) => error,
        );
      ok(refused instanceof CloudError, 'a wrong verifier is refused');
      const again = await wrong.exchangeCode({ code, verifier, redirectUri }).then(
        () => null,
        (error: unknown) => error,
      );
      ok(again instanceof CloudError, 'a code works once, even after a failed try');
    });

    it('serves a person’s picture from the API’s own origin, without a token', async () => {
      const fixture = await create();
      for (const person of ['admin', 'editor', 'contributor', 'viewer'] as const) {
        const { user } = await signIn(fixture, person);
        if (user.avatar === undefined) continue;
        equal(
          new URL(user.avatar).origin,
          new URL(fixture.settings.api).origin,
          'a picture never comes from a third party',
        );
        const picture = await fixture.fetch(user.avatar);
        equal(picture.status, 200, 'a picture loads without a token');
        ok(
          (picture.headers.get('content-type') ?? '').startsWith('image/'),
          'a picture is an image',
        );
      }
    });

    it('refuses an address the site hasn’t registered', async () => {
      const fixture = await create();
      fixture.signInAs('admin');
      const { challenge } = await createPkce();
      const answer = await fixture.fetch(
        authorizeUrl(fixture.settings, {
          redirectUri: 'https://elsewhere.example/admin/',
          state: 'st_elsewhere',
          challenge,
        }),
        { redirect: 'manual' },
      );
      equal(
        (answer.headers.get('location') ?? '').startsWith('https://elsewhere.example'),
        false,
        'no code goes to an unregistered address',
      );
    });

    it('binds tokens to the key, and rotates refresh tokens once each', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const tree = await client.tree();
      ok(
        tree.entries.some((e) => e.path === pathOf),
        'the tree lists the site’s files',
      );

      // A request without a proof, or with another key's, is refused.
      const plain = await fixture.fetch(
        `${fixture.settings.api}/sites/${fixture.settings.project}/tree`,
        { headers: { Authorization: 'DPoP stolen' } },
      );
      equal(plain.status, 401, 'a request without a valid token and proof is refused');

      const latest: { refresh: string | null } = { refresh: null };
      const watched = new CloudClient({
        settings: fixture.settings,
        key: await createDpopKey(),
        fetch: fixture.fetch,
        onTokens: (tokens) => {
          latest.refresh = tokens?.refresh ?? null;
        },
      });
      fixture.signInAs('admin');
      const { verifier, challenge } = await createPkce();
      const redirectUri = `${fixture.origin}/admin/`;
      const answer = await fixture.fetch(
        authorizeUrl(fixture.settings, { redirectUri, state: 'st_rotate', challenge }),
        { redirect: 'manual' },
      );
      const location = answer.headers.get('location') ?? '';
      await watched.exchangeCode({
        code: new URLSearchParams(location.slice(location.indexOf('?') + 1)).get('code') ?? '',
        verifier,
        redirectUri,
      });
      const first = latest.refresh;
      await watched.refresh();
      ok(latest.refresh && latest.refresh !== first, 'a refresh hands out a new refresh token');

      // The used one, from any key, ends the sign-in.
      const thief = new CloudClient({
        settings: fixture.settings,
        key: await createDpopKey(),
        fetch: fixture.fetch,
        tokens: { access: 'x', refresh: first ?? '', expiresAt: 0 },
      });
      const stolen = await thief.refresh().then(
        () => null,
        (error: unknown) => error,
      );
      ok(stolen instanceof CloudError, 'a used refresh token is refused');
      const after = await watched.refresh().then(
        () => null,
        (error: unknown) => error,
      );
      ok(after instanceof CloudError, 'reusing a refresh token ends that whole sign-in');
    });

    it('saves drafts the published site doesn’t see, with conflicts for stale versions', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const before = await fixture.published(pathOf);
      const base = (await client.tree()).entries.find((e) => e.path === pathOf)?.version ?? null;
      const saved = await client.saveDraft({
        changes: [
          encodeChange({
            op: 'put',
            path: pathOf,
            bytes: text('Draft one\n'),
            expectedVersion: base,
          }),
        ],
        message: { summary: 'Update “Apply” in Pages', trailers: { 'Vesper-Collection': 'pages' } },
      });
      equal(saved.ok, true, 'the draft is saved');
      equal(await fixture.published(pathOf), before, 'nothing is published');
      const { drafts } = await client.drafts();
      const draft = drafts.find((d) => d.files.some((f) => f.path === pathOf));
      const file = draft?.files.find((f) => f.path === pathOf);
      equal(
        file?.op === 'put' ? file.version : null,
        await gitBlobSha(text('Draft one\n')),
        'the draft’s version is its bytes’ blob SHA',
      );
      const blobs = await client.blobs([file?.op === 'put' ? file.version : '']);
      const bytes = Object.values(blobs.blobs)[0];
      equal(
        bytes && decoder.decode(fromBase64(bytes)),
        'Draft one\n',
        'the draft’s bytes can be read',
      );

      const stale = await client.saveDraft({
        changes: [
          encodeChange({
            op: 'put',
            path: pathOf,
            bytes: text('Draft two\n'),
            expectedVersion: base,
          }),
        ],
        message: { summary: 'Update' },
      });
      equal(!stale.ok && stale.reason, 'conflict', 'a save from a stale version is a conflict');
    });

    it('publishes and holds a draft only as its sender last saw it', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const { client: contributor } = await signIn(fixture, 'contributor');
      await fixture.setSchedule({
        trigger: null,
        holdScheduledDrafts: true,
        publicRepository: false,
      });
      const save = async (words: string) => {
        const [now] = (await contributor.drafts()).drafts;
        const file = now?.files[0];
        await contributor.saveDraft({
          changes: [
            encodeChange({
              op: 'put',
              path: pathOf,
              bytes: text(words),
              ...(file?.op === 'put' ? { expectedVersion: file.version } : {}),
            }),
          ],
          message: { summary: 'Update “Apply”' },
        });
        const [draft] = (await client.drafts()).drafts;
        return { id: draft?.id ?? '', seen: draft ? draftContents(draft) : '' };
      };
      const first = await save('One\n');
      const second = await save('Two\n');
      equal(second.id, first.id, 'a later save joins the draft');
      const seen = { [first.id]: first.seen };
      const refused = await client.publish([first.id], seen);
      equal(!refused.ok && refused.reason, 'changed', 'words saved since aren’t published');
      const at = new Date(Date.now() + 24 * 3600_000).toISOString();
      const held = await client.hold([first.id], at, seen);
      equal(!held.ok && held.reason, 'changed', 'nor scheduled');
      equal(
        (await client.publish([second.id], { [second.id]: second.seen })).ok,
        true,
        'seen as it is, it goes out',
      );
      equal(await fixture.published(pathOf), 'Two\n');
    });

    it('shows only site admins the repository’s files that aren’t part of the site', async () => {
      const fixture = await create();
      const { client: admin } = await signIn(fixture, 'admin');
      const { client: viewer } = await signIn(fixture, 'viewer');
      await fixture.publishElsewhere('notes/plans.txt', 'For developers\n');
      const version = await gitBlobSha(text('For developers\n'));
      const lists = async (client: CloudClient) =>
        (await client.tree()).entries.some((e) => e.path === 'notes/plans.txt');
      const reads = async (client: CloudClient) =>
        (await client.blobs([version])).blobs[version] !== undefined;
      equal(await lists(admin), true, 'an admin sees them');
      equal(await reads(admin), true, 'and reads them');
      equal(await lists(viewer), false, 'a viewer doesn’t');
      equal(await reads(viewer), false, 'nor reads one by its version');
    });

    it('lists a file’s publishes newest first with their people, and only to who may read it', async () => {
      const fixture = await create();
      const { client: admin } = await signIn(fixture, 'admin');
      const { client: contributor, user } = await signIn(fixture, 'contributor');
      const { client: viewer } = await signIn(fixture, 'viewer');
      const publish = async (client: CloudClient, words: string) => {
        await client.saveDraft({
          changes: [encodeChange({ op: 'put', path: pathOf, bytes: text(words) })],
          message: { summary: `Say ${words.trim()}`, trailers: { 'Vesper-Collection': 'pages' } },
        });
        const [draft] = (await admin.drafts()).drafts;
        const sent = await admin.publish([draft?.id ?? '']);
        equal(sent.ok, true, 'it’s published');
      };
      const before = await fixture.published(pathOf);
      await publish(admin, 'One\n');
      await publish(contributor, 'Two\n');
      const { versions, blobs, more } = await viewer.history(pathOf);
      equal(more, false);
      equal(
        versions.slice(0, 2).map((v) => [v.summary, v.studio, v.by.length]),
        [
          ['Say Two', true, 2],
          ['Say One', true, 1],
        ],
        'the newest first, with everyone whose work was in it',
      );
      equal(versions[0]?.by[1], { name: user.name, id: user.id }, 'its author by name and ID');
      equal(versions[2]?.studio, false, 'what was there before the studio is there too');
      equal(
        JSON.stringify(versions).includes('@'),
        false,
        'and nobody’s address, not even a no-reply one',
      );
      const words = (version: string | undefined) =>
        decoder.decode(fromBase64(blobs[version ?? ''] ?? ''));
      equal(words(versions[1]?.version), 'One\n', 'each with its bytes');
      equal(words(versions[2]?.version), before);
      const again = await viewer.history(pathOf, versions[1]?.commit ?? '');
      equal(again.versions[0]?.commit, versions[1]?.commit, 'going on starts where it’s told');
      const one = await viewer.version(pathOf, versions[1]?.commit ?? '');
      equal(one && decoder.decode(fromBase64(one.bytes)), 'One\n', 'a version by its commit');
      equal(await viewer.version(pathOf, '0'.repeat(40)), null, 'and none that isn’t the site’s');

      await fixture.publishElsewhere('notes/plans.txt', 'For developers\n');
      const notes = await admin.history('notes/plans.txt');
      equal(notes.versions.length, 1, 'an admin reads any file’s');
      const refused = await viewer.history('notes/plans.txt').then(
        () => null,
        (error: unknown) => (error instanceof CloudError ? error.status : error),
      );
      equal(refused, 404, 'nobody else a file that isn’t part of the site');
      equal(await viewer.version('notes/plans.txt', notes.versions[0]?.commit ?? ''), null);
      equal(await viewer.version('../outside.md', versions[1]?.commit ?? ''), null);
    });

    it('lists what was deleted, and takes it back as a draft', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const path = 'src/content/blog/a.md';
      const before = await fixture.published(path);
      const file = (await client.tree()).entries.find((e) => e.path === path);
      await client.saveDraft({
        changes: [encodeChange({ op: 'delete', path, expectedVersion: file?.version ?? '' })],
        message: { summary: 'Delete “A”' },
      });
      await client.publish([(await client.drafts()).drafts[0]?.id ?? '']);
      equal(await fixture.published(path), null, 'it’s gone');
      const { client: viewer } = await signIn(fixture, 'viewer');
      const { files, blobs } = await viewer.removed('src/content/blog/');
      equal(
        files.map((f) => [f.path, f.version, f.by.length]),
        [[path, file?.version, 1]],
      );
      const bytes = blobs[file?.version ?? ''] ?? '';
      equal(decoder.decode(fromBase64(bytes)), before, 'as it last was');
      const saved = await client.saveDraft({
        changes: [{ op: 'put', path, bytes, expectedVersion: null }],
        message: { summary: 'Restore “A”' },
      });
      equal(saved.ok, true);
      equal(await fixture.published(path), null, 'which nobody sees until it’s published');
    });

    it('lets editors change only the redirects in vercel.json', async () => {
      const fixture = await create();
      const { client: admin } = await signIn(fixture, 'admin');
      const { client: contributor } = await signIn(fixture, 'contributor');
      const save = async (client: CloudClient, value: unknown) => {
        const file = (await client.drafts()).drafts
          .flatMap((d) => d.files)
          .find((f) => f.path === 'vercel.json');
        return client.saveDraft({
          changes: [
            encodeChange({
              op: 'put',
              path: 'vercel.json',
              bytes: text(JSON.stringify(value)),
              expectedVersion: file?.op === 'put' ? file.version : null,
            }),
          ],
          message: { summary: 'Update redirects' },
        });
      };
      const redirects = [{ source: '/a', destination: '/b/' }];
      equal((await save(admin, { cleanUrls: true })).ok, true, 'an admin changes its settings');
      equal(
        (await save(contributor, { cleanUrls: true, redirects })).ok,
        true,
        'redirects can go in',
      );
      const refused = await save(contributor, { cleanUrls: false, redirects });
      equal(!refused.ok && refused.reason, 'forbidden', 'the other settings can’t change');
    });

    it('publishes drafts as one commit, and clears them', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const commits = (await fixture.commits()).length;
      await client.saveDraft({
        changes: [encodeChange({ op: 'put', path: pathOf, bytes: text('Apply now\n') })],
        message: { summary: 'Update “Apply” in Pages' },
      });
      await client.saveDraft({
        changes: [encodeChange({ op: 'put', path: 'src/content/blog/a.md', bytes: text('A2\n') })],
        message: { summary: 'Update “A” in Blog posts' },
      });
      const ids = (await client.drafts()).drafts.map((d) => d.id);
      equal(ids.length, 2, 'two drafts wait');
      const result = await client.publish(ids);
      equal(result.ok, true, 'the drafts are published');
      equal((await fixture.commits()).length, commits + 1, 'as one commit');
      equal(await fixture.published(pathOf), 'Apply now\n');
      equal(await fixture.published('src/content/blog/a.md'), 'A2\n');
      equal((await client.drafts()).drafts.length, 0, 'and the drafts are gone');
      if (result.ok && fixture.reportDeploy) {
        fixture.reportDeploy(result.commit, 'live');
        equal((await client.status(result.commit)).state, 'live', 'deploy status is reported');
      }
    });

    it('keeps an unfinished entry as a draft, and publishes it only once it’s finished', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      const post = 'src/content/blog/a.md';
      const save = (path: string, body: string, unfinished?: Record<string, boolean>) =>
        client.saveDraft({
          changes: [encodeChange({ op: 'put', path, bytes: text(body) })],
          message: { summary: `Update ${path}` },
          ...(unfinished ? { unfinished } : {}),
        });
      await save(pathOf, 'Half\n', { [pathOf]: true });
      const draft = async () => (await client.drafts()).drafts[0];
      equal((await draft())?.unfinished, [pathOf], 'the draft says what isn’t finished');
      const id = (await draft())?.id ?? '';
      const commits = (await fixture.commits()).length;
      equal(reason(await client.publish([id])), 'rejected', 'it can’t be published');
      equal((await fixture.commits()).length, commits, 'and nothing is');
      const asked = await client.requestReview({ drafts: [id], note: '' }).then(
        () => 'asked',
        () => 'refused',
      );
      equal(asked, 'refused', 'nor sent for review');

      // A save that checked nothing, such as a page move rewriting a link, leaves it as it was.
      await save(pathOf, 'Half, linked\n');
      equal((await draft())?.unfinished, [pathOf], 'a save that says nothing changes nothing');
      const moved = 'src/content/pages/admissions/enrol.md';
      await client.saveDraft({
        changes: [encodeChange({ op: 'move', from: pathOf, to: moved })],
        message: { summary: 'Move “Apply”' },
      });
      equal((await draft())?.unfinished, [moved], 'a move takes it along');
      await save(moved, 'Whole\n', { [moved]: false });
      equal((await draft())?.unfinished, undefined, 'finished, the draft says nothing');
      equal((await client.publish([(await draft())?.id ?? ''])).ok, true, 'and is published');

      // A file that holds many entries names each.
      await save(post, 'Two\n', { [`${post}#one`]: true, [`${post}#two`]: true });
      await save(post, 'Two, one done\n', { [`${post}#one`]: false });
      equal((await draft())?.unfinished, [`${post}#two`], 'each entry is finished on its own');
    });

    it('says which files were published last, by whom', async () => {
      const fixture = await create();
      const { client, user } = await signIn(fixture, 'admin');
      const { client: viewer } = await signIn(fixture, 'viewer');
      equal((await client.published()).files, [], 'nothing has been published through the cloud');
      const publish = async (paths: readonly string[], body: string) => {
        for (const path of paths) {
          await client.saveDraft({
            changes: [encodeChange({ op: 'put', path, bytes: text(body) })],
            message: { summary: `Update ${path}` },
          });
        }
        await client.publish((await client.drafts()).drafts.map((d) => d.id));
        // Their times are told apart by the millisecond.
        await new Promise((resolve) => setTimeout(resolve, 5));
      };
      const post = 'src/content/blog/a.md';
      await publish([pathOf, post], 'One\n');
      await publish([post], 'Two\n');
      const { files } = await viewer.published();
      equal(
        files.map((f) => f.path),
        [post, pathOf],
        'each file once, the last published first',
      );
      equal(files[0]?.by, { id: user.id, name: user.name }, 'by whoever published it');
      ok(Date.parse(files[0]?.at ?? '') > Date.parse(files[1]?.at ?? ''), 'and when');
    });

    it('credits everyone whose drafts a publish carries, each once, at no-reply addresses', async () => {
      const fixture = await create();
      const contributor = await signIn(fixture, 'contributor');
      const editor = await signIn(fixture, 'editor');
      const admin = await signIn(fixture, 'admin');
      const post = 'src/content/blog/a.md';
      const save = (who: { client: CloudClient }, path: string, body: string, collection: string) =>
        who.client.saveDraft({
          changes: [encodeChange({ op: 'put', path, bytes: text(body) })],
          message: { summary: `Update ${path}`, trailers: { 'Vesper-Collection': collection } },
        });
      // Two people on each draft, and the publisher on the second.
      await save(contributor, pathOf, 'Apply, drafted\n', 'pages');
      await save(editor, pathOf, 'Apply, edited\n', 'pages');
      await save(contributor, post, 'A, drafted\n', 'blog');
      await save(admin, post, 'A, edited\n', 'blog');
      const { drafts } = await admin.client.drafts();
      const apply = drafts.find((d) => d.files.some((f) => f.path === pathOf));
      const blog = drafts.find((d) => d.files.some((f) => f.path === post));
      equal(
        apply?.authors.map((a) => a.id),
        [contributor.user.id, editor.user.id],
        'a draft lists everyone who saved it, in the order they first did',
      );
      equal(
        blog?.authors.map((a) => a.id),
        [contributor.user.id, admin.user.id],
        'each draft its own',
      );

      const result = await admin.client.publish([apply?.id ?? '', blog?.id ?? '']);
      equal(result.ok, true, 'the drafts are published');
      const lines = ((await fixture.commits())[0]?.message ?? '').split('\n');
      const values = (key: string) =>
        lines
          .filter((line) => line.startsWith(`${key}: `))
          .map((line) => line.slice(key.length + 2));
      const people = [admin.user, contributor.user, editor.user];
      equal(
        values('Vesper-Editor'),
        people.map((p) => p.id),
        'the publisher first, then each draft’s authors in order, each once',
      );
      const credited = values('Co-authored-by');
      equal(credited.length, people.length, 'each in a Co-authored-by of their own');
      people.forEach((person, index) => {
        const line = credited[index] ?? '';
        ok(
          line.startsWith(`${person.name} <${person.id}@`) && line.endsWith('>'),
          `${person.name} is named, at an address made from their ID`,
        );
        ok(!line.includes(person.email), 'never at their email');
      });
      equal(values('Vesper-Collection'), ['pages', 'blog'], 'and every collection is named');
    });

    it('reports a change published since the draft began as a conflict, and rebases on request', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      await client.saveDraft({
        changes: [encodeChange({ op: 'put', path: pathOf, bytes: text('Mine\n') })],
        message: { summary: 'Mine' },
      });
      await fixture.publishElsewhere(pathOf, 'Theirs\n');
      const id = (await client.drafts()).drafts[0]?.id ?? '';
      const result = await client.publish([id]);
      equal(
        !result.ok && result.reason,
        'conflict',
        'publishing over a newer version is a conflict',
      );
      equal(await fixture.published(pathOf), 'Theirs\n', 'and nothing is overwritten');
      await client.rebaseDraft(id, [pathOf]);
      equal((await client.publish([id])).ok, true, 'kept and rebased, it publishes');
      equal(await fixture.published(pathOf), 'Mine\n');
    });

    it('discards a draft', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'admin');
      await client.saveDraft({
        changes: [encodeChange({ op: 'put', path: pathOf, bytes: text('Never mind\n') })],
        message: { summary: 'Never mind' },
      });
      const id = (await client.drafts()).drafts[0]?.id ?? '';
      await client.discardDraft(id);
      equal((await client.drafts()).drafts.length, 0, 'the draft is gone');
    });

    it('keeps a folder grant to its folder, in drafts and in publishing', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'editor');
      const inside = await client.saveDraft({
        changes: [encodeChange({ op: 'put', path: pathOf, bytes: text('Inside\n') })],
        message: { summary: 'Inside' },
      });
      equal(inside.ok, true, 'a page in the granted folder can be drafted');
      const outside = await client.saveDraft({
        changes: [
          encodeChange({ op: 'put', path: 'src/content/pages/about.md', bytes: text('Outside\n') }),
        ],
        message: { summary: 'Outside' },
      });
      equal(!outside.ok && outside.reason, 'forbidden', 'a page outside it can’t');

      // An admin's draft outside the grant can't be published by the editor.
      const { client: admin } = await signIn(fixture, 'admin');
      await admin.saveDraft({
        changes: [
          encodeChange({ op: 'put', path: 'src/content/pages/about.md', bytes: text('Admin\n') }),
        ],
        message: { summary: 'Admin' },
      });
      const drafts = (await client.drafts()).drafts;
      const theirs = drafts.find((d) =>
        d.files.some((f) => f.path === 'src/content/pages/about.md'),
      );
      const refused = await client.publish([theirs?.id ?? '']);
      equal(!refused.ok && refused.reason, 'forbidden', 'nor can anything outside it be published');
    });

    it('lets contributors request review, and approvers answer and publish', async () => {
      const fixture = await create();
      const { client: contributor } = await signIn(fixture, 'contributor');
      await contributor.saveDraft({
        changes: [encodeChange({ op: 'put', path: pathOf, bytes: text('Please review\n') })],
        message: { summary: 'Please review' },
      });
      const id = (await contributor.drafts()).drafts[0]?.id ?? '';
      const refused = await contributor.publish([id]);
      equal(!refused.ok && refused.reason, 'forbidden', 'a contributor can’t publish');
      const review = await contributor.requestReview({ drafts: [id], note: 'New deadline' });
      equal(review.state, 'open');
      equal(
        (await contributor.drafts()).drafts[0]?.review,
        review.id,
        'the draft points at its review',
      );

      const { client: admin } = await signIn(fixture, 'admin');
      const answered = await admin.answerReview(review.id, {
        action: 'request-changes',
        body: 'Say which date.',
      });
      equal(answered.state, 'changes-requested');
      const answeredBack = await contributor
        .answerReview(review.id, { action: 'comment', body: 'Done' })
        .then(
          () => null,
          (error: unknown) => error,
        );
      ok(answeredBack instanceof CloudError, 'only an approver answers a review');
      equal((await admin.publish([id])).ok, true, 'an approver publishes it');
      equal((await admin.reviews()).reviews.length, 0, 'and the review closes');
    });

    it('keeps a review with its drafts as they join, are asked about again, and are published', async () => {
      const fixture = await create();
      const { client: contributor } = await signIn(fixture, 'contributor');
      const { client: admin } = await signIn(fixture, 'admin');
      const draft = async (name: string) => {
        const path = `src/content/blog/${name}.md`;
        await contributor.saveDraft({
          changes: [encodeChange({ op: 'put', path, bytes: text(`${name}\n`) })],
          message: { summary: name },
        });
        const { drafts } = await contributor.drafts();
        return drafts.find((d) => d.files.some((f) => f.path === path))?.id ?? '';
      };
      const reviews = async () => (await admin.reviews()).reviews.map((r) => [r.id, r.drafts]);

      const first = await draft('first');
      const second = await draft('second');
      const review = await contributor.requestReview({ drafts: [second], note: '' });
      // One save of both files makes one draft of the two, as a move and its links do.
      await contributor.saveDraft({
        changes: ['first', 'second'].map((name) =>
          encodeChange({
            op: 'put',
            path: `src/content/blog/${name}.md`,
            bytes: text(`${name}, both\n`),
          }),
        ),
        message: { summary: 'Both' },
      });
      const joined = (await admin.drafts()).drafts[0]?.id ?? '';
      equal((await admin.drafts()).drafts.length, 1, 'the two are one draft');
      ok([first, second].includes(joined), 'under the ID one of them had');
      equal(await reviews(), [[review.id, [joined]]], 'and the review is of that one');
      equal(
        (await admin.answerReview(review.id, { action: 'comment', body: 'Reading it' })).state,
        'open',
        'so it can still be answered',
      );

      const third = await draft('third');
      const again = await contributor.requestReview({ drafts: [joined, third], note: '' });
      equal(
        await reviews(),
        [[again.id, [joined, third]]],
        'asked again, a draft is in one review',
      );
      equal((await admin.publish([joined])).ok, true);
      equal(await reviews(), [[again.id, [third]]], 'what wasn’t published still waits');
      await contributor.discardDraft(third);
      equal(await reviews(), [], 'and a review of nothing is over');
    });

    it('lets viewers read and nothing more', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'viewer');
      ok((await client.tree()).entries.length > 0, 'a viewer reads the site');
      const saved = await client.saveDraft({
        changes: [encodeChange({ op: 'put', path: pathOf, bytes: text('Viewer\n') })],
        message: { summary: 'Viewer' },
      });
      equal(!saved.ok && saved.reason, 'forbidden', 'a viewer can’t draft');
    });

    // Scheduled publishing (spec §6.17): the cloud's half of Phase 4.5.
    const fair = 'src/content/events/fair.md';
    const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    const eventAt = (events: CloudScheduledEvent[], path: string) =>
      events.find((event) => event.path === path && event.change === 'publish');
    const draftEvent = (client: CloudClient, name: string, at: string) =>
      client.saveDraft({
        changes: [
          encodeChange({
            op: 'put',
            path: `src/content/events/${name}.md`,
            bytes: text(eventFile(name, at)),
          }),
        ],
        message: {
          summary: `Add “${name}” in Events`,
          trailers: { 'Vesper-Collection': 'events' },
        },
      });
    const reason = (answer: { ok: boolean; reason?: string }) => !answer.ok && answer.reason;

    it('says how the site publishes on schedule, and what’s still to come', async () => {
      const fixture = await create();
      const { client } = await signIn(fixture, 'viewer');
      const quiet = await client.schedule();
      equal(quiet.trigger, null, 'no trigger until a site admin chooses one');
      equal(quiet.holdScheduledDrafts, false, 'nothing is held unless a site admin asks');
      equal(quiet.publicRepository, false);
      equal(quiet.events, [], 'without a trigger, a time in the files waits for the next build');

      await fixture.setSchedule({
        trigger: 'dispatch',
        holdScheduledDrafts: false,
        publicRepository: true,
      });
      const set = await client.schedule();
      equal(set.trigger, 'dispatch');
      equal(set.publicRepository, true);
      equal(eventAt(set.events, fair)?.at, FAIR_AT, 'a time in the files is listed');
      equal(eventAt(set.events, fair)?.state, 'waiting', 'waiting for its rebuild');
    });

    it('asks for one rebuild at a time, however many changes share it', async () => {
      const fixture = await create();
      await fixture.setSchedule({
        trigger: 'hook',
        holdScheduledDrafts: false,
        publicRepository: false,
      });
      const { client } = await signIn(fixture, 'admin');
      const at = soon(5);
      await draftEvent(client, 'open-day', at);
      await draftEvent(client, 'talk', at);
      const ids = (await client.drafts()).drafts.map((d) => d.id);
      equal((await client.publish(ids)).ok, true, 'published, with a time still to come');
      const states = async () =>
        (await client.schedule()).events.filter((e) => e.at === at).map((e) => e.state);
      equal(await states(), ['waiting', 'waiting'], 'both wait for their time');
      equal(await fixture.rebuilds(), [], 'nothing is rebuilt before it');

      await fixture.advance(10 * 60_000);
      equal(await fixture.rebuilds(), [{ at }], 'one rebuild for both, at their time');
      equal(await states(), ['started', 'started'], 'and both say so');
      await fixture.advance(10 * 60_000);
      equal((await fixture.rebuilds()).length, 1, 'once');
    });

    it('holds drafts until their time, then publishes them as one commit, crediting whoever held them', async () => {
      const fixture = await create();
      await fixture.setSchedule({
        trigger: 'dispatch',
        holdScheduledDrafts: true,
        publicRepository: true,
      });
      const { client, user } = await signIn(fixture, 'admin');
      const path = 'src/content/events/gala.md';
      const at = soon(5);
      await draftEvent(client, 'gala', at);
      const id = (await client.drafts()).drafts[0]?.id ?? '';
      const held = await client.hold([id], at);
      equal(held.ok, true, 'the draft is held');
      const event = held.ok ? held.event : undefined;
      equal(event?.state, 'held');
      equal(event?.path, path, 'the change names the entry’s file');
      equal(event?.held?.drafts, [id]);
      equal(event?.held?.by.id, user.id, 'and who held it');
      equal((await client.drafts()).drafts[0]?.held?.at, at, 'the draft says until when');
      const commits = (await fixture.commits()).length;
      equal(await fixture.published(path), null, 'nothing is published before the time');

      await fixture.advance(10 * 60_000);
      equal(await fixture.published(path), eventFile('gala', at), 'at its time it’s published');
      const log = await fixture.commits();
      equal(log.length, commits + 1, 'as one commit');
      ok(
        (log[0]?.message ?? '').split('\n').includes(`Vesper-Editor: ${user.id}`),
        'crediting whoever held it',
      );
      equal((await client.drafts()).drafts, [], 'the draft is gone');
      equal(
        eventAt((await client.schedule()).events, path)?.state,
        'started',
        'the change is done',
      );
      equal(
        await fixture.rebuilds(),
        [],
        'its publish starts the build, so no rebuild is asked for',
      );
    });

    it('holds only what the member could publish, for a time still to come, on a site that holds', async () => {
      const fixture = await create();
      const { client: admin } = await signIn(fixture, 'admin');
      const { client: editor } = await signIn(fixture, 'editor');
      const { client: contributor } = await signIn(fixture, 'contributor');
      const at = soon(5);
      await draftEvent(contributor, 'reunion', at);
      const id = (await admin.drafts()).drafts[0]?.id ?? '';
      equal(reason(await admin.hold([id], at)), 'rejected', 'a site that doesn’t hold refuses');

      await fixture.setSchedule({
        trigger: null,
        holdScheduledDrafts: true,
        publicRepository: false,
      });
      equal(reason(await contributor.hold([id], at)), 'forbidden', 'a contributor can’t publish');
      equal(reason(await editor.hold([id], at)), 'forbidden', 'nor an editor outside their grant');
      equal(reason(await admin.hold([id], soon(-1))), 'rejected', 'nor is a time that has passed');
      equal(
        (await admin.hold([id], at)).ok,
        true,
        'an approver holds it, with or without a trigger',
      );
    });

    it('never sends out a held draft that isn’t finished', async () => {
      const fixture = await create();
      await fixture.setSchedule({
        trigger: null,
        holdScheduledDrafts: true,
        publicRepository: false,
      });
      const { client } = await signIn(fixture, 'admin');
      const at = soon(5);
      const path = 'src/content/events/ball.md';
      await draftEvent(client, 'ball', at);
      const id = (await client.drafts()).drafts[0]?.id ?? '';
      const mark = (isUnfinished: boolean, body: string) =>
        client.saveDraft({
          changes: [encodeChange({ op: 'put', path, bytes: text(eventFile(body, at)) })],
          message: { summary: 'Update “ball”' },
          unfinished: { [path]: isUnfinished },
        });
      await mark(true, 'half a ball');
      equal(reason(await client.hold([id], at)), 'rejected', 'an unfinished draft can’t be held');
      await mark(false, 'ball');
      equal((await client.hold([id], at)).ok, true, 'a finished one can');
      await mark(true, 'half a ball');
      await fixture.advance(10 * 60_000);
      equal(
        await fixture.published(path),
        null,
        'unfinished since, it isn’t published at its time',
      );
      const event = eventAt((await client.schedule()).events, path);
      equal(event?.state, 'failed');
      ok(event?.message, 'and the change says why');
      equal((await client.drafts()).drafts.length, 1, 'the draft stays');
    });

    it('lets a held change go back to being a draft', async () => {
      const fixture = await create();
      await fixture.setSchedule({
        trigger: 'dispatch',
        holdScheduledDrafts: true,
        publicRepository: false,
      });
      const { client } = await signIn(fixture, 'admin');
      const at = soon(5);
      await draftEvent(client, 'picnic', at);
      const id = (await client.drafts()).drafts[0]?.id ?? '';
      const held = await client.hold([id], at);
      await client.release(held.ok ? held.event.id : '');
      const draft = (await client.drafts()).drafts[0];
      equal(draft?.id, id, 'the draft stays');
      equal(draft?.held, undefined, 'no longer held');
      const path = 'src/content/events/picnic.md';
      equal(eventAt((await client.schedule()).events, path), undefined, 'nothing waits');
      await fixture.advance(10 * 60_000);
      equal(await fixture.published(path), null, 'and nothing is published at the time');
    });

    it('keeps a schedule with its drafts as a save joins them, at the later of two times', async () => {
      const fixture = await create();
      await fixture.setSchedule({
        trigger: null,
        holdScheduledDrafts: true,
        publicRepository: false,
      });
      const { client } = await signIn(fixture, 'admin');
      const names = ['gala', 'picnic'];
      const path = (name: string) => `src/content/events/${name}.md`;
      const times = [soon(5), soon(20)];
      for (const [index, name] of names.entries()) {
        const at = times[index] ?? '';
        await draftEvent(client, name, at);
        const { drafts } = await client.drafts();
        const id = drafts.find((d) => d.files.some((f) => f.path === path(name)))?.id ?? '';
        equal((await client.hold([id], at)).ok, true);
      }
      await client.saveDraft({
        changes: names.map((name, index) =>
          encodeChange({
            op: 'put',
            path: path(name),
            bytes: text(eventFile(`${name}, both`, times[index] ?? '')),
          }),
        ),
        message: { summary: 'Both' },
      });
      const [draft, ...others] = (await client.drafts()).drafts;
      equal(others, [], 'the two are one draft');
      equal(draft?.held?.at, times[1], 'which waits for the later time');
      equal(
        (await client.schedule()).events.map((e) => [e.state, e.held?.drafts]),
        [['held', [draft?.id]]],
      );
      await fixture.advance(10 * 60_000);
      equal(await fixture.published(path('gala')), null, 'nothing goes out before it');
      await fixture.advance(30 * 60_000);
      for (const [index, name] of names.entries()) {
        equal(await fixture.published(path(name)), eventFile(`${name}, both`, times[index] ?? ''));
      }
    });

    it('publishes nothing held whose file changed since, and says why', async () => {
      const fixture = await create();
      await fixture.setSchedule({
        trigger: 'dispatch',
        holdScheduledDrafts: true,
        publicRepository: false,
      });
      const { client } = await signIn(fixture, 'admin');
      const at = soon(5);
      await client.saveDraft({
        changes: [
          encodeChange({ op: 'put', path: fair, bytes: text(eventFile('Fair, sooner', at)) }),
        ],
        message: { summary: 'Update “Fair” in Events' },
      });
      const id = (await client.drafts()).drafts[0]?.id ?? '';
      equal((await client.hold([id], at)).ok, true, 'the draft is held');
      await fixture.publishElsewhere(fair, eventFile('Fair, moved', FAIR_AT));

      await fixture.advance(10 * 60_000);
      equal(
        await fixture.published(fair),
        eventFile('Fair, moved', FAIR_AT),
        'nothing is overwritten',
      );
      const failed = (await client.schedule()).events.find((e) => e.held?.drafts.includes(id));
      equal(failed?.state, 'failed', 'the change failed');
      ok((failed?.message ?? '').length > 0, 'and says why, in words');
      const draft = (await client.drafts()).drafts[0];
      equal(draft?.id, id, 'the draft is kept');
      equal(draft?.held, undefined, 'and waits no more');
    });

    formsContract(create, t);
    submissionsContract(create, signIn, t);
    liveContract(create, signIn, t);
    peopleContract(create, signIn, t);
    settingsContract(create, signIn, t);
  });
}
