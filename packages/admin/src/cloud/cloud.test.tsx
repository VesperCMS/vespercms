// @vitest-environment jsdom
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CloudClient,
  authorizeUrl,
  createDpopKey,
  createPkce,
  encodeChange,
  fromBase64,
} from '@vespercms/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCloudFake, type CloudFake } from '../../../../scripts/cloud-fake.mjs';
import { createGitHubFake, type GitHubFake } from '../../../../scripts/github-fake.mjs';
import { keyValueStore, type KeyValueStore } from '../app/idb.ts';
import { PANES } from '../app/panes.tsx';
import { expectNoViolations, playgroundManifest } from '../test/helpers.tsx';
import { addressWords } from '../screens/EntryEditor.tsx';
import { CloudGate } from './CloudGate.tsx';
import type { CloudSettings, StoredSession } from './session.ts';

/*
 * The studio connected to the cloud (spec §6.9) against the fake cloud,
 * which publishes to a fake GitHub over real git seeded with the
 * playground: signing in, staying signed in, and saves as drafts.
 */

const playground = join(process.cwd(), 'apps/playground');
const ORIGIN = window.location.origin;

const dirs: string[] = [];
let seeded: string;
let github: GitHubFake;
let cloud: CloudFake;
let settings: CloudSettings;
let store: KeyValueStore<StoredSession>;
let storeCount = 0;

const options = { manifest: playgroundManifest, siteName: 'Playground', siteUrl: '/' };

// Seeding starts a git process per file, so the playground is seeded once and copied per test.
beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-studio-cloud-'));
  dirs.push(dir);
  seeded = join(dir, 'seeded.git');
  createGitHubFake({ dir: seeded, login: 'vesper[bot]' }).seedFolder(playground);
}, 60_000);

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-studio-cloud-'));
  dirs.push(dir);
  cpSync(seeded, join(dir, 'repo.git'), { recursive: true });
  github = createGitHubFake({ dir: join(dir, 'repo.git'), login: 'vesper[bot]' });
  cloud = createCloudFake({
    github,
    manifest: playgroundManifest,
    site: { id: 'site_playground', name: 'Playground', origins: [ORIGIN] },
    people: [
      { id: 'u_admin', name: 'Ada Admin', email: 'ada@example.edu', role: 'admin' },
      {
        id: 'u_editor',
        name: 'Eve Editor',
        email: 'eve@example.edu',
        role: 'editor',
        grants: [{ collection: 'blog' }],
      },
      {
        id: 'u_contributor',
        name: 'Cal Contributor',
        email: 'cal@example.edu',
        role: 'contributor',
      },
      {
        id: 'u_nurse',
        name: 'Nia Nursing',
        email: 'nia@example.edu',
        role: 'editor',
        grants: [{ collection: 'pages', match: 'academics/nursing/**' }],
      },
      { id: 'u_viewer', name: 'Vi Viewer', email: 'vi@example.edu', role: 'viewer' },
    ],
  });
  settings = { ...cloud.settings, schemas: '/_vesper/schemas.js' };
  // A store of its own per test: without IndexedDB in jsdom it keeps sessions in memory.
  store = keyValueStore<StoredSession>(`vesper-cloud-test-${String(++storeCount)}`, 'sessions');
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/admin/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

/**
 * Comes back from the app's sign-in as `person`, as the browser would after
 * the redirect. `started` is when the studio sent the browser away.
 */
async function returnFromSignIn(person: string, route = '#/', started = Date.now()): Promise<void> {
  cloud.state.signedIn = person;
  const { verifier, challenge } = await createPkce();
  localStorage.setItem(
    'vesper.cloud.pending.st_test',
    JSON.stringify({ state: 'st_test', verifier, route, started }),
  );
  const answer = await cloud.fetch(
    authorizeUrl(settings, { redirectUri: `${ORIGIN}/admin/`, state: 'st_test', challenge }),
  );
  const location = answer.headers.get('location') ?? '';
  window.history.replaceState(null, '', location.slice(location.indexOf('/admin/')));
}

/** A client signed in as `person`, for setting up drafts and reviews outside the studio. */
async function clientAs(person: string): Promise<CloudClient> {
  cloud.state.signedIn = person;
  const { verifier, challenge } = await createPkce();
  const redirectUri = `${ORIGIN}/admin/`;
  const answer = await cloud.fetch(
    authorizeUrl(settings, { redirectUri, state: 'st_api', challenge }),
  );
  const location = answer.headers.get('location') ?? '';
  const code = new URLSearchParams(location.slice(location.indexOf('?') + 1)).get('code') ?? '';
  const client = new CloudClient({ settings, key: await createDpopKey(), fetch: cloud.fetch });
  await client.exchangeCode({ code, verifier, redirectUri });
  return client;
}

/** A draft of a file, its text changed by `edit`. */
async function draftOf(
  client: CloudClient,
  path: string,
  edit: (text: string) => string,
  summary: string,
): Promise<void> {
  const text = new TextDecoder().decode(github.files()[path]);
  await client.saveDraft({
    changes: [encodeChange({ op: 'put', path, bytes: new TextEncoder().encode(edit(text)) })],
    message: { summary },
  });
}

const gate = () => (
  <CloudGate settings={settings} options={options} fetcher={cloud.fetch} store={store} />
);

