// @vitest-environment jsdom
import type { CollectionManifest, EntryDocument, Manifest, SaveRequest } from '@vespercms/core';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dragFrom, layOutLists, rowTop } from '../test/drag.ts';
import { expectNoViolations, fakeApi, playgroundManifest, renderStudio } from '../test/helpers.tsx';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

function doc(collection: string, id: string, data: Record<string, unknown>): EntryDocument {
  return {
    collection,
    id,
    path: `src/content/${collection}/${id}.md`,
    version: 'v1',
    format: 'md',
    status: 'editable',
    data,
    body: '\n',
  };
}

async function save(user: ReturnType<typeof userEvent.setup>, api: ReturnType<typeof fakeApi>) {
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => {
    expect(api.saveEntry).toHaveBeenCalled();
  });
  return api.saveEntry.mock.calls.at(-1)?.[0] as SaveRequest & { data: Record<string, unknown> };
}

describe('color', () => {
  it('edits the hex value as text, with a picker beside it', async () => {
    const api = fakeApi({
      documents: {
        'locations/main': doc('locations', 'main', {
          name: 'Main campus',
          address: '1 College Way',
          geo: { lat: 36.69, lng: -81.97 },
          color: '#28335f',
          open: true,
        }),
      },
    });
    renderStudio('#/c/locations/e/main', { api });
    const user = userEvent.setup();
    const hex = await screen.findByRole('textbox', { name: 'Map pin color' });
    expect(hex).toHaveValue('#28335f');
    expect(screen.getByLabelText('Pick map pin color from a colour picker')).toHaveValue('#28335f');
    await user.clear(hex);
    await user.type(hex, '#1A73E8');
    expect((await save(user, api)).data.color).toBe('#1A73E8');
  });

  it('offers a palette as named swatches', async () => {
    const manifest = withField('settings', 'brandColor', {
      widgetOptions: { palette: { Indigo: '#28335f', Rust: '#b5462a' } },
    });
    const api = fakeApi({
      documents: {
        'settings/site': doc('settings', 'site', { siteName: 'X', brandColor: '#28335f' }),
      },
    });
    renderStudio('#/c/settings/e/site', { api, manifest });
    const user = userEvent.setup();
    const group = await screen.findByRole('radiogroup', { name: 'Brand color' });
    expect(within(group).getByRole('radio', { name: 'Indigo (#28335f)' })).toBeChecked();
    await user.click(within(group).getByRole('radio', { name: 'Rust (#b5462a)' }));
    expect((await save(user, api)).data.brandColor).toBe('#b5462a');
  });
});

describe('geo', () => {
  it('uses two number fields as the real controls, and the map is optional', async () => {
    const api = fakeApi({
      documents: {
        'locations/main': doc('locations', 'main', {
          name: 'Main campus',
          address: '1 College Way',
          geo: { lat: 36.69, lng: -81.97 },
          color: '#28335f',
          open: true,
        }),
      },
    });
    renderStudio('#/c/locations/e/main', { api });
    const user = userEvent.setup();
    const geo = await screen.findByRole('group', { name: 'Map location' });
    const lat = within(geo).getByRole('spinbutton', { name: 'Latitude' });
    expect(lat).toHaveValue(36.69);
    expect(lat).toHaveAccessibleDescription('−90 to 90, north is positive');
    await user.clear(lat);
    await user.type(lat, '-33.8568');
    expect((await save(user, api)).data.geo).toEqual({ lat: -33.8568, lng: -81.97 });
    expect(within(geo).getByRole('button', { name: 'Show on a map' })).toBeInTheDocument();
    await expectNoViolations();
  });
});

describe('date and time', () => {
  it('shows and enters times in the site’s time zone, keeping the right offset across DST', async () => {
    const api = fakeApi({
      documents: {
        'events/concert': doc('events', 'concert', {
          title: 'Harvest concert',
          summary: 'Music.',
          startsAt: { $date: '2026-10-24T14:00:00.000Z' },
        }),
      },
    });
    renderStudio('#/c/events/e/concert', { api });
    const user = userEvent.setup();
    const starts = await screen.findByLabelText('Starts at');
    // 14:00 UTC is 10:00 in New York in October (EDT, -04:00).
    expect(starts).toHaveValue('2026-10-24T10:00');
    expect(starts).toHaveAccessibleDescription('Times are in Eastern Time, the site’s time zone.');

    await user.clear(starts);
    await user.type(starts, '2026-11-07T10:00');
    // After the clocks change, 10:00 in New York is -05:00.
    expect((await save(user, api)).data.startsAt).toEqual({ $date: '2026-11-07T10:00:00-05:00' });
  });
});

