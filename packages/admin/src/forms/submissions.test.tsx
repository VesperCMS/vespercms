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

  it('hands out a file someone sent, asking for its link only then', async () => {
    const file = { id: 'file_1', name: 'Room plan.pdf', size: 1_258_291, type: 'application/pdf' };
    const [ann] = cloud.state.forms.submissions;
    if (ann) ann.values = { ...ann.values, plan: [file] };
    cloud.state.forms.files.set('file_1', { ...file, bytes: Uint8Array.of(1) });
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const user = userEvent.setup();
    const asked = await open('u_desk', '#/forms/f/contact/s/sub_ann');
    const download = await screen.findByRole('button', { name: 'Download Room plan.pdf' });
    expect(screen.getByText('1.2 MB')).toBeInTheDocument();
    await expectNoViolations();
    expect(asked.some((path) => path.includes('/files/'))).toBe(false);
    await user.click(download);
    await waitFor(() => {
      expect(clicked).toHaveBeenCalledOnce();
    });
    const link = clicked.mock.contexts[0] as HTMLAnchorElement;
    expect((await cloud.fetch(link.href)).status).toBe(200);

    cloud.state.forms.submissions.shift();
    await user.click(download);
    expect(await screen.findByRole('alert')).toHaveTextContent('This submission is gone.');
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
      'Pause this form…',
      'Storage and spam…',
      'Who sees submissions',
    ]);
  });

  it('is paused and started again by a site admin, and says so to whoever handles it', async () => {
    wide();
    const user = userEvent.setup();
    await open('u_admin', '#/forms/f/contact');
    await user.click(await screen.findByRole('button', { name: 'More actions for Contact us' }));
    await user.click(screen.getByRole('menuitem', { name: 'Pause this form…' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Pause “Contact us”?' });
    await expectNoViolations();
    await user.click(within(dialog).getByRole('button', { name: 'Pause the form' }));
    expect(await screen.findByText(/^Paused\. The form says/)).toBeInTheDocument();
    expect(cloud.state.forms.settings.contact?.paused).toBe(true);
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Take submissions again' }));
    await waitFor(() => {
      expect(screen.getByText('The form is taking submissions again.')).toHaveFocus();
    });
    expect(screen.queryByText(/^Paused\. The form says/)).toBeNull();
    expect(cloud.state.forms.settings.contact?.paused).toBe(false);
  });

  it('says so to someone who only handles the form, who can’t start it again', async () => {
    cloud.state.forms.settings.contact = { notify: [], match: 'first', rules: [], paused: true };
    await open('u_desk', '#/forms/f/contact');
    expect(await screen.findByText(/^Paused\. The form says/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take submissions again' })).toBeNull();
  });

  it('keeps submissions as long as a site admin says', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/forms/f/contact');
    await user.click(await screen.findByRole('button', { name: 'More actions for Contact us' }));
    await user.click(screen.getByRole('menuitem', { name: 'Storage and spam…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Storage and spam' });
    await user.click(await within(dialog).findByRole('button', { name: /Keep submissions for/ }));
    await user.click(await screen.findByRole('option', { name: '1 month' }));
    await user.click(
      within(dialog).getByRole('checkbox', { name: /Check submissions with Akismet/ }),
    );
    await expectNoViolations();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(cloud.state.forms.settings.contact).toMatchObject({ retentionDays: 30, akismet: false });
  });
});

describe('a form the site no longer has', () => {
  it('is still listed while it holds submissions, to read and delete', async () => {
    wide();
    cloud.state.forms.submissions = [
      sent('sub_eve', 'Eve', { form: 'book-a-tour', values: { name: 'Eve', guests: '4' } }),
    ];
    const user = userEvent.setup();
    await open('u_admin', '#/forms');
    const row = await screen.findByRole('link', { name: /^Book a tour/ });
    expect(row).toHaveTextContent('1 new · 1 in all · deleted');
    await user.click(row);
    expect(
      await screen.findByText(
        'The site no longer has this form. What people sent stays here until it’s deleted.',
      ),
    ).toBeInTheDocument();
    await user.click(await screen.findByRole('link', { name: /^Eve\b/ }));
    const pane = await screen.findByRole('main', { name: 'Eve' });
    expect(within(pane).getByText('Guests')).toBeInTheDocument();
    await expectNoViolations();
    await user.click(within(pane).getByRole('button', { name: /^More actions/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete…' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete for good' }));
    await waitFor(() => {
      expect(cloud.state.forms.submissions).toEqual([]);
    });
    // With nothing left of it, the list behind the dialog lets it go too.
    await screen.findByRole('link', { name: /^Contact us/ });
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /^Book a tour/ })).not.toBeInTheDocument();
    });
  });
});

