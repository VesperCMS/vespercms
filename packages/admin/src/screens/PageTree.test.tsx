// @vitest-environment jsdom
import type { MoveResult, PageTree as Tree, PageTreeNode } from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PANES } from '../app/panes.tsx';
import { expectNoViolations, fakeApi, renderStudio } from '../test/helpers.tsx';
import { planText } from './PageTree.tsx';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

const P = 'src/content/pages/';
const node = (
  path: string,
  title: string,
  children: PageTreeNode[] = [],
  extra: Partial<PageTreeNode> = {},
): PageTreeNode => ({
  path,
  slug: path.slice(path.lastIndexOf('/') + 1),
  title,
  id: path || 'index',
  url: path ? `/${path}/` : '/',
  depth: path ? path.split('/').length : 0,
  file: `${P}${path || 'index'}.md`,
  version: `v-${path}`,
  status: 'editable',
  children,
  ...extra,
});

const tree: Tree = {
  collection: 'pages',
  nodes: [
    node('', 'Vesper playground'),
    node('about', 'About the college'),
    node('academics', 'Academics', [
      node('academics/nursing', 'Nursing', [
        node('academics/nursing/rn-to-bsn', 'RN to BSN bridge'),
      ]),
      node('academics/business', 'Business'),
    ]),
    {
      path: 'admissions',
      slug: 'admissions',
      title: 'Admissions',
      url: null,
      depth: 1,
      children: [node('admissions/apply', 'How to apply')],
    },
  ],
};

function setup() {
  const api = fakeApi({
    trees: { pages: tree },
    pages: [{ collection: 'pages', id: 'about', title: 'About the college', url: '/about/' }],
  });
  const view = renderStudio('#/c/pages', { api });
  return { api, view };
}

