// @vitest-environment jsdom
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authorizeUrl, createPkce } from '@vespercms/core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCloudFake, type CloudFake } from '../../../../scripts/cloud-fake.mjs';
import { createGitHubFake } from '../../../../scripts/github-fake.mjs';
import { keyValueStore } from '../app/idb.ts';
import { PANES } from '../app/panes.tsx';
import { CloudGate } from '../cloud/CloudGate.tsx';
import type { StoredSession } from '../cloud/session.ts';
import { expectNoViolations, playgroundManifest } from '../test/helpers.tsx';

/*
 * What people sent, in the studio, against the fake cloud: reading and
 * handling it, and the studio of someone who only handles forms. The form
 * builder beside it, and the keyboard, are e2e/cloud/submissions.spec.ts's.
 */

const ORIGIN = window.location.origin;
let dir: string;
let cloud: CloudFake;
let stores = 0;

const sent = (id: string, name: string, more: object = {}) => ({
  id,
  form: 'contact',
  values: {
    name,
    email: `${name.toLowerCase()}@example.edu`,
    department: 'admissions',
    message: `This is ${name}.\nWhen do you open?`,
  },
  status: 'new' as const,
  spam: 'off' as const,
  fired: [],
  createdAt: new Date(Date.now() - 60_000).toISOString(),
  handledBy: null,
  handledAt: null,
  expiresAt: null,
  deliveries: [],
  ...more,
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vesper-submissions-'));
  const github = createGitHubFake({ dir: join(dir, 'repo.git'), login: 'vesper[bot]' });
  mkdirSync(join(dir, 'site'));
  writeFileSync(join(dir, 'site', 'readme.md'), 'A site.\n');
  github.seedFolder(join(dir, 'site'));
  cloud = createCloudFake({
    github,
    manifest: playgroundManifest,
    site: { id: 'site_playground', name: 'Playground', origins: [ORIGIN] },
    people: [
      { id: 'u_admin', name: 'Ada Admin', email: 'ada@example.edu', role: 'admin' },
      { id: 'u_viewer', name: 'Vi Viewer', email: 'vi@example.edu', role: 'viewer' },
      { id: 'u_desk', name: 'Dee Desk', email: 'dee@example.edu', forms: ['contact'] },
    ],
  });
  cloud.state.forms.submissions = [
    sent('sub_ann', 'Ann'),
    sent('sub_ben', 'Ben', {
      values: { name: 'Ben', email: 'ben@example.edu', message: 'Parking?', fax: '555 0100' },
      deliveries: [
        { kind: 'notification', to: 'desk@example.edu', status: 'failed', error: 'No such inbox.' },
      ],
    }),
    sent('sub_cat', 'Cat', { status: 'spam', spam: 'spam' }),
  ];
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

function wide(): void {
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
}

/** The studio at `route`, just back from signing in as `person`. Every request it makes is in `asked`. */
async function open(person: string, route: string): Promise<string[]> {
  const settings = { ...cloud.settings, schemas: '/_vesper/schemas.js' };
  cloud.state.signedIn = person;
  const { verifier, challenge } = await createPkce();
  localStorage.setItem(
    'vesper.cloud.pending.st_test',
    JSON.stringify({ state: 'st_test', verifier, route, started: Date.now() }),
  );
  const answer = await cloud.fetch(
    authorizeUrl(settings, { redirectUri: `${ORIGIN}/admin/`, state: 'st_test', challenge }),
  );
  const location = answer.headers.get('location') ?? '';
  window.history.replaceState(null, '', location.slice(location.indexOf('/admin/')));
  const asked: string[] = [];
  const fetcher: typeof fetch = (input, init) => {
    asked.push(new URL(input instanceof Request ? input.url : input).pathname);
    return cloud.fetch(input, init);
  };
  render(
    <CloudGate
      settings={settings}
      options={{ manifest: playgroundManifest, siteName: 'Playground', siteUrl: '/' }}
      fetcher={fetcher}
      store={keyValueStore<StoredSession>(`vesper-submissions-${String(++stores)}`, 'sessions')}
    />,
  );
  return asked;
}
const status = (id: string) => cloud.state.forms.submissions.find((one) => one.id === id)?.status;

describe('someone who only handles forms', () => {
  it('has a studio of their forms and nothing else, and it asks for nothing else', async () => {
    wide();
    const asked = await open('u_desk', '#/c/blog');
    const form = await screen.findByRole('link', { name: /^Contact us/ });
    expect(form).toHaveTextContent('2 new · 3 in all');
    expect(screen.getAllByRole('link', { name: /new/ })).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Content' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New form' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Media' })).not.toBeInTheDocument();
    await expectNoViolations();
    expect(asked.filter((path) => path.includes('/sites/'))).toEqual([
      expect.stringMatching(/\/sites\/site_playground\/forms$/),
    ]);

    await userEvent.setup().click(form);
    expect(await screen.findByRole('link', { name: /^Ann\b/ })).toBeInTheDocument();
    // No tabs: there's nothing here but what people sent.
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Contact us' })).toBeInTheDocument();
  });

  it('is told when access to a form was taken back', async () => {
    await open('u_desk', '#/forms/f/room-booking');
    expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have access to this.');
  });
});

describe('what people sent', () => {
  it('isn’t shown to someone with no access to a form', async () => {
    wide();
    await open('u_viewer', '#/forms/f/contact');
    expect(await screen.findByRole('heading', { level: 1, name: 'Not found' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Forms' })).not.toBeInTheDocument();
  });

  it('is read beside the list, and handled there', async () => {
    wide();
    const user = userEvent.setup();
    await open('u_desk', '#/forms/f/contact');
    await user.click(await screen.findByRole('link', { name: /^Ben\b/ }));
    const pane = await screen.findByRole('main', { name: 'Ben' });
    expect(within(pane).getByRole('link', { name: 'ben@example.edu' })).toHaveAttribute(
      'href',
      'mailto:ben%40example.edu',
    );
    // An answer to a question the form no longer asks is still there.
    expect(within(pane).getByText(/No longer asked/)).toBeInTheDocument();
    expect(within(pane).getByText('555 0100')).toBeInTheDocument();
    expect(within(pane).getByText('Not sent')).toBeInTheDocument();
    expect(within(pane).getByText('No such inbox.')).toBeInTheDocument();
    await expectNoViolations();

    const button = within(pane).getByRole('button', { name: 'Mark handled' });
    await user.click(button);
    expect(await within(pane).findByText(/^Handled by you, today/)).toBeInTheDocument();
    expect(status('sub_ben')).toBe('handled');
    expect(within(pane).getByRole('button', { name: 'Mark new' })).toHaveFocus();
    // It leaves the list of new ones, and the count beneath the form's name follows.
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /^Ben\b/ })).not.toBeInTheDocument();
    });
    const form = screen.getByRole('region', { name: 'Contact us' });
    expect(within(form).getByText('1 new')).toBeInTheDocument();
  });

  it('is found by its answers, and chosen a few at a time', async () => {
    const user = userEvent.setup();
    await open('u_desk', '#/forms/f/contact');
    await screen.findByRole('link', { name: /^Ann\b/ });
    const search = screen.getByRole('searchbox', { name: 'Search answers' });
    await user.type(search, 'parking');
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /^Ann\b/ })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /^Ben\b/ })).toBeInTheDocument();
    await user.clear(search);
    await screen.findByRole('link', { name: /^Ann\b/ });

    await user.click(screen.getByRole('checkbox', { name: 'Choose Ann' }));
    await user.click(screen.getByRole('checkbox', { name: 'Choose Ben' }));
    await user.click(screen.getByRole('button', { name: 'Delete…' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete 2 submissions?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete for good' }));
    expect(await screen.findByText('Nothing new. You’re caught up.')).toBeInTheDocument();
    expect(cloud.state.forms.submissions.map((one) => one.id)).toEqual(['sub_cat']);
    await waitFor(() => {
      expect(screen.getByRole('searchbox', { name: 'Search answers' })).toHaveFocus();
    });
  });

  it('is the form’s first tab for a site admin, one screen at a time too', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/forms/f/contact/s/sub_ann');
    expect(await screen.findByRole('heading', { level: 1, name: 'Ann' })).toBeInTheDocument();
    await expectNoViolations();
    await user.click(screen.getByRole('link', { name: 'Submissions' }));
    const tab = await screen.findByRole('tab', { name: 'Submissions' });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: 'More actions for Contact us' }));
    expect(screen.getAllByRole('menuitem').map((one) => one.textContent)).toEqual([
      'Export what’s shown',
      'Notifications and access',
      'Test a submission',
    ]);
  });
});