describe('time of day', () => {
  it('shows the browser’s time picker and saves 24-hour HH:MM', async () => {
    const api = fakeApi({
      documents: {
        'events/concert': doc('events', 'concert', {
          title: 'Harvest concert',
          summary: 'Music.',
          startsAt: { $date: '2026-10-24T14:00:00.000Z' },
          doorsOpen: '18:30',
        }),
      },
    });
    renderStudio('#/c/events/e/concert', { api });
    const user = userEvent.setup();
    const doors = await screen.findByLabelText(/Doors open/);
    expect(doors).toHaveAttribute('type', 'time');
    expect(doors).toHaveValue('18:30');
    await user.clear(doors);
    await user.type(doors, '19:15');
    expect((await save(user, api)).data.doorsOpen).toBe('19:15');
    await expectNoViolations();
  });
});

describe('showWhen', () => {
  it('shows a field only while its sibling has the value, says so, and keeps its value hidden', async () => {
    const api = fakeApi({
      documents: {
        'events/talk': doc('events', 'talk', {
          title: 'A talk',
          summary: 'Words.',
          startsAt: { $date: '2026-10-24T14:00:00.000Z' },
          format: 'online',
          streamUrl: 'https://example.com/live',
        }),
      },
    });
    renderStudio('#/c/events/e/talk', { api });
    const user = userEvent.setup();
    expect(await screen.findByLabelText(/Stream address/)).toHaveValue('https://example.com/live');

    await user.click(screen.getByRole('radio', { name: 'In person' }));
    expect(screen.queryByLabelText(/Stream address/)).toBeNull();
    expect(screen.getByText('Stream address is hidden.')).toBeInTheDocument();
    // Hiding never deletes: the saved entry keeps the address.
    const saved = await save(user, api);
    expect(saved.data.streamUrl).toBe('https://example.com/live');
    expect(saved.data.format).toBe('inPerson');

    await user.click(screen.getByRole('radio', { name: 'Online' }));
    expect(await screen.findByLabelText(/Stream address/)).toHaveValue('https://example.com/live');
    expect(screen.getByText('Stream address is shown.')).toBeInTheDocument();
    await expectNoViolations();
  });
});

describe('an optional choice', () => {
  const talk = (format?: string) =>
    fakeApi({
      documents: {
        'events/talk': doc('events', 'talk', {
          title: 'A talk',
          summary: 'Words.',
          startsAt: { $date: '2026-10-24T14:00:00.000Z' },
          ...(format ? { format } : {}),
        }),
      },
    });
  const options = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      value: `v${String(i)}`,
      label: `Way ${String(i)}`,
    }));
  const format = (count: number, extra: Record<string, unknown> = {}) =>
    withField('events', 'format', {
      required: false,
      default: undefined,
      widget: count > 4 ? 'select' : 'radio',
      constraints: { options: options(count) },
      ...extra,
    });

  /** The page has another choice of its own that offers None. */
  const none = async () => {
    const way = await screen.findByRole('radio', { name: 'Way 1' });
    return within(way.closest('fieldset') ?? document.body).queryByRole('radio', { name: 'None' });
  };

  it('can be cleared once chosen, as radio buttons', async () => {
    const api = talk('v1');
    renderStudio('#/c/events/e/talk', { api, manifest: format(2) });
    const user = userEvent.setup();
    expect(await screen.findByRole('radio', { name: 'Way 1' })).toBeChecked();
    await user.click((await none()) as HTMLElement);
    expect((await save(user, api)).data).not.toHaveProperty('format');
    expect(await none()).toBeChecked();
  });

  it('can be cleared once chosen, as a list', async () => {
    const api = talk('v1');
    renderStudio('#/c/events/e/talk', { api, manifest: format(6) });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Way 1/ }));
    await user.click(await screen.findByRole('option', { name: 'None' }));
    expect((await save(user, api)).data).not.toHaveProperty('format');
  });

  it('offers no way to be empty where the site would then use a default, or requires it', async () => {
    renderStudio('#/c/events/e/talk', {
      api: talk('v1'),
      manifest: format(2, { default: 'v0' }),
    });
    expect(await none()).toBeNull();
    cleanup();
    renderStudio('#/c/events/e/talk', {
      api: talk('v1'),
      manifest: format(2, { required: true }),
    });
    expect(await none()).toBeNull();
  });
});

