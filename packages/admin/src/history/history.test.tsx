// @vitest-environment jsdom
import { encodeValue, type EntryDocument, type EntryVersion } from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoViolations, fakeApi, renderStudio } from '../test/helpers.tsx';
import { closeHistory } from './store.ts';

/* An entry's earlier versions beside it, and restoring one (DECISIONS.md, "History comes from git in every mode"). */

const doc = (version: string, title: string, summary: string, body: string): EntryDocument => ({
  collection: 'blog',
  id: 'harbor',
  path: 'src/content/blog/harbor.md',
  version,
  format: 'md',
  status: 'editable',
  data: encodeValue({
    title,
    summary,
    author: 'ada-moreno',
    category: 'stories',
    publishedAt: new Date('2026-09-14T00:00:00Z'),
  }),
  body: `\n\n${body}\n`,
});
const NOW = doc('v3', 'Harbor at dawn', 'Boats leave early.', 'One.\n\nTwo now.\n\nThree.');
const version = (
  commit: string,
  at: string,
  entry: EntryDocument,
  more: Partial<EntryVersion> = {},
): EntryVersion => ({
  commit,
  at,
  by: [{ name: 'Dana Wells' }],
  summary: '',
  studio: true,
  entry: { ...entry, status: 'read-only' },
  changed: [],
  bodyChanged: false,
  moved: false,
  first: false,
  ...more,
});
const year = new Date().getFullYear();
const VERSIONS = [
  version('c3', `${String(year)}-03-22T12:10:00`, NOW, { changed: ['summary'], bodyChanged: true }),
  version(
    'c2',
    `${String(year)}-03-12T12:40:00`,
    doc('v2', 'Harbor at dawn', 'The fleet.', 'One.\n\nTwo.'),
    { changed: ['title'], by: [{ name: 'Dana Wells' }, { name: 'Sam Ortiz' }] },
  ),
  version('c1', `${String(year)}-03-01T12:00:00`, doc('v1', 'Harbor', 'The fleet.', 'One.'), {
    first: true,
    studio: false,
  }),
];

function windowIs(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: matches && !query.includes('reduced') && !query.includes('72rem'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

function open({ wide = true, available = true } = {}) {
  windowIs(wide);
  const versions = vi.fn(() => Promise.resolve({ versions: structuredClone(VERSIONS) }));
  const api = {
    ...fakeApi({ documents: { 'blog/harbor': NOW } }),
    history: {
      available: () => Promise.resolve(available),
      versions,
      removed: () => Promise.resolve({ entries: [] }),
      restore: vi.fn(),
      fileUrl: (path: string, commit: string) => Promise.resolve(`/past/${commit}/${path}`),
    },
  };
  renderStudio('#/c/blog/e/harbor', { api });
  return { api, versions, user: userEvent.setup() };
}

async function openHistory(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'More actions for Harbor at dawn' }));
  await user.click(await screen.findByRole('menuitem', { name: 'History' }));
}

afterEach(() => {
  cleanup();
  closeHistory();
  window.location.hash = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('an entry’s history', () => {
  it('lists versions beside the entry, and shows one with what each field says now', async () => {
    const { user } = open();
    await openHistory(user);
    const pane = await screen.findByRole('region', { name: 'History' });
    expect(within(pane).getByRole('heading', { name: 'History' })).toHaveFocus();
    const rows = await within(pane).findAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'March 22, 12:10 PMDana Wells · Latest versionChanged Summary and Body',
      'March 12, 12:40 PMDana Wells and Sam OrtizChanged Title',
      'March 1, 12:00 PMDana WellsFirst version',
    ]);
    expect(within(pane).getByRole('button', { current: true })).toHaveTextContent('March 22');
    await expectNoViolations();

    await user.click(within(pane).getByRole('button', { name: /March 12/ }));
    const main = await screen.findByRole('main');
    expect(
      within(main).getByRole('heading', { level: 1, name: 'Harbor at dawn, version of March 12' }),
    ).toBeInTheDocument();
    expect(within(main).getByText('Different from now: Summary and Body.')).toBeVisible();
    const summary = within(main).getByRole('textbox', { name: 'Summary' });
    expect(summary).toHaveValue('The fleet.');
    expect(summary).toBeDisabled();
    expect(summary).toHaveAccessibleDescription(/Now: Boats leave early\./);
    await waitFor(() => {
      expect(
        [...main.querySelectorAll('[data-version-note]')].map((note) => note.textContent),
      ).toEqual(['Now: Two now.', 'Added since: Three.']);
    });
    // Focus stays in the list, so the next version is one key away.
    expect(within(pane).getByRole('button', { name: /March 12/ })).toHaveFocus();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expectNoViolations();
  });

  it('puts a version in the form as unsaved changes, and undoes it', async () => {
    const { api, user } = open();
    await openHistory(user);
    await user.click(await screen.findByRole('button', { name: /March 12/ }));
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    const note = await screen.findByText(
      'This is the version of March 12. Read it over, then save it.',
    );
    await waitFor(() => {
      expect(note).toHaveFocus();
    });
    expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveValue('The fleet.');
    expect(api.saveEntry).not.toHaveBeenCalled();
    await expectNoViolations();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveValue('Boats leave early.');
    expect(screen.getByText('The restore was undone.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /March 12/ }));
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalledWith(
        expect.objectContaining({ restoredFrom: 'c2', version: 'v3', body: '\n\nOne.\n\nTwo.\n' }),
      );
    });
  });

  it('keeps what’s typed while a version shows, and says it was replaced', async () => {
    const { user } = open();
    await user.type(await screen.findByRole('textbox', { name: 'Summary' }), '!');
    await openHistory(user);
    const pane = await screen.findByRole('region', { name: 'History' });
    const first = (await within(pane).findAllByRole('button', { name: /Not published yet/ }))[0];
    await user.click(within(pane).getByRole('button', { name: /March 1,/ }));
    await screen.findByText(/Different from now: Title, Summary and Body/);
    if (first) await user.click(first);
    expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveValue('Boats leave early.!');
    await user.click(within(pane).getByRole('button', { name: /March 22/ }));
    await screen.findByText('Different from now: Summary.');
    await user.click(screen.getByRole('button', { name: 'Restore this version' }));
    expect(await screen.findByText(/It replaced your unsaved changes/)).toBeInTheDocument();
  });

  it('gives focus back to the menu when it closes', async () => {
    const { user } = open();
    await openHistory(user);
    await user.click(await screen.findByRole('button', { name: 'Close History' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'More actions for Harbor at dawn' })).toHaveFocus();
    });
    expect(screen.queryByRole('region', { name: 'History' })).toBeNull();
  });

  it('is one screen at a time on a phone', async () => {
    const { user } = open({ wide: false });
    await openHistory(user);
    expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toHaveFocus();
    expect(screen.queryByRole('textbox', { name: 'Summary' })).toBeNull();
    await expectNoViolations();
    await user.click(await screen.findByRole('button', { name: /March 12/ }));
    await screen.findByText('Different from now: Summary and Body.');
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'History' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Harbor at dawn' }));
    expect(await screen.findByRole('textbox', { name: 'Summary' })).toBeVisible();
  });

  it('isn’t offered where the site isn’t in git', async () => {
    const { user } = open({ available: false });
    await user.click(
      await screen.findByRole('button', { name: 'More actions for Harbor at dawn' }),
    );
    expect(await screen.findByRole('menuitem', { name: 'Duplicate' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'History' })).toBeNull();
  });
});
