// @vitest-environment jsdom
import { encodeValue, type EntryDocument, type RemovedEntry } from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryApi } from '../app/api.ts';
import { expectNoViolations, fakeApi, renderStudio } from '../test/helpers.tsx';

/* A collection's deleted entries, and bringing one back (DECISIONS.md, "History comes from git in every mode"). */

const doc: EntryDocument = {
  collection: 'blog',
  id: 'book-sale',
  path: 'src/content/blog/book-sale.md',
  version: 'v1',
  format: 'md',
  status: 'editable',
  data: encodeValue({ title: 'Used book sale', summary: 'A dollar each.', category: 'stories' }),
  body: '\n\nBring a bag.\n',
};
const year = String(new Date().getFullYear());
const removed = (id: string, title: string): RemovedEntry => ({
  id,
  path: `src/content/blog/${id}.md`,
  title,
  commit: `c-${id}`,
  at: `${year}-03-20T12:00:00`,
  by: [{ name: 'Sam Ortiz' }],
  entry: { ...doc, id, path: `src/content/blog/${id}.md`, status: 'read-only' },
});

function open(hash: string, { wide = true, history = {} } = {}) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: wide && !query.includes('reduced') && !query.includes('72rem'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
  const restore = vi.fn<HistoryApi['restore']>(() =>
    Promise.resolve({
      ok: true,
      id: 'book-sale',
      path: doc.path,
      version: 'v1',
      reformatted: false,
    }),
  );
  const api = {
    ...fakeApi({ documents: { 'blog/book-sale': doc } }),
    history: {
      available: () => Promise.resolve(true),
      versions: () => Promise.resolve({ versions: [] }),
      // The first stretch of the site's history holds none.
      removed: vi.fn<HistoryApi['removed']>((_collection, cursor) =>
        Promise.resolve(
          cursor === undefined
            ? { entries: [], next: 'older' }
            : { entries: [removed('book-sale', 'Used book sale'), removed('picnic', 'Picnic')] },
        ),
      ),
      restore,
      fileUrl: (path: string) => Promise.resolve(path),
      ...history,
    },
  };
  renderStudio(hash, { api });
  return { api, restore, user: userEvent.setup() };
}

afterEach(() => {
  cleanup();
  window.location.hash = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('deleted entries', () => {
  it('are listed by the Show menu, open read only, and come back', async () => {
    const { user, restore } = open('#/c/blog');
    await user.click(await screen.findByRole('button', { name: /^Show/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Deleted' }));
    const list = await screen.findByRole('list', { name: 'Deleted blog posts' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['Used book saleDeleted March 20 · Sam Ortiz', 'PicnicDeleted March 20 · Sam Ortiz']);
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'book');
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    await expectNoViolations();

    await user.click(within(list).getByRole('link', { name: /Used book sale/ }));
    const main = await screen.findByRole('main');
    expect(
      within(main).getByRole('heading', { level: 1, name: 'Used book sale, deleted March 20' }),
    ).toBeInTheDocument();
    expect(within(main).getByText(/as it was when Sam Ortiz deleted it/)).toBeVisible();
    expect(within(main).getByRole('textbox', { name: 'Summary' })).toBeDisabled();
    expect(screen.getByRole('link', { name: /Used book sale/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expectNoViolations();

    await user.click(within(main).getByRole('button', { name: 'Restore this blog post' }));
    expect(restore).toHaveBeenCalledWith({
      collection: 'blog',
      id: 'book-sale',
      path: doc.path,
      commit: 'c-book-sale',
    });
    const note = await screen.findByText('This blog post is back, in its file on this computer.');
    await waitFor(() => {
      expect(note).toHaveFocus();
    });
    expect(window.location.hash).toBe('#/c/blog/e/book-sale');
    expect(screen.getByRole('textbox', { name: 'Summary' })).toHaveValue('A dollar each.');
  });

  it('says why one can’t come back', async () => {
    const { user } = open('#/c/blog/deleted/book-sale', {
      history: {
        restore: () =>
          Promise.resolve({
            ok: false,
            reason: 'invalid',
            issues: [{ path: ['author'], message: 'Required' }],
          }),
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Restore this blog post' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/the site now asks for something .* in Author\./);
    expect(alert).toHaveFocus();
  });

  it('says when an address names none', async () => {
    open('#/c/blog/deleted/nothing');
    expect(await screen.findByText(/There’s no deleted blog post here/)).toBeInTheDocument();
  });

  it('is one screen at a time on a phone, with the way back', async () => {
    const { user } = open('#/c/blog/deleted', { wide: false });
    await user.click(await screen.findByRole('link', { name: /Picnic/ }));
    await screen.findByRole('button', { name: 'Restore this blog post' });
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Deleted' }));
    expect(await screen.findByRole('list', { name: 'Deleted blog posts' })).toBeInTheDocument();
    await expectNoViolations();
  });
});