describe('a field edited as YAML', () => {
  it('stops a save while its text can’t be read, and says where, and lets it go once it can', async () => {
    const api = fakeApi({
      documents: { 'authors/ada': doc('authors', 'ada', { name: 'Ada', url: ['one'] }) },
    });
    renderStudio('#/c/authors/e/ada', {
      api,
      manifest: withField('authors', 'url', {
        kind: 'unknown',
        widget: 'raw',
        inferredWidget: 'raw',
        unknownReason: 'record',
      }),
    });
    const user = userEvent.setup();
    const label = playgroundManifest.collections
      .find((c) => c.name === 'authors')
      ?.fields?.find((f) => f.path[0] === 'url')?.label;
    const text = await screen.findByRole('textbox', { name: new RegExp(`^${label ?? ''}`) });
    await user.type(screen.getByRole('textbox', { name: 'Name' }), ' Moreno');
    await user.clear(text);
    await user.click(text);
    await user.paste('a: [1');
    expect(text).toHaveAccessibleDescription(/This isn’t valid YAML/);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const summary = await screen.findByRole('link', {
      name: `${label ?? ''}: This can’t be read, so nothing was saved. Fix it, then save again.`,
    });
    expect(api.saveEntry).not.toHaveBeenCalled();
    await expectNoViolations();
    await user.click(summary);
    expect(text).toHaveFocus();
    await user.clear(text);
    await user.click(text);
    await user.paste('a: [1]');
    expect(screen.queryByText(/This can’t be read/)).toBeNull();
    expect((await save(user, api)).data).toMatchObject({ name: 'Ada Moreno', url: { a: [1] } });
  });
});

describe('references', () => {
  const blogEntries = [
    {
      id: 'harbor-at-dawn',
      path: 'a',
      title: 'Harbor at dawn',
      status: 'editable' as const,
      fields: {},
    },
    {
      id: 'welcome',
      path: 'b',
      title: 'Welcome to the playground',
      status: 'editable' as const,
      fields: {},
    },
    {
      id: 'notes-from-the-field',
      path: 'c',
      title: 'Notes from the field',
      status: 'editable' as const,
      fields: {},
    },
  ];

  it('picks one entry by title and stores its ID', async () => {
    const api = fakeApi({
      entries: {
        locations: [
          { id: 'main', path: 'x', title: 'Main campus', status: 'editable', fields: {} },
        ],
      },
      documents: {
        'events/concert': doc('events', 'concert', {
          title: 'Harvest concert',
          summary: 'Music.',
          startsAt: { $date: '2026-10-24T14:00:00.000Z' },
        }),
      },
    });
    renderStudio('#/c/events/e/concert', { api });
    const user = userEvent.setup();
    const location = await screen.findByRole('combobox', { name: 'Location (optional)' });
    await user.click(location);
    await user.click(await screen.findByRole('option', { name: 'Main campus' }));
    expect((await save(user, api)).data.location).toBe('main');
  });

  it('keeps several in order, never offers the entry itself, and moves them by keyboard', async () => {
    const api = fakeApi({
      entries: { blog: blogEntries, authors: [] },
      documents: {
        'blog/harbor-at-dawn': doc('blog', 'harbor-at-dawn', {
          title: 'Harbor at dawn',
          summary: 'Boats.',
          author: 'ada',
          related: ['welcome'],
          category: 'stories',
          publishedAt: { $date: '2026-09-14T00:00:00.000Z' },
        }),
      },
    });
    renderStudio('#/c/blog/e/harbor-at-dawn', { api });
    const user = userEvent.setup();
    const related = await screen.findByRole('group', { name: 'Related (optional)' });
    expect(await within(related).findByText('Welcome to the playground')).toBeInTheDocument();

    await user.click(within(related).getByRole('combobox'));
    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Notes from the field']);
    await user.click(options[0] as HTMLElement);
    // Close the list, which hides the rest of the page from assistive tech while open.
    await user.keyboard('{Escape}');
    act(() => {
      within(related).getByRole('button', { name: 'Open Notes from the field' }).focus();
    });
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(within(related).getByRole('status')).toHaveTextContent(
      'Moved Notes from the field to position 1 of 2.',
    );
    await waitFor(() => {
      expect(
        within(related).getByRole('button', { name: 'Open Notes from the field' }),
      ).toHaveFocus();
    });
    expect((await save(user, api)).data.related).toEqual(['notes-from-the-field', 'welcome']);
  });

  describe('in a list', () => {
    const post = () =>
      fakeApi({
        entries: { blog: blogEntries, authors: [] },
        documents: {
          'blog/harbor-at-dawn': doc('blog', 'harbor-at-dawn', {
            title: 'Harbor at dawn',
            summary: 'Boats.',
            author: 'ada',
            related: ['welcome', 'gone', 'notes-from-the-field'],
            category: 'stories',
            publishedAt: { $date: '2026-09-14T00:00:00.000Z' },
          }),
        },
      });
    const open = async (api: ReturnType<typeof post>) => {
      renderStudio('#/c/blog/e/harbor-at-dawn', { api });
      const related = await screen.findByRole('group', { name: 'Related (optional)' });
      await within(related).findByText('Notes from the field');
      return related;
    };
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('moves and removes from the "…" menu, and keeps focus in the list', async () => {
      const api = post();
      const user = userEvent.setup();
      const related = await open(api);
      const menu = (name: string) =>
        within(related).getByRole('button', { name: `Actions for ${name}` });

      await user.click(menu('Welcome to the playground'));
      expect(screen.getByRole('menuitem', { name: 'Move up' })).toHaveAttribute('aria-disabled');
      await user.click(screen.getByRole('menuitem', { name: 'Move down' }));
      await waitFor(() => {
        expect(
          within(related).getByRole('button', { name: 'Open Welcome to the playground' }),
        ).toHaveFocus();
      });

      // An entry that's gone can't be opened, only moved or removed.
      expect(within(related).queryByRole('button', { name: /Open gone/ })).toBeNull();
      await user.click(menu('gone (not found)'));
      expect(screen.queryByRole('menuitem', { name: 'Open' })).toBeNull();
      await user.click(screen.getByRole('menuitem', { name: 'Remove' }));
      await waitFor(() => {
        expect(
          within(related).getByRole('button', { name: 'Open Welcome to the playground' }),
        ).toHaveFocus();
      });
      expect((await save(user, api)).data.related).toEqual(['welcome', 'notes-from-the-field']);
    });

    it('drags a row by its handle', async () => {
      const api = post();
      const user = userEvent.setup();
      const related = await open(api);
      layOutLists();
      const list = within(related).getByRole('list');
      const handle = list.children[0]?.querySelector('[draggable="true"]') as Element;
      const drag = await dragFrom(handle, list, rowTop(2) + 30);
      expect(drag.data.types).toEqual(['application/x-vesper-linked-item']);
      drag.drop();
      await waitFor(() => {
        expect(within(related).getByRole('status')).toHaveTextContent(
          'Moved Welcome to the playground to position 3 of 3.',
        );
      });
      vi.restoreAllMocks();
      expect((await save(user, api)).data.related).toEqual([
        'gone',
        'notes-from-the-field',
        'welcome',
      ]);
    });
  });
});