describe('a form’s emails', () => {
  const emails = async (route = '#/forms/f/contact') => {
    const user = userEvent.setup();
    await open('u_admin', route);
    await user.click(await screen.findByRole('tab', { name: 'Emails' }));
    await screen.findByRole('textbox', { name: /^Email each submission to/ });
    return user;
  };

  it('are set and saved at once, for a form in the site’s code too, with a preview of each', async () => {
    const user = await emails();
    expect(screen.getByText('This site can’t send email yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await user.type(
      screen.getByRole('textbox', { name: /^Email each submission to/ }),
      'desk@example.edu',
    );
    await user.click(screen.getByRole('button', { name: 'Send some answers elsewhere' }));
    const rule = screen.getByRole('group', { name: 'Rule 1' });
    await user.type(
      within(rule).getByRole('textbox', { name: 'email this address instead' }),
      'admissions@example.edu',
    );
    await user.click(screen.getByRole('button', { name: /Confirmation email/ }));
    await user.click(await screen.findByRole('option', { name: 'Send to the answer to “Email”' }));
    // Its first words are there to change, with the person's name filled in.
    expect(await screen.findByText(/Hello Dana Whitfield,/)).toBeInTheDocument();
    expect(screen.queryByText(/What you sent:/)).toBeNull();
    await user.click(screen.getByRole('button', { name: /Include a copy of their answers/ }));
    await user.click(await screen.findByRole('option', { name: 'Always' }));
    expect(await screen.findByText(/What you sent:/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'To staff' }));
    expect(screen.getByText('admissions@example.edu')).toBeInTheDocument();
    expect(screen.getByText('New “Contact us” submission on Playground')).toBeInTheDocument();
    await expectNoViolations();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/^Saved/)).toBeInTheDocument();
    expect(cloud.state.forms.settings.contact).toMatchObject({
      notify: ['desk@example.edu'],
      rules: [
        {
          when: { field: 'department', op: 'is', value: 'admissions' },
          notify: ['admissions@example.edu'],
        },
      ],
      confirmTo: 'email',
      confirmation: { subject: 'We have your answers' },
      copy: 'always',
    });
  });

  it('have rules about any question, and say what happens when several apply', async () => {
    cloud.state.forms.settings.contact = {
      notify: [],
      match: 'first',
      rules: [
        {
          id: 'both',
          when: { field: 'department', op: 'is-one-of', value: ['admissions', 'other'] },
          notify: ['a@example.edu'],
        },
        { id: 'gone', when: { field: 'fax', op: 'is-empty' }, notify: ['b@example.edu'] },
      ],
    };
    const user = await emails();
    const first = screen.getByRole('group', { name: 'Rule 1' });
    expect(within(first).getByRole('checkbox', { name: 'Admissions' })).toBeChecked();
    await user.click(within(first).getByRole('checkbox', { name: 'Something else' }));
    await user.click(within(first).getByRole('button', { name: /Compare/ }));
    await user.click(await screen.findByRole('option', { name: 'is not' }));
    expect(screen.getByText(/The form no longer asks this/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove rule 2' }));

    await user.click(screen.getByRole('button', { name: 'Send some answers elsewhere' }));
    const second = screen.getByRole('group', { name: 'Rule 2' });
    await user.click(within(second).getByRole('button', { name: /When/ }));
    await user.click(await screen.findByRole('option', { name: 'Message' }));
    await user.click(within(second).getByRole('checkbox', { name: /Mark it as spam/ }));
    await user.click(screen.getByRole('radio', { name: 'Use them all' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const words = within(second).getByRole('textbox', { name: 'these words' });
    const problems = await screen.findByRole('alert');
    await user.click(within(problems).getByRole('link', { name: /needs a value/ }));
    await waitFor(() => {
      expect(words).toHaveFocus();
    });
    await user.type(words, 'pills');
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/^Saved/);
    expect(cloud.state.forms.settings.contact).toMatchObject({
      match: 'every',
      rules: [
        {
          id: 'both',
          when: { field: 'department', op: 'is-not', value: 'admissions' },
          notify: ['a@example.edu'],
        },
        { when: { field: 'message', op: 'contains', value: 'pills' }, spam: true },
      ],
    });
  });

  it('have their rules tried on sample answers, before they’re saved', async () => {
    cloud.state.forms.settings.contact = {
      notify: ['desk@example.edu'],
      match: 'first',
      rules: [
        {
          id: 'one',
          when: { field: 'department', op: 'is', value: 'admissions' },
          notify: ['a@example.edu'],
        },
      ],
    };
    const user = await emails();
    const to = screen.getByRole('textbox', { name: 'email this address instead' });
    await user.clear(to);
    await user.type(to, 'b@example.edu');
    await user.click(screen.getByRole('button', { name: 'Test the rules…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Test the rules' });
    // Only what the rules look at is asked.
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    const see = within(dialog).getByRole('button', { name: 'See what would happen' });
    await user.click(see);
    expect(
      within(dialog).getByText('No rule applies. It would be emailed to desk@example.edu.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Department/ }));
    await user.click(await screen.findByRole('option', { name: 'Admissions' }));
    expect(within(dialog).queryByText(/No rule applies/)).toBeNull();
    await user.click(see);
    expect(
      within(dialog).getByText('Rule 1 applies. It would be emailed to b@example.edu.'),
    ).toBeInTheDocument();
    await expectNoViolations();
    expect(cloud.state.forms.settings.contact.rules[0]?.notify).toEqual(['a@example.edu']);
  });

  it('say what’s wrong and go to it, keep the other settings, and never replace someone else’s', async () => {
    cloud.state.forms.settings.contact = {
      notify: [],
      match: 'first',
      rules: [
        { id: 'junk', when: { field: 'message', op: 'contains', value: 'pills' }, spam: true },
      ],
      retentionDays: 30,
    };
    const user = await emails();
    expect(screen.getByRole('textbox', { name: 'these words' })).toHaveValue('pills');
    const notify = screen.getByRole('textbox', { name: /^Email each submission to/ });
    await user.type(notify, 'desk');
    await user.keyboard('{Control>}s{/Control}');
    const problems = await screen.findByRole('alert');
    await user.click(within(problems).getByRole('link', { name: /“desk” isn’t an email address/ }));
    await waitFor(() => {
      expect(notify).toHaveFocus();
    });
    await user.type(notify, '@example.edu');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/^Saved/);
    expect(cloud.state.forms.settings.contact).toMatchObject({
      notify: ['desk@example.edu'],
      rules: [{ id: 'junk', spam: true }],
      retentionDays: 30,
    });

    cloud.state.forms.settings.contact.notify = ['theirs@example.edu'];
    await user.type(notify, ', help@example.edu');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(await screen.findByRole('button', { name: 'Reload these emails' }));
    await waitFor(() => {
      expect(notify).toHaveValue('theirs@example.edu');
    });
  });
});