describe('the page outline (spec §6.15.2)', () => {
  it('is a treegrid, collapsed beyond the first level, with status in words', async () => {
    setup();
    const grid = await screen.findByRole('treegrid', { name: 'Pages' });
    await within(grid).findByRole('row', { name: 'Academics' });
    const rows = within(grid).getAllByRole('row');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Vesper playground',
      'About the college',
      'Academics',
      'Admissions',
    ]);
    expect(rows[2]).toHaveAttribute('aria-expanded', 'false');
    expect(rows[2]).toHaveAttribute('aria-level', '1');
    expect(within(rows[3] as HTMLElement).getByText('No section page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New page' })).toHaveAttribute('href', '#/c/pages/new');
    await expectNoViolations();
  });

  it('narrows to the pages that match, under the pages above them, and back', async () => {
    const user = userEvent.setup();
    setup();
    const grid = await screen.findByRole('treegrid', { name: 'Pages' });
    await within(grid).findByRole('row', { name: 'Academics' });
    const labels = () =>
      within(grid)
        .getAllByRole('row')
        .map((r) => r.getAttribute('aria-label'));
    const search = screen.getByRole('searchbox', { name: 'Search' });

    await user.type(search, 'nurs');
    await waitFor(() => {
      expect(labels()).toEqual(['Academics', 'Nursing']);
    });
    expect(within(grid).getByRole('row', { name: 'Academics' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText('1 page matches.')).toBeInTheDocument();
    // Dragging waits while the outline is narrowed: a drop would land among pages out of sight.
    expect(within(grid).getByRole('button', { name: 'Drag Nursing' })).toBeDisabled();

    await user.clear(search);
    await waitFor(() => {
      expect(labels()).toEqual([
        'Vesper playground',
        'About the college',
        'Academics',
        'Admissions',
      ]);
    });
    // The outline's own open folders come back as they were.
    expect(within(grid).getByRole('row', { name: 'Academics' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(within(grid).getByRole('button', { name: 'Drag Academics' })).toBeEnabled();

    await user.type(search, 'zzz');
    expect(await within(grid).findByText('No pages match.')).toBeInTheDocument();
  });

  it('keeps the folders opened before a search open once it is cleared', async () => {
    const user = userEvent.setup();
    setup();
    const grid = await screen.findByRole('treegrid', { name: 'Pages' });
    const academics = await within(grid).findByRole('row', { name: 'Academics' });
    academics.focus();
    await user.keyboard('{ArrowRight}');
    await within(grid).findByRole('row', { name: 'Nursing' });
    const search = screen.getByRole('searchbox', { name: 'Search' });

    // A match elsewhere, and one under the open folder that opens the folders above it.
    for (const query of ['apply', 'bridge']) {
      await user.type(search, query);
      await waitFor(() => {
        expect(within(grid).getAllByRole('row')).toHaveLength(query === 'apply' ? 2 : 3);
      });
      await user.clear(search);
      await within(grid).findByRole('row', { name: 'About the college' });
      expect(within(grid).getByRole('row', { name: 'Academics' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(within(grid).getByRole('row', { name: 'Nursing' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
      expect(within(grid).getByRole('row', { name: 'Admissions' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    }
  });

  it('expands with the arrow keys and opens a page with Enter', async () => {
    const user = userEvent.setup();
    setup();
    const grid = await screen.findByRole('treegrid', { name: 'Pages' });
    await within(grid).findByRole('row', { name: 'Academics' });
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    const first = within(grid).getAllByRole('row')[0] as HTMLElement;
    first.focus();
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
    const academics = within(grid).getByRole('row', { name: 'Academics' });
    expect(academics).toHaveAttribute('aria-expanded', 'true');
    expect(within(grid).getByRole('row', { name: 'Nursing' })).toHaveAttribute('aria-level', '2');
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => {
      expect(window.location.hash).toBe('#/c/pages/e/academics%2Fnursing');
    });
  });

  it('moves a page with Alt+arrow keys and says where it went', async () => {
    const user = userEvent.setup();
    const { api } = setup();
    api.reorderPage.mockResolvedValue({ ok: true, position: { index: 3, of: 3 } });
    const grid = await screen.findByRole('treegrid', { name: 'Pages' });
    (await within(grid).findByRole('row', { name: 'Academics' })).focus();
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(api.reorderPage).toHaveBeenCalledWith({
      collection: 'pages',
      path: 'academics',
      direction: 'down',
    });
    await waitFor(() => {
      expect(screen.getByText('Academics moved down, position 3 of 3.')).toBeInTheDocument();
    });
  });

  it('offers every action in the row’s menu, and Move to… confirms in plain language', async () => {
    const user = userEvent.setup();
    const { api } = setup();
    const plan: MoveResult = {
      ok: true,
      path: 'nursing',
      id: 'nursing',
      title: 'Nursing',
      pages: 2,
      links: 3,
      references: 0,
      redirects: 2,
      from: '/academics/nursing/',
      to: '/nursing/',
      parent: null,
      position: { index: 4, of: 4 },
    };
    api.movePage.mockResolvedValue(plan);
    (await screen.findByRole('row', { name: 'Academics' })).focus();
    await user.keyboard('{ArrowRight}');
    await user.click(await screen.findByRole('button', { name: 'More actions for Nursing' }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual([
      'Open',
      'Add child page',
      'Duplicate',
      'Move to…',
      'Move up',
      'Move down',
      'Delete…',
    ]);
    await user.click(within(menu).getByRole('menuitem', { name: 'Move to…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move “Nursing”' });
    await expectNoViolations();
    await user.click(within(dialog).getByRole('combobox', { name: 'Put it under' }));
    await user.click(await screen.findByRole('option', { name: 'Top level' }));
    await user.click(within(dialog).getByRole('button', { name: 'Review move' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Move “Nursing”?' });
    expect(confirm).toHaveTextContent(
      'This moves “Nursing” and its 1 page to the top level. Its address becomes /nursing/. 3 links on other pages will be updated. Visitors to the old addresses will be sent to the new ones.',
    );
    expect(api.movePage).toHaveBeenLastCalledWith(
      { collection: 'pages', path: 'academics/nursing', parent: '', slug: 'nursing' },
      { dryRun: true },
    );
    await user.click(within(confirm).getByRole('button', { name: 'Move' }));
    await waitFor(() => {
      expect(
        screen.getByText('Nursing moved to the top level, position 4 of 4.'),
      ).toBeInTheDocument();
    });
    expect(api.movePage).toHaveBeenLastCalledWith({
      collection: 'pages',
      path: 'academics/nursing',
      parent: '',
      slug: 'nursing',
    });
  });

  it('shows a refusal in the dialog, in words', async () => {
    const user = userEvent.setup();
    const { api } = setup();
    api.movePage.mockResolvedValue({
      ok: false,
      reason: 'invalid',
      message:
        '/contact/ is already a page on this site that isn’t edited here (src/pages/contact.astro). Choose a different address.',
    });
    await screen.findByRole('row', { name: 'Academics' });
    await user.click(screen.getByRole('button', { name: 'More actions for About the college' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Move to…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move “About the college”' });
    const address = within(dialog).getByRole('textbox', { name: 'Address' });
    await user.clear(address);
    await user.type(address, 'contact');
    await user.click(within(dialog).getByRole('button', { name: 'Review move' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '/contact/ is already a page on this site that isn’t edited here',
    );
  });

  it('duplicates a page beside its original, under the same parent', async () => {
    const user = userEvent.setup();
    const { api } = setup();
    api.readEntry.mockResolvedValue({
      collection: 'pages',
      id: 'academics/nursing/rn-to-bsn',
      path: `${P}academics/nursing/rn-to-bsn.md`,
      version: 'v1',
      format: 'md',
      status: 'editable',
      data: { title: 'RN to BSN bridge' },
      body: '\nOnline, with two weekend residencies.\n',
    });
    (await screen.findByRole('row', { name: 'Academics' })).focus();
    await user.keyboard('{ArrowRight}');
    (await screen.findByRole('row', { name: 'Nursing' })).focus();
    await user.keyboard('{ArrowRight}');
    await user.click(
      await screen.findByRole('button', { name: 'More actions for RN to BSN bridge' }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
    await waitFor(() => {
      expect(window.location.hash).toBe('#/c/pages/e/academics%2Fnursing%2Frn-to-bsn/copy');
    });
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue(
      'RN to BSN bridge (copy)',
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'New page, a copy of RN to BSN bridge' }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/This page will go under “Nursing”/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          version: null,
          parent: 'academics/nursing',
          copyOf: { id: 'academics/nursing/rn-to-bsn' },
        }),
      );
    });
  });

  it('adds a child page and creates a missing section page from the menu', async () => {
    const user = userEvent.setup();
    const { api } = setup();
    await screen.findByRole('row', { name: 'Academics' });
    await user.click(screen.getByRole('button', { name: 'More actions for About the college' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add child page' }));
    await waitFor(() => {
      expect(window.location.hash).toBe('#/c/pages/new/about');
    });
    expect(
      await screen.findByText(/This page will go under “About the college”/),
    ).toBeInTheDocument();

    window.location.hash = '#/c/pages';
    await user.click(await screen.findByRole('button', { name: 'More actions for Admissions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Create section page' }));
    expect(api.createSection).toHaveBeenCalledWith('pages', 'admissions');
  });
});

describe('the page outline among panes', () => {
  beforeEach(() => {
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
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
  });

  it('marks the page open beside it, with its folders open, and New page heads the pane', async () => {
    const id = 'academics/nursing/rn-to-bsn';
    renderStudio(`#/c/pages/e/${encodeURIComponent(id)}`, {
      api: fakeApi({
        trees: { pages: tree },
        documents: {
          [`pages/${id}`]: {
            collection: 'pages',
            id,
            path: `${P}${id}.md`,
            version: 'v1',
            format: 'md',
            status: 'editable',
            data: { title: 'RN to BSN bridge' },
            body: '\nText.\n',
          },
        },
      }),
    });
    const pane = await screen.findByRole('navigation', { name: 'Pages' });
    expect(
      await within(pane).findByRole('row', { name: 'RN to BSN bridge, open now' }),
    ).toBeInTheDocument();
    expect(within(pane).getByRole('row', { name: 'Academics' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(within(pane).getByRole('row', { name: 'Nursing' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(within(pane).getByRole('link', { name: 'New page' })).toHaveAttribute(
      'href',
      '#/c/pages/new',
    );
    await expectNoViolations();
  });
});

describe('planText', () => {
  it('says what moves and what changes with it', () => {
    expect(
      planText({
        ok: true,
        path: 'academics/about',
        id: 'academics/about',
        title: 'About',
        pages: 1,
        links: 1,
        references: 2,
        redirects: 1,
        from: '/about/',
        to: '/academics/about/',
        parent: 'Academics',
        position: { index: 1, of: 2 },
      }),
    ).toBe(
      'This moves “About” under “Academics”. Its address becomes /academics/about/. 1 link on other pages will be updated. 2 entries that use it will be updated. Visitors to the old addresses will be sent to the new ones.',
    );
  });
});

describe('deleting a page', () => {
  const ask = async (api: ReturnType<typeof fakeApi>) => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'More actions for Academics' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete…' }));
    return { api, user, dialog: await screen.findByRole('alertdialog') };
  };

  it('says what it does where the studio saves, never “local mode” on a live site', async () => {
    const { api } = setup();
    const { dialog } = await ask(api);
    expect(dialog).toHaveTextContent(
      `This deletes ${P}academics.md from this computer; git can bring it back.`,
    );
    cleanup();
    const live = setup().api;
    live.publishesOnSave.mockReturnValue(true);
    const { dialog: second } = await ask(live);
    expect(second).toHaveTextContent('It leaves the site when it’s next built');
    expect(second).not.toHaveTextContent(/this computer|local mode/i);
  });

  it('says why it couldn’t, when the answer never came', async () => {
    const { api, user, dialog } = await ask(setup().api);
    api.deleteEntry.mockRejectedValue(new Error('The studio couldn’t be reached.'));
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The studio couldn’t be reached.',
    );
  });
});