describe('the studio and the cloud', () => {
  it('asks to sign in with Vesper, offering GitHub too where the site has it, and passes axe', async () => {
    render(
      <CloudGate
        settings={settings}
        github={{
          owner: 'vesper',
          repo: 'site',
          branch: 'main',
          root: '',
          relay: 'https://relay.example.test',
          schemas: '/_vesper/schemas.js',
        }}
        options={options}
        fetcher={cloud.fetch}
        store={store}
      />,
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to edit this site' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in with Vesper' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in with GitHub' })).toBeInTheDocument();
    await expectNoViolations();
  });

  it('finishes a sign-in, returns to the screen it began on, and takes the code out of the address', async () => {
    await returnFromSignIn('u_admin', '#/c/blog');
    render(gate());
    expect(
      await screen.findByRole('button', { name: 'Ada Admin' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('#/c/blog');
    expect(window.location.href).not.toContain('code=');
    expect((await store.get('site_playground'))?.tokens).toMatchObject({
      access: expect.any(String) as unknown,
    });
  });

  it('finishes a sign-in in another tab, as an email link opens one', async () => {
    await returnFromSignIn('u_admin', '#/c/blog');
    // A new tab has a sessionStorage of its own, and the site's localStorage.
    sessionStorage.clear();
    render(gate());
    expect(
      await screen.findByRole('button', { name: 'Ada Admin' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('#/c/blog');
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it('refuses a sign-in this browser didn’t start', async () => {
    await returnFromSignIn('u_admin');
    localStorage.clear();
    render(gate());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That sign-in didn’t start here. Try again.',
    );
  });

  it('refuses a sign-in that took over half an hour, and forgets old ones', async () => {
    const started = Date.now() - 31 * 60 * 1000;
    localStorage.setItem(
      'vesper.cloud.pending.st_old',
      JSON.stringify({ state: 'st_old', verifier: 'v', route: '#/', started }),
    );
    await returnFromSignIn('u_admin', '#/', started);
    render(gate());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That sign-in didn’t start here. Try again.',
    );
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it('stays signed in across a reload, with the member’s current role', async () => {
    await returnFromSignIn('u_editor');
    const first = render(gate());
    await screen.findByRole('button', { name: 'Eve Editor' }, { timeout: 10_000 });
    first.unmount();
    // In the dashboard meanwhile, Eve became a viewer.
    cloud.setMember('u_editor', { role: 'viewer' });
    window.history.replaceState(null, '', '/admin/');
    render(gate());
    await screen.findByRole('button', { name: 'Eve Editor' }, { timeout: 10_000 });
    expect((await store.get('site_playground'))?.member).toMatchObject({ role: 'viewer' });
  });

  it('says plainly when the cloud can’t be reached, and tries again', async () => {
    await returnFromSignIn('u_admin');
    const first = render(gate());
    await screen.findByRole('button', { name: 'Ada Admin' }, { timeout: 10_000 });
    first.unmount();
    window.history.replaceState(null, '', '/admin/');
    let down = true;
    const fetcher: typeof fetch = (input, init) =>
      down ? Promise.reject(new TypeError('Failed to fetch')) : cloud.fetch(input, init);
    render(<CloudGate settings={settings} options={options} fetcher={fetcher} store={store} />);
    expect(
      await screen.findByRole('heading', { name: 'Vesper couldn’t be reached' }),
    ).toBeInTheDocument();
    await expectNoViolations();
    down = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('button', { name: 'Ada Admin' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
  });

  it('signs out here and in the cloud', async () => {
    await returnFromSignIn('u_admin');
    render(gate());
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ada Admin' }, { timeout: 10_000 }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out of Vesper' }));
    expect(await screen.findByRole('button', { name: 'Sign in with Vesper' })).toBeInTheDocument();
    expect(await store.get('site_playground')).toBeUndefined();
    await waitFor(() => {
      expect(cloud.state.log.some((line) => line.startsWith('POST /api/sign-out'))).toBe(true);
    });
  });

  it('saves a draft a moment after typing stops, and publishes it as one commit by the app', async () => {
    await returnFromSignIn('u_admin', '#/c/blog/e/harbor-at-dawn');
    render(gate());
    const user = userEvent.setup();
    const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
    await user.type(title, ', drafted');
    expect(await screen.findByText(/^Saved/, undefined, { timeout: 10_000 })).toBeInTheDocument();
    const before = new TextDecoder().decode(github.files()['src/content/blog/harbor-at-dawn.md']);
    expect(before).toContain('title: Harbor at dawn\n');
    expect(cloud.state.drafts.drafts).toHaveLength(1);

    const commits = github.log().length;
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    expect(
      await screen.findByText(
        'Published. It will be live after the site is next built.',
        undefined,
        {
          timeout: 10_000,
        },
      ),
    ).toBeInTheDocument();
    expect(github.log()).toHaveLength(commits + 1);
    const [latest] = github.log();
    expect(latest?.author).toBe('vesper[bot]');
    expect(latest?.message).toBe(
      'Update "Harbor at dawn, drafted" in Blog posts\n\nVesper-Collection: blog\nVesper-Editor: u_admin\nCo-authored-by: Ada Admin <u_admin@users.noreply.vesper.test>',
    );
    expect(latest?.changed).toEqual(['M\tsrc/content/blog/harbor-at-dawn.md']);
    expect(cloud.state.drafts.drafts).toEqual([]);
  });

  describe('while a draft is still saving', () => {
    const titled = (path = 'src/content/blog/harbor-at-dawn.md') =>
      /^title: (.*)$/m.exec(new TextDecoder().decode(github.files()[path]))?.[1];

    /** The studio, with the next draft save held on its way to the cloud until it's let go. */
    async function slowly(person: string, route: string) {
      let arrived = () => {};
      let letGo = () => {};
      const sent = new Promise<void>((resolve) => (arrived = resolve));
      const free = new Promise<void>((resolve) => (letGo = resolve));
      const fetcher: typeof fetch = async (input, init) => {
        if (init?.method === 'PUT' && new Request(input).url.endsWith('/drafts')) {
          arrived();
          await free;
        }
        return cloud.fetch(input, init);
      };
      await returnFromSignIn(person, route);
      render(<CloudGate settings={settings} options={options} fetcher={fetcher} store={store} />);
      const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
      return { user: userEvent.setup({ delay: null }), title, sent, letGo };
    }
    const published = () =>
      screen.findByText('Published. It will be live after the site is next built.', undefined, {
        timeout: 10_000,
      });

    it('publishes once it has saved, with what was typed meanwhile', async () => {
      const { user, title, sent, letGo } = await slowly('u_admin', '#/c/blog/e/harbor-at-dawn');
      await user.type(title, ', one');
      await sent;
      await user.type(title, ', two');
      await user.click(screen.getByRole('button', { name: 'Publish' }));
      letGo();
      await published();
      expect(titled()).toBe('Harbor at dawn, one, two');
    });

    it('still counts what was typed meanwhile as unsaved', async () => {
      const { user, title, sent, letGo } = await slowly('u_admin', '#/c/blog/e/harbor-at-dawn');
      await user.type(title, ', one');
      await sent;
      await user.type(title, ', two');
      letGo();
      await waitFor(() => {
        expect(cloud.state.drafts.drafts).toHaveLength(1);
      });
      await waitFor(() => {
        expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
      });
      act(() => {
        window.location.hash = '#/c/pages';
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      });
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Keep editing' }));
      // Until it's saved it's kept on this device, where the next test would find it.
      await screen.findByText(/^Saved/, undefined, { timeout: 10_000 });
    });

    it('keeps what was typed while a new entry was first saved', async () => {
      const { user, title, sent, letGo } = await slowly('u_admin', '#/c/pages/new');
      await user.type(title, 'Open day');
      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      await sent;
      await user.type(title, ' in May');
      letGo();
      await waitFor(
        () => {
          expect(window.location.hash).toBe('#/c/pages/e/open-day');
        },
        { timeout: 10_000 },
      );
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await waitFor(
        () => {
          expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Open day in May');
        },
        { timeout: 10_000 },
      );
      // It saves itself like any other, and says so.
      expect(await screen.findByText(/^Draft saved/, undefined, { timeout: 10_000 })).toBeVisible();
    });
  });

  it('says a new entry was published, once it’s at its own address', async () => {
    await returnFromSignIn('u_admin', '#/c/pages/new');
    render(gate());
    const user = userEvent.setup({ delay: null });
    await user.type(
      await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 }),
      'Open day',
    );
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(
      () => {
        expect(window.location.hash).toBe('#/c/pages/e/open-day');
      },
      { timeout: 10_000 },
    );
    expect(
      await screen.findByText(
        'Published. It will be live after the site is next built.',
        undefined,
        {
          timeout: 10_000,
        },
      ),
    ).toBeInTheDocument();
    expect(github.files()['src/content/pages/open-day.md']).toBeDefined();
  });

  it('asks a contributor for the note once a new entry is saved, and goes to it after', async () => {
    await returnFromSignIn('u_contributor', '#/c/pages/new');
    render(gate());
    const user = userEvent.setup({ delay: null });
    await user.type(
      await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 }),
      'Open day',
    );
    await user.click(screen.getByRole('button', { name: 'Request review' }));
    await screen.findByRole('dialog', { name: 'Request review' }, { timeout: 10_000 });
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    await waitFor(
      () => {
        expect(window.location.hash).toBe('#/c/pages/e/open-day');
      },
      { timeout: 10_000 },
    );
    expect(
      await screen.findByText(
        'Sent for review. An approver will publish it or ask for changes.',
        undefined,
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    expect(cloud.state.reviews).toHaveLength(1);
  });

  describe('discarding a draft', () => {
    const discard = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
      await user.click(
        await screen.findByRole(
          'button',
          { name: `More actions for ${title}` },
          { timeout: 10_000 },
        ),
      );
      await user.click(await screen.findByRole('menuitem', { name: 'Discard draft…' }));
      await user.click(await screen.findByRole('button', { name: 'Discard draft' }));
    };

    it('puts the published version back, with what was typed since gone, and says nothing of anyone else', async () => {
      await returnFromSignIn('u_admin', '#/c/blog/e/harbor-at-dawn');
      render(gate());
      const user = userEvent.setup({ delay: null });
      const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
      await user.type(title, ', drafted');
      await screen.findByText(/^Saved/, undefined, { timeout: 10_000 });
      await user.type(title, ' again');
      await discard(user, 'Harbor at dawn, drafted again');
      await waitFor(
        () => {
          expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Harbor at dawn');
        },
        { timeout: 10_000 },
      );
      expect(await screen.findByText('No changes')).toBeInTheDocument();
      expect(screen.queryByText(/changed Title/)).not.toBeInTheDocument();
      expect(cloud.state.drafts.drafts).toEqual([]);
    });

    it('goes back to the list when the entry was never published', async () => {
      await returnFromSignIn('u_admin', '#/c/pages/new');
      render(gate());
      const user = userEvent.setup({ delay: null });
      await user.type(
        await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 }),
        'Open day',
      );
      await user.click(screen.getByRole('button', { name: 'Save draft' }));
      await screen.findByText(/^Draft saved/, undefined, { timeout: 10_000 });
      await discard(user, 'Open day');
      await waitFor(
        () => {
          expect(window.location.hash).toBe('#/c/pages');
        },
        { timeout: 10_000 },
      );
      expect(screen.queryByText('Couldn’t open this entry')).not.toBeInTheDocument();
    });
  });

  it('lets a contributor request review instead of publishing', async () => {
    await returnFromSignIn('u_contributor', '#/c/blog/e/harbor-at-dawn');
    render(gate());
    const user = userEvent.setup();
    const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
    await user.type(title, ', please');
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Request review' }));
    const dialog = await screen.findByRole('dialog', { name: 'Request review' });
    await expectNoViolations(dialog);
    await user.type(
      screen.getByRole('textbox', { name: 'Note for the approver (optional)' }),
      'New photo next week',
    );
    await user.click(screen.getByRole('button', { name: 'Send for review' }));
    expect(
      await screen.findByText(
        'Sent for review. An approver will publish it or ask for changes.',
        undefined,
        {
          timeout: 10_000,
        },
      ),
    ).toBeInTheDocument();
    expect(cloud.state.reviews).toHaveLength(1);
    expect(cloud.state.reviews[0]?.comments[0]?.body).toBe('New photo next week');
    expect(cloud.state.emails.map((e) => e.to)).toContain('ada@example.edu');
    expect(await screen.findByText('Waiting for review')).toBeInTheDocument();
  });

  it('shows a viewer the entry, with nothing to change it', async () => {
    await returnFromSignIn('u_viewer', '#/c/blog/e/harbor-at-dawn');
    render(gate());
    expect(
      await screen.findByText('You can view this entry, not change it.', undefined, {
        timeout: 10_000,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request review' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Title' })).toBeDisabled();
  });

  // Two publishes, a conflict and an axe pass over the comparison, all in
  // jsdom: about 4 s on CI's Ubuntu runner, but 15 s and then 23.2 s on its
  // Windows runner for the same code (October 2026), past the suite's 20 s.
  it('compares both versions when someone published since the draft began, and keeps the draft on request', async () => {
    await returnFromSignIn('u_admin', '#/c/blog/e/harbor-at-dawn');
    render(gate());
    const user = userEvent.setup();
    const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
    await user.type(title, ', mine');
    await screen.findByText(/^Saved/, undefined, { timeout: 10_000 });
    const path = 'src/content/blog/harbor-at-dawn.md';
    const current = new TextDecoder().decode(github.files()[path]);
    github.commitFiles(
      { [path]: current.replace('title: Harbor at dawn', 'title: Harbor at dusk') },
      'Elsewhere',
      'someone-else',
    );
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const compare = await screen.findByRole(
      'region',
      { name: 'Someone published this entry since your draft began' },
      { timeout: 10_000 },
    );
    expect(await screen.findByLabelText('Published now')).toHaveTextContent(
      'title: Harbor at dusk',
    );
    expect(screen.getByLabelText('Your draft')).toHaveTextContent('title: Harbor at dawn, mine');
    await expectNoViolations(compare);
    await user.click(screen.getByRole('button', { name: 'Keep my draft' }));
    expect(await screen.findByText(/Your draft is kept/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    expect(
      await screen.findByText(
        'Published. It will be live after the site is next built.',
        undefined,
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    expect(new TextDecoder().decode(github.files()[path])).toContain(
      'title: Harbor at dawn, mine\n',
    );
  }, 60_000);

  it('says so when the two versions can’t be loaded, rather than showing them empty, and tries again', async () => {
    await returnFromSignIn('u_admin', '#/c/blog/e/harbor-at-dawn');
    let down = false;
    const fetcher: typeof fetch = (input, init) =>
      down && new URL(input instanceof Request ? input.url : input).pathname.endsWith('/blobs')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : cloud.fetch(input, init);
    render(<CloudGate settings={settings} options={options} fetcher={fetcher} store={store} />);
    const user = userEvent.setup();
    const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
    await user.type(title, ', mine');
    await screen.findByText(/^Saved/, undefined, { timeout: 10_000 });
    const path = 'src/content/blog/harbor-at-dawn.md';
    const current = new TextDecoder().decode(github.files()[path]);
    github.commitFiles(
      { [path]: current.replace('title: Harbor at dawn', 'title: Harbor at dusk') },
      'Elsewhere',
      'someone-else',
    );
    down = true;
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    expect(
      await screen.findByText(/The two versions couldn’t be loaded/, undefined, {
        timeout: 10_000,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Published now')).toBeNull();
    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByLabelText('Published now', undefined, { timeout: 10_000 }),
    ).toHaveTextContent('title: Harbor at dusk');
  }, 60_000);

  it('keeps changes on this device while the cloud can’t be reached, and saves them when it’s back', async () => {
    // The draft saves a second after typing stops, and tries again 5 s after
    // that fails. The clock jumps ahead instead of the test waiting it out.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const afterTimers = (find: () => HTMLElement) =>
      vi.waitFor(
        () => {
          vi.advanceTimersByTime(500);
          return find();
        },
        { timeout: 10_000, interval: 20 },
      );
    await returnFromSignIn('u_admin', '#/c/blog/e/harbor-at-dawn');
    let down = false;
    const fetcher: typeof fetch = (input, init) =>
      down ? Promise.reject(new TypeError('Failed to fetch')) : cloud.fetch(input, init);
    render(<CloudGate settings={settings} options={options} fetcher={fetcher} store={store} />);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
    down = true;
    await user.type(title, ', offline');
    expect(
      await afterTimers(() => screen.getByText('Can’t reach Vesper. Kept on this device')),
    ).toBeInTheDocument();
    expect(cloud.state.drafts.drafts).toEqual([]);
    down = false;
    expect(await afterTimers(() => screen.getByText(/^Saved/))).toBeInTheDocument();
    expect(cloud.state.drafts.drafts).toHaveLength(1);
  });
  it('shows an editor only the collections they edit, and no redirects', async () => {
    await returnFromSignIn('u_editor');
    render(gate());
    const user = userEvent.setup();
    expect(
      await screen.findByRole('link', { name: 'Blog posts' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pages' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Site' }));
    expect(await screen.findByRole('menuitem', { name: 'Media' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Redirects' })).not.toBeInTheDocument();
  });

  it('shows a folder grant its branch, with the pages above it to open but not change', async () => {
    await returnFromSignIn('u_nurse', '#/c/pages');
    render(gate());
    const user = userEvent.setup();
    const tree = await screen.findByRole('treegrid', undefined, { timeout: 10_000 });
    // The tree is drawn empty for a moment before its rows arrive, slower on a loaded runner.
    expect(
      await within(tree).findByRole('row', { name: 'Academics' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(within(tree).queryByRole('row', { name: 'About the college' })).not.toBeInTheDocument();
    expect(within(tree).queryByRole('row', { name: 'How to apply' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New page' })).not.toBeInTheDocument();
    await user.click(within(tree).getByRole('button', { name: 'More actions for Academics' }));
    expect(await screen.findByRole('menuitem', { name: 'Open' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Add child page' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(within(tree).getByRole('button', { name: 'Expand Academics' }));
    await user.click(await within(tree).findByRole('button', { name: 'More actions for Nursing' }));
    expect(await screen.findByRole('menuitem', { name: 'Add child page' })).toBeInTheDocument();
    // Nursing's place among Academics' pages lives in Academics' folder, outside the grant.
    expect(screen.queryByRole('menuitem', { name: 'Move up' })).not.toBeInTheDocument();
  });

  it('publishes chosen drafts from Changes as one commit', async () => {
    const admin = await clientAs('u_admin');
    await draftOf(
      admin,
      'src/content/blog/harbor-at-dawn.md',
      (t) => t.replace('title: Harbor at dawn', 'title: Harbor at noon'),
      'Update “Harbor at noon” in Blog posts',
    );
    await draftOf(
      admin,
      'src/content/pages/about.md',
      (t) => `${t}\nOne more line.\n`,
      'Update “About the college” in Pages',
    );
    await returnFromSignIn('u_admin');
    render(gate());
    const user = userEvent.setup();
    expect(
      await screen.findByText('2 drafts are waiting to be published.', undefined, {
        timeout: 10_000,
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '2 changes' }));
    const drawer = await screen.findByRole('dialog', { name: 'Changes' });
    await expectNoViolations(drawer);
    expect(within(drawer).getByRole('checkbox', { name: 'Harbor at noon' })).toBeChecked();
    const commits = github.log().length;
    await user.click(within(drawer).getByRole('button', { name: 'Publish 2 changes' }));
    expect(
      await within(drawer).findByText('Published 2 changes.', undefined, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(github.log()).toHaveLength(commits + 1);
    expect(github.log()[0]?.changed.sort()).toEqual([
      'M\tsrc/content/blog/harbor-at-dawn.md',
      'M\tsrc/content/pages/about.md',
    ]);
    expect(within(drawer).getByText('Nothing is waiting to be published.')).toBeInTheDocument();
  });

  it('starts on what’s waiting and what was published last, on a wide screen', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === PANES,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }));
    const admin = await clientAs('u_admin');
    await draftOf(
      admin,
      'src/content/blog/harbor-at-dawn.md',
      (t) => t.replace('title: Harbor at dawn', 'title: Harbor at noon'),
      'Update “Harbor at noon” in Blog posts',
    );
    await returnFromSignIn('u_admin');
    render(gate());
    const start = await screen.findByRole(
      'main',
      { name: 'Welcome back, Ada' },
      { timeout: 10_000 },
    );
    const waiting = await within(start).findByRole('region', { name: 'Waiting to be published' });
    expect(await within(waiting).findByRole('link', { name: 'Harbor at noon' })).toHaveAttribute(
      'href',
      '#/c/blog/e/harbor-at-dawn',
    );
    expect(within(waiting).getByText(/^Blog post · Ada Admin, /)).toBeInTheDocument();
    // Nothing went out through Vesper yet, so that part isn't there (spec §6.9).
    expect(within(start).queryByRole('region', { name: 'Recently published' })).toBeNull();
    expect(within(start).getByRole('link', { name: 'New blog post' })).toHaveAttribute(
      'href',
      '#/c/blog/new',
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expectNoViolations();

    const user = userEvent.setup();
    await user.click(within(waiting).getByRole('button', { name: 'Review and publish…' }));
    const drawer = await screen.findByRole('dialog', { name: 'Changes' });
    await user.click(within(drawer).getByRole('button', { name: 'Publish 1 change' }));
    expect(
      await within(drawer).findByText('Published 1 change.', undefined, { timeout: 10_000 }),
    ).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Changes' })).not.toBeInTheDocument();
    });
    const recent = await screen.findByRole('region', { name: 'Recently published' });
    expect(within(recent).getByRole('link', { name: 'Harbor at noon' })).toBeInTheDocument();
    expect(within(recent).getByText(/^Blog post · Ada Admin, /)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Waiting to be published' })).toBeNull();
  });

  it('keeps an unfinished entry as a draft, and says what’s missing once it’s to be published', async () => {
    await returnFromSignIn('u_admin', '#/c/events/new');
    render(gate());
    const user = userEvent.setup({ delay: null });
    await user.type(
      await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 }),
      'Open day',
    );
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    // Its editor is drawn anew once it has an address.
    await waitFor(
      () => {
        expect(window.location.hash).toBe('#/c/events/e/open-day');
      },
      { timeout: 10_000 },
    );
    expect(
      await screen.findByText(/^Draft saved .*, not finished$/, undefined, { timeout: 10_000 }),
    ).toBeInTheDocument();
    const [draft] = cloud.state.drafts.drafts;
    expect(draft?.unfinished).toEqual([draft?.files[0]?.path]);
    // Saving isn't a complaint.
    expect(screen.queryByRole('heading', { name: 'The entry isn’t finished' })).toBeNull();

    // Nothing has changed since, and it still can't go.
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const summary = await screen.findByRole('heading', { name: 'The entry isn’t finished' });
    expect(summary).toBeInTheDocument();
    expect(cloud.state.drafts.drafts).toHaveLength(1);
    expect(github.log()[0]?.message).not.toContain('Open day');
  });

  it('saves the rest of the entry once text that can’t be read is let go', async () => {
    await returnFromSignIn('u_admin', '#/c/docs/e/getting-started');
    render(gate());
    const user = userEvent.setup({ delay: null });
    const wait = { timeout: 10_000 };
    const title = await screen.findByRole('textbox', { name: 'Title' }, wait);
    await user.click(await screen.findByRole('button', { name: /^Settings.*condition/i }, wait));
    const dialog = await screen.findByRole('dialog', { name: 'Conditional content' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Shown when' }));
    // A change of the entry's own, which waits with it.
    fireEvent.change(title, { target: { value: 'Starting out' } });
    await screen.findByText('Not saved yet: some fields need attention', undefined, wait);
    expect(cloud.state.drafts.drafts).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(within(dialog).getByRole('button', { name: 'Close without it' }));
    await waitFor(() => {
      expect(cloud.state.drafts.drafts).toHaveLength(1);
    }, wait);
  });

  it('leaves an unfinished draft out of what Changes publishes', async () => {
    const admin = await clientAs('u_admin');
    const path = 'src/content/blog/harbor-at-dawn.md';
    const text = new TextDecoder().decode(github.files()[path]);
    await admin.saveDraft({
      changes: [
        encodeChange({
          op: 'put',
          path,
          bytes: new TextEncoder().encode(text.replace('title: Harbor at dawn', "title: ''")),
        }),
      ],
      message: { summary: 'Update an untitled post' },
      unfinished: { [path]: true },
    });
    await returnFromSignIn('u_admin', '#/changes');
    render(gate());
    const drawer = await screen.findByRole('dialog', { name: 'Changes' }, { timeout: 10_000 });
    expect(await within(drawer).findByText(/· Not finished$/)).toBeInTheDocument();
    expect(within(drawer).queryByRole('checkbox')).toBeNull();
    expect(within(drawer).queryByRole('button', { name: /^Publish/ })).toBeNull();
  });

  it('links to the page once what was published is live', async () => {
    await returnFromSignIn('u_admin', '#/c/blog/e/harbor-at-dawn');
    render(gate());
    const user = userEvent.setup();
    await user.type(
      await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 }),
      ', drafted',
    );
    // The host answers before the studio first asks.
    const set = cloud.state.deploys.set.bind(cloud.state.deploys);
    cloud.state.deploys.set = (commit, status) => set(commit, { ...status, state: 'live' });
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const link = await screen.findByRole('link', { name: 'View it' }, { timeout: 10_000 });
    expect(link.getAttribute('href')).toContain('harbor-at-dawn');
  });

  it('lets an approver ask for changes on a review from Changes', async () => {
    const contributor = await clientAs('u_contributor');
    await draftOf(
      contributor,
      'src/content/blog/harbor-at-dawn.md',
      (t) => t.replace('title: Harbor at dawn', 'title: Harbor, please'),
      'Update “Harbor, please” in Blog posts',
    );
    const id = (await contributor.drafts()).drafts[0]?.id ?? '';
    await contributor.requestReview({ drafts: [id], note: 'Ready when you are' });
    await returnFromSignIn('u_admin');
    render(gate());
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: '1 change, 1 to review' }, { timeout: 10_000 }),
    );
    const drawer = await screen.findByRole('dialog', { name: 'Changes' });
    const review = within(drawer).getByRole('article', { name: /^Cal Contributor asked/ });
    expect(within(review).getByText('Ready when you are')).toBeInTheDocument();
    expect(await within(review).findByText('Blog post · Title changed')).toBeInTheDocument();
    // It's answered where it's read, never from here.
    expect(within(review).queryByRole('button')).toBeNull();
    await expectNoViolations(drawer);
    await user.click(
      within(review).getByRole('link', { name: 'Review the change from Cal Contributor' }),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cal Contributor asked for a review' }),
    ).toHaveFocus();
    expect(window.location.hash).toBe(`#/changes/r/${cloud.state.reviews[0]?.id ?? ''}`);
    const title = await screen.findByRole('region', { name: 'Title' });
    expect(within(title).getByText('at dawn').tagName).toBe('DEL');
    expect(within(title).getByText(', please').tagName).toBe('INS');
    expect(screen.getByText('Everything else is the same.')).toBeInTheDocument();
    await expectNoViolations();

    await user.click(screen.getByRole('button', { name: 'Ask for changes' }));
    const box = screen.getByRole('textbox', { name: 'What should change?' });
    expect(box).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Send to Cal' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Ask for changes' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Ask for changes' }));
    await user.type(
      screen.getByRole('textbox', { name: 'What should change?' }),
      'Keep the original title.',
    );
    await user.click(screen.getByRole('button', { name: 'Send to Cal' }));
    const again = await screen.findByRole('dialog', { name: 'Changes' });
    expect(within(again).getByText('Sent to Cal Contributor.')).toBeInTheDocument();
    // It waits for Cal now, not for this approver.
    expect(within(again).queryByText('Waiting for your review')).toBeNull();
    expect(
      await within(again).findByText(
        'Blog post · Waiting for Cal Contributor. You said: “Keep the original title.”',
      ),
    ).toBeInTheDocument();
    expect(cloud.state.reviews[0]?.state).toBe('changes-requested');
    expect(cloud.state.emails.map((e) => e.to)).toContain('cal@example.edu');
    await expectNoViolations(again);
  });

  it('publishes a review as it was read, and not what was saved since', async () => {
    await reviewFromCal();
    const id = cloud.state.reviews[0]?.id ?? '';
    await returnFromSignIn('u_admin', `#/changes/r/${id}`);
    render(gate());
    const user = userEvent.setup();
    const wait = { timeout: 10_000 };
    const title = await screen.findByRole('region', { name: 'Title' }, wait);
    expect(within(title).getByText(', reviewed')).toBeInTheDocument();
    // Cal goes on writing. This studio hasn't heard of it yet.
    await draftOf(
      await clientAs('u_contributor'),
      'src/content/blog/harbor-at-dawn.md',
      (t) => t.replace('title: Harbor at dawn', 'title: Harbor, unread'),
      'Update “Harbor, unread” in Blog posts',
    );
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was published.');
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Show the latest' }));
    expect(await screen.findByText(', unread')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const drawer = await screen.findByRole('dialog', { name: 'Changes' }, wait);
    expect(within(drawer).getByText('Published 1 change.')).toBeInTheDocument();
    expect(
      new TextDecoder().decode(github.files()['src/content/blog/harbor-at-dawn.md']),
    ).toContain('title: Harbor, unread');
  });

  it('says so when a review in an old link is over', async () => {
    await returnFromSignIn('u_admin', '#/changes/r/r_gone');
    render(gate());
    expect(
      await screen.findByText('This was already published, sent back or discarded.', undefined, {
        timeout: 10_000,
      }),
    ).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Back to Changes' }));
    expect(await screen.findByRole('dialog', { name: 'Changes' })).toBeInTheDocument();
  });

  it('tells whoever asked what to change, and takes it again once it’s changed', async () => {
    await reviewFromCal();
    const id = cloud.state.reviews[0]?.id ?? '';
    await (
      await clientAs('u_admin')
    ).answerReview(id, { action: 'request-changes', body: 'Keep the original title.' });
    await returnFromSignIn('u_contributor', '#/changes');
    render(gate());
    const user = userEvent.setup({ delay: null });
    const wait = { timeout: 10_000 };
    const drawer = await screen.findByRole('dialog', { name: 'Changes' }, wait);
    const card = await within(drawer).findByRole(
      'article',
      { name: 'Ada Admin asked for changes' },
      wait,
    );
    expect(within(card).getByText('Keep the original title.')).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: /^Request review/ })).toBeNull();
    await expectNoViolations(drawer);
    await user.click(await within(card).findByRole('link', { name: 'Open Harbor, reviewed' }));
    const title = await screen.findByRole('textbox', { name: 'Title' }, wait);
    expect(screen.getByRole('button', { name: 'Request review' })).toBeInTheDocument();
    await user.clear(title);
    await user.type(title, 'Harbor at dawn, again');
    await waitFor(() => {
      expect(cloud.state.drafts.drafts[0]?.summary).toContain('Harbor at dawn, again');
    }, wait);
    await user.click(await screen.findByRole('button', { name: '1 change' }, wait));
    const again = await screen.findByRole('dialog', { name: 'Changes' });
    expect(
      await within(again).findByRole('checkbox', { name: 'Harbor at dawn, again' }),
    ).toBeChecked();
    await user.click(within(again).getByRole('button', { name: 'Request review for 1 change' }));
    expect(await within(again).findByText('Sent for review.', undefined, wait)).toBeInTheDocument();
    expect(within(again).getByRole('region', { name: 'Waiting for review' })).toBeInTheDocument();
  });

  it('says an answer to a review wasn’t sent, and keeps its words', async () => {
    await reviewFromCal();
    await returnFromSignIn('u_admin', `#/changes/r/${cloud.state.reviews[0]?.id ?? ''}`);
    const fetcher: typeof fetch = (input, init) =>
      /\/reviews\/r_/.test(input instanceof Request ? input.url : String(input))
        ? Promise.reject(new TypeError('Failed to fetch'))
        : cloud.fetch(input, init);
    render(<CloudGate settings={settings} options={options} fetcher={fetcher} store={store} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Ask for changes' }, { timeout: 10_000 }),
    );
    const box = screen.getByRole('textbox', { name: 'What should change?' });
    await user.type(box, 'Shorter');
    await user.click(screen.getByRole('button', { name: 'Send to Cal' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your answer wasn’t sent.');
    expect(box).toHaveValue('Shorter');
  });

  it('says a publish went out even when the drafts can’t be read again after it', async () => {
    await draftOf(
      await clientAs('u_admin'),
      'src/content/blog/harbor-at-dawn.md',
      (t) => t.replace('title: Harbor at dawn', 'title: Harbor at noon'),
      'Update “Harbor at noon” in Blog posts',
    );
    await returnFromSignIn('u_admin', '#/changes');
    let published = false;
    const fetcher: typeof fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (published && /\/drafts$/.test(url)) throw new TypeError('Failed to fetch');
      const answer = await cloud.fetch(input, init);
      if (/\/publish$/.test(url)) published = true;
      return answer;
    };
    render(<CloudGate settings={settings} options={options} fetcher={fetcher} store={store} />);
    const drawer = await screen.findByRole('dialog', { name: 'Changes' }, { timeout: 10_000 });
    await userEvent
      .setup()
      .click(await within(drawer).findByRole('button', { name: 'Publish 1 change' }));
    expect(await within(drawer).findByText('Published 1 change.')).toBeInTheDocument();
    expect(published).toBe(true);
  });

  it('opens a draft from Changes where a page was moved, and where an entry has its own slug', async () => {
    const admin = await clientAs('u_admin');
    const about = 'src/content/pages/about.md';
    const { entries } = await admin.tree();
    const version = entries.find((e) => e.path === about)?.version ?? '';
    const text = fromBase64((await admin.blobs([version])).blobs[version] ?? '');
    await admin.saveDraft({
      changes: [
        encodeChange({ op: 'delete', path: about, expectedVersion: version }),
        encodeChange({
          op: 'put',
          path: 'src/content/pages/our-college.md',
          bytes: text,
          expectedVersion: null,
        }),
      ],
      message: { summary: 'Move “About the college”' },
    });
    await draftOf(
      admin,
      'src/content/blog/harbor-at-dawn.md',
      (t) => t.replace('title: Harbor at dawn', 'title: Harbor at dawn\nslug: sunrise'),
      'Update “Harbor at dawn” in Blog posts',
    );
    await returnFromSignIn('u_admin', '#/changes');
    render(gate());
    const drawer = await screen.findByRole('dialog', { name: 'Changes' }, { timeout: 10_000 });
    const user = userEvent.setup();
    await user.click(await within(drawer).findByRole('link', { name: 'About the college' }));
    const address = await screen.findByRole('region', { name: 'Address' }, { timeout: 10_000 });
    expect(within(address).getByText('/about/')).toBeInTheDocument();
    expect(within(address).getByText('/our-college/')).toBeInTheDocument();
    expect(screen.getByText('Everything else is the same.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open About the college to edit it' })).toHaveAttribute(
      'href',
      '#/c/pages/e/our-college',
    );
    await user.click(screen.getByRole('button', { name: 'Changes' }));
    const again = await screen.findByRole('dialog', { name: 'Changes' });
    await user.click(
      await within(again).findByRole('button', { name: 'Actions for Harbor at dawn' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Open' }));
    expect(await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 })).toHaveValue(
      'Harbor at dawn',
    );
    await waitFor(() => {
      expect(window.location.hash).toBe('#/c/blog/e/sunrise');
    });
  });

  /** Cal's draft of Harbor at dawn, sent for review. */
  async function reviewFromCal(): Promise<void> {
    const contributor = await clientAs('u_contributor');
    await draftOf(
      contributor,
      'src/content/blog/harbor-at-dawn.md',
      (t) => t.replace('title: Harbor at dawn', 'title: Harbor, reviewed'),
      'Update “Harbor, reviewed” in Blog posts',
    );
    const id = (await contributor.drafts()).drafts[0]?.id ?? '';
    await contributor.requestReview({ drafts: [id] });
  }

  it('opens Changes at #/changes, through sign-in, and closes back to Home', async () => {
    await reviewFromCal();
    // The review email's link, followed by someone who has to sign in first.
    await returnFromSignIn('u_admin', '#/changes');
    render(gate());
    const drawer = await screen.findByRole('dialog', { name: 'Changes' }, { timeout: 10_000 });
    // Open at once, filled in as the drafts and reviews arrive.
    expect(
      await within(drawer).findByRole(
        'article',
        { name: /^Cal Contributor asked/ },
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Changes' })).not.toBeInTheDocument();
    });
    expect(window.location.hash).toBe('#/');
    expect(screen.getByRole('heading', { level: 1, name: 'Content' })).toBeInTheDocument();
  });

  it('shows a review requested elsewhere when the tab comes back into view', async () => {
    await returnFromSignIn('u_admin');
    render(gate());
    await screen.findByRole('button', { name: 'Ada Admin' }, { timeout: 10_000 });
    expect(screen.queryByRole('button', { name: /to review$/ })).not.toBeInTheDocument();
    // Meanwhile, in Cal's studio.
    await reviewFromCal();
    expect(document.visibilityState).toBe('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(
      await screen.findByRole('button', { name: '1 change, 1 to review' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
  });
});

// Scheduled publishing in the cloud (spec §6.17): held drafts, each change's
// state, and cancelling a publish. Times are from now, whole minutes, as the
// Schedule dialog keeps them, so the playground's own dated events don't matter.
describe('scheduling in the cloud', () => {
  const DAY = 24 * 3600 * 1000;
  const minute = (ms: number) => new Date(Math.ceil(ms / 60_000) * 60_000);
  const eventPath = (id: string) => `src/content/events/${id}.md`;
  const eventText = (title: string, at: Date) =>
    `---\ntitle: ${title}\nsummary: ${title}.\nstartsAt: 2027-05-15T10:00:00-04:00\nlocation: main-campus\npublishAt: ${at.toISOString()}\n---\n\n${title}.\n`;
  const draftEvent = (client: CloudClient, id: string, title: string, at: Date) =>
    client.saveDraft({
      changes: [
        encodeChange({
          op: 'put',
          path: eventPath(id),
          bytes: new TextEncoder().encode(eventText(title, at)),
        }),
      ],
      message: { summary: `Add “${title}” in Events`, trailers: { 'Vesper-Collection': 'events' } },
    });

  it('holds a scheduled draft in Vesper where the site holds, and lets it stop waiting', async () => {
    cloud.setSchedule({ trigger: 'dispatch', holdScheduledDrafts: true, publicRepository: true });
    const at = minute(Date.now() + 2 * DAY);
    await draftEvent(await clientAs('u_admin'), 'book-sale', 'Book sale', at);
    await returnFromSignIn('u_admin', '#/c/events/e/book-sale');
    render(gate());
    const user = userEvent.setup();
    await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });

    await user.click(screen.getByRole('button', { name: 'More ways to publish' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Schedule…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Schedule' });
    expect(within(dialog).getByText(/^Goes live at \w{3}, \w{3} \d+, /)).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Vesper keeps it as a draft until then, and publishes it at that time.',
      ),
    ).toBeInTheDocument();
    await expectNoViolations(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    expect(
      await screen.findByText(
        /^Scheduled\. Vesper keeps it as a draft until .+, then publishes it\.$/,
        undefined,
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
    expect(cloud.state.schedule.holds).toMatchObject([
      { state: 'held', path: eventPath('book-sale'), at: at.toISOString() },
    ]);
    expect(github.files()[eventPath('book-sale')]).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'More ways to publish' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel schedule' }));
    expect(
      await screen.findByText('It’s no longer scheduled, and stays a draft.', undefined, {
        timeout: 10_000,
      }),
    ).toBeInTheDocument();
    expect(cloud.state.schedule.holds).toEqual([]);
    expect(cloud.state.drafts.drafts.map((d) => d.files.map((f) => f.path))).toEqual([
      [eventPath('book-sale')],
    ]);
  });

  it('takes a published entry whose time is still to come off the site, back to a draft', async () => {
    const admin = await clientAs('u_admin');
    await draftEvent(admin, 'book-sale', 'Book sale', minute(Date.now() + 2 * DAY));
    await admin.publish((await admin.drafts()).drafts.map((d) => d.id));
    const published = github.files()[eventPath('book-sale')];
    expect(published).toBeDefined();
    await returnFromSignIn('u_admin', '#/c/events/e/book-sale');
    render(gate());
    const user = userEvent.setup();
    await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });

    await user.click(screen.getByRole('button', { name: 'More actions for Book sale' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel schedule' }));
    expect(
      await screen.findByText('It’s off the schedule, and back to a draft.', undefined, {
        timeout: 10_000,
      }),
    ).toBeInTheDocument();
    expect(github.files()[eventPath('book-sale')]).toBeUndefined();
    expect(github.log()[0]?.message).toMatch(/^Take “Book sale” off the schedule in Events\n/);
    const [draft] = cloud.state.drafts.drafts;
    const file = draft?.files[0];
    expect(file).toMatchObject({ op: 'put', path: eventPath('book-sale'), base: null });
    const kept = file?.op === 'put' ? draft?.bytes[file.version] : undefined;
    expect(new TextDecoder().decode(kept)).toBe(new TextDecoder().decode(published));
  });

  it('says where each change stands in the Scheduled view, and which held change failed', async () => {
    cloud.setSchedule({ trigger: 'dispatch', holdScheduledDrafts: true });
    const admin = await clientAs('u_admin');
    await draftEvent(admin, 'book-sale', 'Book sale', minute(Date.now() + 2 * DAY));
    await admin.publish((await admin.drafts()).drafts.map((d) => d.id));
    const galaAt = minute(Date.now() + 3 * DAY);
    await draftEvent(admin, 'gala', 'Gala', galaAt);
    const gala = (await admin.drafts()).drafts[0];
    await admin.hold([gala?.id ?? ''], galaAt.toISOString());
    // Held for ten minutes from now, then published elsewhere first: it fails at its time.
    const commencement = eventPath('spring-commencement');
    await draftOf(
      admin,
      commencement,
      (t) => t.replace('Graduation', 'The graduation'),
      'Update “Spring commencement” in Events',
    );
    const changed = (await admin.drafts()).drafts.find((d) => d.files[0]?.path === commencement);
    await admin.hold([changed?.id ?? ''], minute(Date.now() + 10 * 60_000).toISOString());
    github.commitFiles(
      {
        [commencement]: new TextDecoder().decode(github.files()[commencement]).concat('\nMoved.\n'),
      },
      'Elsewhere',
    );
    await cloud.advance(20 * 60_000);

    await returnFromSignIn('u_admin', '#/scheduled');
    render(gate());
    const user = userEvent.setup();
    const table = await screen.findByRole(
      'grid',
      { name: 'Scheduled changes' },
      { timeout: 10_000 },
    );
    await waitFor(() => {
      expect(within(table).getByRole('columnheader', { name: 'State' })).toBeInTheDocument();
    });
    const row = (name: string) => within(table).getByRole('row', { name: new RegExp(name) });
    expect(row('Book sale').textContent).toMatch(/Goes liveRebuild at \d+:\d\d [AP]M/);
    expect(row('Gala').textContent).toMatch(/Goes liveWaiting in Vesper until \d+:\d\d [AP]M/);
    expect(
      screen.getByText(
        /^“Update “Spring commencement” in Events”, scheduled for .+, wasn’t published\. The page changed on the site after it was scheduled/,
      ),
    ).toBeInTheDocument();
    await expectNoViolations();

    await user.click(screen.getByRole('button', { name: 'Actions for Gala, going live' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel' }));
    expect(
      await screen.findByText('“Gala” is no longer scheduled. It’s a draft.', undefined, {
        timeout: 10_000,
      }),
    ).toBeInTheDocument();
    expect(cloud.state.schedule.holds.filter((h) => h.state === 'held')).toEqual([]);
  });

  it('changes a time from the Scheduled view without publishing a draft that was waiting', async () => {
    const admin = await clientAs('u_admin');
    await draftEvent(admin, 'book-sale', 'Book sale', minute(Date.now() + 2 * DAY));
    await admin.publish((await admin.drafts()).drafts.map((d) => d.id));
    const published = github.files()[eventPath('book-sale')];
    await draftOf(
      admin,
      eventPath('book-sale'),
      (t) => t.replace('Book sale.\n', 'Not finished yet.\n'),
      'Update “Book sale” in Events',
    );
    await returnFromSignIn('u_admin', '#/scheduled');
    render(gate());
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole(
        'button',
        { name: 'Actions for Book sale, going live' },
        { timeout: 10_000 },
      ),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Reschedule…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Schedule' });
    await user.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    expect(
      await screen.findByText(
        /It’s with this entry’s other changes, which aren’t published yet\.$/,
        undefined,
        {
          timeout: 10_000,
        },
      ),
    ).toBeInTheDocument();
    expect(github.files()[eventPath('book-sale')]).toEqual(published);
    expect(cloud.state.drafts.drafts).toHaveLength(1);
  });

  it('leaves a held draft out of Changes’ Publish, and says when it goes out', async () => {
    cloud.setSchedule({ holdScheduledDrafts: true });
    const admin = await clientAs('u_admin');
    await draftEvent(admin, 'gala', 'Gala', minute(Date.now() + 3 * DAY));
    const gala = (await admin.drafts()).drafts[0];
    await admin.hold([gala?.id ?? ''], minute(Date.now() + 3 * DAY).toISOString());
    await draftOf(
      admin,
      'src/content/pages/about.md',
      (t) => `${t}\nOne more line.\n`,
      'Update “About the college” in Pages',
    );
    await returnFromSignIn('u_admin');
    render(gate());
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '2 changes' }, { timeout: 10_000 }));
    const drawer = await screen.findByRole('dialog', { name: 'Changes' });
    expect(within(drawer).queryByRole('checkbox', { name: 'Gala' })).not.toBeInTheDocument();
    expect(within(drawer).getByText(/Scheduled for \w{3}, \w{3} \d+, /)).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: 'Publish 1 change' })).toBeInTheDocument();
    await expectNoViolations(drawer);
  });
});

describe('a draft whose slug changes, with no page of its own', () => {
  // The playground's authors keep their `id` out of the form, so these show it.
  const manifest = {
    ...playgroundManifest,
    collections: playgroundManifest.collections.map((c) =>
      c.name === 'authors'
        ? {
            ...c,
            fields: [
              {
                path: ['id'],
                kind: 'string' as const,
                label: 'Slug',
                required: true,
                widget: 'text',
              },
              ...(c.fields ?? []),
            ],
          }
        : c,
    ),
  };
  const open = async (hash: string) => {
    await returnFromSignIn('u_admin', hash);
    render(
      <CloudGate
        settings={settings}
        options={{ ...options, manifest }}
        fetcher={cloud.fetch}
        store={store}
      />,
    );
    return userEvent.setup({ delay: null });
  };
  const change = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(
      await screen.findByRole('textbox', { name: 'Slug' }, { timeout: 10_000 }),
      '-r',
    );
    await screen.findByText('Not saved yet: its slug changes', undefined, { timeout: 10_000 });
    expect(cloud.state.drafts.drafts).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    return screen.findByRole('alertdialog', { name: 'Change this entry’s slug?' });
  };

  it('asks, then changes the entries that use it in the same draft', async () => {
    const user = await open('#/c/authors/e/ada-moreno');
    const asked = await change(user);
    expect(asked).toHaveTextContent(
      /Its slug changes from “ada-moreno” to “ada-moreno-r”\. \d+ entries that use it will be updated\./,
    );
    await expectNoViolations(asked);
    await user.click(within(asked).getByRole('button', { name: 'Change slug' }));
    await waitFor(
      () => {
        expect(cloud.state.drafts.drafts).toHaveLength(1);
      },
      { timeout: 10_000 },
    );
    const paths = cloud.state.drafts.drafts[0]?.files.map((f) => f.path);
    expect(paths).toContain('src/data/authors.json');
    expect(paths).toContain('src/content/blog/harbor-at-dawn.md');
    expect(paths).not.toContain('vesper.redirects.yaml');
    await waitFor(() => {
      expect(window.location.hash).toBe('#/c/authors/e/ada-moreno-r');
    });
  });

  it('keeps the author chosen in the post it was opened from', async () => {
    const user = await open('#/c/blog/e/harbor-at-dawn');
    const author = await screen.findByRole('combobox', { name: /^Author/ }, { timeout: 10_000 });
    await waitFor(() => {
      expect(author).toHaveValue('Ada Moreno');
    });
    await user.click(screen.getByRole('button', { name: /^Open Ada Moreno/ }));
    const asked = await change(user);
    await user.click(within(asked).getByRole('button', { name: 'Change slug' }));
    await waitFor(
      () => {
        expect(cloud.state.drafts.drafts).toHaveLength(1);
      },
      { timeout: 10_000 },
    );
    // Opened again from the post, it's the same author at the new slug.
    await screen.findByText(/^Draft saved/, undefined, { timeout: 10_000 });
    await user.click(screen.getByRole('button', { name: 'Back to the entry' }));
    expect(author).toHaveValue('Ada Moreno');
    await user.click(await screen.findByRole('button', { name: /^Open Ada Moreno/ }));
    expect(await screen.findByRole('textbox', { name: 'Slug' })).toHaveValue('ada-moreno-r');
    await user.click(screen.getByRole('button', { name: 'Back to the entry' }));
  });
});

describe('a draft whose address changes', () => {
  // The playground's posts take their address from their file, so these take it from the title.
  const manifest = {
    ...playgroundManifest,
    collections: playgroundManifest.collections.map((c) =>
      c.name === 'blog' ? { ...c, presentation: { ...c.presentation, url: '/blog/:title' } } : c,
    ),
  };
  const open = async (person: string) => {
    await returnFromSignIn(person, '#/c/blog/e/harbor-at-dawn');
    render(
      <CloudGate
        settings={settings}
        options={{ ...options, manifest }}
        fetcher={cloud.fetch}
        store={store}
      />,
    );
    const title = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
    return { title, user: userEvent.setup({ delay: null }) };
  };
  const held = () =>
    screen.findByText('Not saved yet: its address changes', undefined, { timeout: 10_000 });

  it('waits for a save by hand, asks, then takes the redirect with it', async () => {
    const { title, user } = await open('u_admin');
    await user.type(title, ' again');
    await held();
    expect(cloud.state.drafts.drafts).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    const asked = await screen.findByRole('alertdialog', {
      name: 'Change this page’s address?',
    });
    expect(asked).toHaveTextContent('Visitors to the old address will be sent to the new one.');
    await expectNoViolations(asked);
    await user.click(within(asked).getByRole('button', { name: 'Keep editing' }));
    await held();
    expect(cloud.state.drafts.drafts).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await user.click(await screen.findByRole('button', { name: 'Change address' }));
    await waitFor(
      () => {
        expect(cloud.state.drafts.drafts[0]?.files.map((f) => f.path).sort()).toEqual([
          'src/content/blog/harbor-at-dawn.md',
          'vesper.redirects.yaml',
        ]);
      },
      { timeout: 10_000 },
    );
  });

  it('publishes in one go once the change is agreed', async () => {
    const { title, user } = await open('u_admin');
    await user.type(title, ' again');
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    await user.click(
      await screen.findByRole('button', { name: 'Change address' }, { timeout: 10_000 }),
    );
    await screen.findByText('Published. It will be live after the site is next built.', undefined, {
      timeout: 10_000,
    });
    const redirects = new TextDecoder().decode(github.files()['vesper.redirects.yaml']);
    expect(redirects).toContain('/blog/Harbor at dawn again');
  });

  it('tells someone who can’t change the whole site, and saves only the entry', async () => {
    const { title, user } = await open('u_editor');
    await user.type(title, ' again');
    await held();
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    const asked = await screen.findByRole('alertdialog', undefined, { timeout: 10_000 });
    expect(asked).toHaveTextContent('Links to the old address will stop working');
    await user.click(within(asked).getByRole('button', { name: 'Change address' }));
    await waitFor(
      () => {
        expect(cloud.state.drafts.drafts[0]?.files.map((f) => f.path)).toEqual([
          'src/content/blog/harbor-at-dawn.md',
        ]);
      },
      { timeout: 10_000 },
    );
  });
});

describe('addressWords', () => {
  const change = { from: '/a/', to: '/b/', id: { from: 'a', to: 'b' }, redirect: true };
  it('says what follows, and what can’t for someone who may not change the rest', () => {
    expect(addressWords({ ...change, links: 0, references: 1 }, true)).toBe(
      'Its address changes from /a/ to /b/. 1 entry that uses it will be updated. Visitors to the old address will be sent to the new one.',
    );
    expect(addressWords({ ...change, from: null, to: null, redirect: false }, false)).toBe(
      'Its slug changes from “a” to “b”. Entries that use this one will lose it, because only someone who can edit the whole site can update them. Ask one of them to make this change if other entries use this one.',
    );
  });
});