describe('icon', () => {
  const concert = (data: Record<string, unknown> = {}) =>
    fakeApi({
      documents: {
        'events/concert': doc('events', 'concert', {
          title: 'Harvest concert',
          summary: 'Music.',
          startsAt: { $date: '2026-10-24T14:00:00.000Z' },
          ...data,
        }),
      },
    });
  /** The picture drawn before an option's words, or in the field before the chosen one's. */
  const picture = (element: Element | null | undefined) =>
    element?.querySelector(':scope > span[aria-hidden="true"] svg') ?? null;

  it('lists each icon beside its name, and chooses one by keyboard', async () => {
    const api = concert();
    renderStudio('#/c/events/e/concert', { api });
    const user = userEvent.setup();
    const field = await screen.findByRole('combobox', { name: 'Icon (optional)' });
    expect(field).toHaveAttribute('placeholder', 'Search icons');
    expect(picture(field.parentElement)).toBeNull();

    act(() => {
      field.focus();
    });
    await user.keyboard('{ArrowDown}');
    const options = await screen.findAllByRole('option');
    // Named by the icon's name alone; the picture beside it is decorative.
    expect(options.map((o) => o.textContent)).toEqual([
      'calendar',
      'graduation-cap',
      'heart-handshake',
      'mic',
      'music',
      'palette',
      'presentation',
      'tent',
      'trophy',
      'utensils',
    ]);
    for (const option of options) expect(picture(option)).not.toBeNull();

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');
    expect(field).toHaveValue('music');
    // The chosen icon shows in the field, drawn from the manifest.
    expect(picture(field.parentElement)?.innerHTML).toBe(picture(options[4])?.innerHTML);
    // Checked closed: an open list sits outside the page's landmarks, as every popover does.
    await expectNoViolations();
    expect((await save(user, api)).data.icon).toBe('music');
  });

  it('filters as you type', async () => {
    renderStudio('#/c/events/e/concert', { api: concert() });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox', { name: 'Icon (optional)' }));
    await user.keyboard('mu');
    await waitFor(() => {
      expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['music']);
    });
    await user.keyboard('{Backspace}{Backspace}ent');
    await waitFor(() => {
      expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
        'presentation',
        'tent',
      ]);
    });
  });

  it('shows the stored icon, and takes it out when the field is cleared', async () => {
    const api = concert({ icon: 'trophy' });
    renderStudio('#/c/events/e/concert', { api });
    const user = userEvent.setup();
    const field = await screen.findByRole('combobox', { name: 'Icon (optional)' });
    expect(field).toHaveValue('trophy');
    expect(picture(field.parentElement)).not.toBeNull();
    await user.clear(field);
    await user.keyboard('{Escape}');
    await user.tab();
    expect((await save(user, api)).data).not.toHaveProperty('icon');
  });

  it('lists a name it has no picture for by name alone, in line with the rest', async () => {
    const { tent: _missing, ...drawings } = playgroundManifest.icons ?? {};
    renderStudio('#/c/events/e/concert', {
      api: concert({ icon: 'tent' }),
      manifest: { ...playgroundManifest, icons: drawings },
    });
    const user = userEvent.setup();
    const field = await screen.findByRole('combobox', { name: 'Icon (optional)' });
    expect(field).toHaveValue('tent');
    expect(picture(field.parentElement)).toBeNull();
    await user.click(field);
    const tent = await screen.findByRole('option', { name: 'tent' });
    expect(picture(tent)).toBeNull();
    expect(tent.querySelector(':scope > span[aria-hidden="true"]')).not.toBeNull();
    expect(picture(screen.getByRole('option', { name: 'trophy' }))).not.toBeNull();
  });

  it('is read only when the field is, still showing its icon', async () => {
    renderStudio('#/c/events/e/concert', {
      api: concert({ icon: 'palette' }),
      manifest: withField('events', 'icon', { readOnly: true }),
    });
    // A field that can't change isn't marked optional.
    const field = await screen.findByRole('combobox', { name: 'Icon' });
    expect(field).toBeDisabled();
    expect(field).toHaveValue('palette');
    expect(picture(field.parentElement)).not.toBeNull();
    await expectNoViolations();
  });

  it('is marked required for assistive tech when the schema requires it', async () => {
    renderStudio('#/c/events/e/concert', {
      api: concert(),
      manifest: withField('events', 'icon', { required: true }),
    });
    const field = await screen.findByRole('combobox', { name: 'Icon' });
    expect(field).toHaveAttribute('aria-required', 'true');
    expect(field).not.toHaveAttribute('required');
    expect(field).not.toHaveAttribute('aria-invalid');
  });
});

