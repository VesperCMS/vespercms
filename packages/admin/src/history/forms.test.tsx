// @vitest-environment jsdom
import type { FormFile, FormVersion } from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryApi } from '../app/api.ts';
import { expectNoViolations, fakeApi, fakeHistory, renderStudio } from '../test/helpers.tsx';
import { closeHistory } from './store.ts';

/* A form's earlier versions, and deleted forms (DECISIONS.md, "History comes from git in every mode"). */

const day = { name: 'day', label: 'Which day?', kind: 'date' as const };
const phone = { name: 'phone', label: 'Phone', kind: 'tel' as const };
const NOW: FormFile = { title: 'Book a room', questions: [day] };
const BEFORE: FormFile = { title: 'Room request', questions: [day, phone] };
const year = String(new Date().getFullYear());
const version = (commit: string, date: string, file: FormFile, more: Partial<FormVersion>) => ({
  commit,
  at: `${year}-${date}T12:00:00`,
  by: [{ name: 'Dana Wells' }],
  summary: '',
  studio: true,
  file,
  changed: [],
  first: false,
  ...more,
});

function open(hash: string, some: Partial<HistoryApi> = {}) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: !query.includes('reduced') && !query.includes('72rem'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
  const api = {
    ...fakeApi({
      forms: [
        {
          name: 'room',
          title: 'Book a room',
          questions: 1,
          source: 'file',
          path: 'src/forms/room.yaml',
        },
      ],
      formDocuments: {
        room: { name: 'room', path: 'src/forms/room.yaml', version: 'v2', file: NOW, usedBy: [] },
      },
    }),
    history: fakeHistory({
      formVersions: () =>
        Promise.resolve({
          versions: [
            version('c2', '03-20', NOW, { changed: ['Form name', '“Phone”'] }),
            version('c1', '03-01', BEFORE, { first: true }),
          ],
        }),
      removedForms: () =>
        Promise.resolve({
          forms: [
            {
              id: 'room',
              path: 'src/forms/room.yaml',
              title: 'Room request',
              commit: 'c1',
              at: `${year}-03-25T12:00:00`,
              by: [{ name: 'Sam Ortiz' }],
              file: BEFORE,
            },
          ],
        }),
      ...some,
    }),
  };
  renderStudio(hash, { api });
  return { api, user: userEvent.setup() };
}

afterEach(() => {
  cleanup();
  closeHistory();
  window.location.hash = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('a form’s history', () => {
  it('lists its versions, shows one, and puts it in the builder', async () => {
    const { api, user } = open('#/forms/f/room');
    await user.click(await screen.findByRole('button', { name: 'More actions for Book a room' }));
    await user.click(await screen.findByRole('menuitem', { name: 'History' }));
    const pane = await screen.findByRole('region', { name: 'History' });
    const rows = await within(pane).findAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'March 20, 12:00 PMDana Wells · Latest versionChanged Form name and “Phone”',
      'March 1, 12:00 PMDana WellsFirst version',
    ]);
    await user.click(within(pane).getByRole('button', { name: /March 1,/ }));
    expect(await screen.findByText('Different from now: Form name and “Phone”.')).toBeVisible();
    // Not the preview: axe can’t enter its frame in jsdom.
    await expectNoViolations(pane);
    await user.click(screen.getByRole('button', { name: 'Restore this version' }));
    const note = await screen.findByText(
      'This is the version of March 1. Read it over, then save it.',
    );
    await waitFor(() => {
      expect(note).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('textbox', { name: 'Form name' })).toHaveValue('Book a room');

    await user.click(within(pane).getByRole('button', { name: /March 1,/ }));
    await user.click(await screen.findByRole('button', { name: 'Restore this version' }));
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    // The questions keep the names their answers are stored under.
    expect(api.saveForm).toHaveBeenCalledWith({ name: 'room', version: 'v2', file: BEFORE });
  });

  it('lists deleted forms, and brings one back', async () => {
    const restoreForm = vi.fn<HistoryApi['restoreForm']>(() =>
      Promise.resolve({ ok: true, name: 'room', path: 'src/forms/room.yaml', version: 'v2' }),
    );
    const { user } = open('#/forms', { restoreForm });
    await user.click(await screen.findByRole('button', { name: /^Show/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Deleted' }));
    await user.click(await screen.findByRole('link', { name: /Room request/ }));
    expect(window.location.hash).toBe('#/forms/deleted/room');
    await user.click(await screen.findByRole('button', { name: 'Restore this form' }));
    expect(restoreForm).toHaveBeenCalledWith({ name: 'room', commit: 'c1' });
    expect(
      await screen.findByText('This form is back, in its file on this computer.'),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('#/forms/f/room');
  });
});
