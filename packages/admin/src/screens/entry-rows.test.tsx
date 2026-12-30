// @vitest-environment jsdom
import type { EntrySummary, ListDateFunction, Manifest } from '@vespercms/core';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoViolations, fakeApi, playgroundManifest, renderStudio } from '../test/helpers.tsx';

/*
 * A dated list (vesper.config.ts's `listDate`), as a library's events would
 * be: many share a title, and only the date and place tell them apart. On
 * 29 December 2026 in the playground's zone.
 */

const event = (id: string, title: string, fields: Record<string, unknown>): EntrySummary => ({
  id,
  path: `src/content/events/${id}.md`,
  title,
  status: 'editable',
  fields,
});

const events = [
  event('storytime-1', 'Storytime', {
    startsAt: { $date: '2027-01-12T15:30:00.000Z' },
    venue: 'main',
  }),
  event('storytime-2', 'Storytime', {
    startsAt: { $date: '2027-01-05T19:00:00.000Z' },
    venue: 'cafe',
  }),
  event('storytime-3', 'Storytime', {
    startsAt: { $date: '2026-11-03T15:30:00.000Z' },
    venue: 'main',
  }),
  event('book-sale', 'Book sale', {
    startsAt: { $date: '2026-06-06T14:00:00.000Z' },
    venue: 'gone',
  }),
  event('unset', 'Date to come', {}),
];
const venues = [
  { ...event('main', 'Main Library', {}), path: 'src/content/locations/main.yaml' },
  { ...event('cafe', 'Café Reading Room', {}), path: 'src/content/locations/cafe.yaml' },
];

function setup(
  options: { next?: ListDateFunction; fail?: boolean } = {},
): ReturnType<typeof renderStudio> {
  const manifest: Manifest = structuredClone(playgroundManifest);
  const collection = manifest.collections.find((c) => c.name === 'events');
  if (!collection?.fields) throw new Error('The playground has no events.');
  collection.presentation.listFields = ['venue'];
  collection.presentation.listDate = {
    field: 'startsAt',
    ...(options.next || options.fail ? { computed: true as const } : {}),
  };
  const [template] = collection.fields;
  if (!template) throw new Error('Events have no fields.');
  collection.fields.push({
    ...template,
    path: ['venue'],
    label: 'Venue',
    kind: 'reference',
    widget: 'reference',
    reference: { collection: 'locations' },
  });
  return renderStudio('#/c/events', {
    manifest,
    api: fakeApi({ entries: { events, locations: venues } }),
    ...(options.next
      ? { loadListDates: () => Promise.resolve({ events: options.next as ListDateFunction }) }
      : {}),
    ...(options.fail ? { loadListDates: () => Promise.reject(new Error('gone')) } : {}),
  });
}

const rows = async () =>
  within(await screen.findByRole('list', { name: 'Events' }))
    .getAllByRole('link')
    .map((row) => row.textContent);

describe('a dated list', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T17:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on what’s upcoming, soonest first, with places by name', async () => {
    setup();
    expect(await rows()).toEqual([
      'StorytimeTue, Jan 5, 2 PMCafé Reading Room',
      'StorytimeTue, Jan 12, 10:30 AMMain Library',
      // Nothing set yet: it waits at the end.
      'Date to come',
    ]);
    await expectNoViolations();
  });

  it('shows the past newest first, a year only where it’s needed, and an ID for a place that’s gone', async () => {
    const user = userEvent.setup();
    setup();
    await rows();
    await user.click(screen.getByRole('button', { name: /Show: Upcoming/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Past' }));
    await waitFor(async () => {
      expect(await rows()).toEqual([
        'StorytimeTue, Nov 3, 10:30 AMMain Library',
        'Book saleSat, Jun 6, 2026, 10 AMgone',
      ]);
    });
    expect(screen.getByRole('button', { name: /Sort: Newest first/ })).toBeInTheDocument();
  });

  it('searches every word a row says, accents aside, and points at matches it hides', async () => {
    const user = userEvent.setup();
    setup();
    await rows();
    const search = screen.getByRole('searchbox', { name: 'Search' });
    await user.type(search, 'storytime cafe january');
    expect(await rows()).toEqual(['StorytimeTue, Jan 5, 2 PMCafé Reading Room']);
    await user.clear(search);
    await user.type(search, 'storytime tuesday');
    expect(await rows()).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Show 1 more match in all events' }));
    expect(await rows()).toHaveLength(3);
  });

  it('takes dates from the site’s own function, and leaves out what it can’t read', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setup({
      next: (value: Date, { today }) => {
        if (value.getUTCMonth() === 5) throw new Error('No June');
        return value.getUTCMonth() === 10
          ? { date: 'soon' }
          : { date: today, time: '18:00', note: 'Every Tuesday' };
      },
    });
    const shown = await rows();
    expect(shown[0]).toBe('StorytimeTue, Dec 29, 6 PM · Every TuesdayMain Library');
    expect(shown).toHaveLength(5);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('says a date once where it stands in for the title', async () => {
    const manifest: Manifest = structuredClone(playgroundManifest);
    const collection = manifest.collections.find((c) => c.name === 'events');
    if (!collection) throw new Error('The playground has no events.');
    collection.presentation.listFields = ['startsAt'];
    const startsAt = { $date: '2026-06-23T00:00:00.000Z' };
    renderStudio('#/c/events', {
      manifest,
      api: fakeApi({
        entries: {
          events: [
            event('june', 'June 23, 2026', { startsAt }),
            event('called', 'Special called meeting', { startsAt }),
          ],
        },
      }),
    });
    expect(await screen.findByRole('link', { name: /^June 23, 2026/ })).not.toHaveTextContent(
      'Jun 23',
    );
    expect(screen.getByRole('link', { name: /^Special called/ })).toHaveTextContent('Jun 23, 2026');
  });

  it('is an ordinary list when the site’s functions can’t be loaded', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setup({ fail: true });
    expect(await rows()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /^Show:/ })).not.toBeInTheDocument();
    error.mockRestore();
  });
});