describe('slug', () => {
  it('follows the title on a new entry until edited by hand', async () => {
    const manifest = withField('authors', 'handle', { widgetOptions: { from: 'name' } });
    const api = fakeApi();
    renderStudio('#/c/authors/new', { api, manifest });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Ada Moreno');
    // The slug waits in Details.
    await user.click(screen.getByRole('tab', { name: 'Details' }));
    const handle = screen.getByRole('textbox', { name: 'Handle (optional)' });
    expect(handle).toHaveValue('ada-moreno');
    expect(handle).toHaveAccessibleDescription('Follows the name until you edit it.');
    await user.type(handle, '-1');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), ' Jr');
    expect(handle).toHaveValue('ada-moreno-1');
  });
});

describe('url', () => {
  it('offers to open the address, named for screen readers', async () => {
    const api = fakeApi({
      documents: {
        'authors/ada': {
          ...doc('authors', 'ada', {
            name: 'Ada',
            email: 'ada@example.com',
            url: 'https://example.com/ada',
          }),
          format: 'json',
        },
      },
    });
    renderStudio('#/c/authors/e/ada', { api });
    expect(
      await screen.findByRole('link', { name: 'Open https://example.com/ada in a new tab' }),
    ).toHaveAttribute('target', '_blank');
  });
});

/** The playground manifest with extra field model keys on one top-level field. */
function withField(collection: string, key: string, extra: Record<string, unknown>): Manifest {
  return {
    ...playgroundManifest,
    collections: playgroundManifest.collections.map((c): CollectionManifest =>
      c.name !== collection
        ? c
        : {
            ...c,
            fields: (c.fields ?? []).map((f) => (f.path[0] === key ? { ...f, ...extra } : f)),
          },
    ),
  };
}
