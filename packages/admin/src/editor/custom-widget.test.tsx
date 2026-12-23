// @vitest-environment jsdom
import type { EntryDocument, SaveRequest, WidgetProps } from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoViolations, fakeApi, renderStudio } from '../test/helpers.tsx';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

const mainCampus: EntryDocument = {
  collection: 'locations',
  id: 'main-campus',
  path: 'src/data/locations.yaml',
  version: 'entry:1',
  format: 'yaml',
  status: 'editable',
  data: {
    id: 'main-campus',
    name: 'Main campus',
    address: '100 College Drive',
    geo: { lat: 36.69, lng: -81.97 },
    color: '#28335f',
    open: true,
    hours: [{ days: 'Mon–Fri', opens: '07:30', closes: '22:00' }],
  },
};

type Row = { days: string; opens: string; closes: string };

/** A tiny widget that follows the contract: the first control takes `id`. */
function FirstDays({ value, onChange, id, describedBy, invalid }: WidgetProps<Row[]>) {
  const rows = value ?? [];
  return (
    <input
      id={id}
      value={rows[0]?.days ?? ''}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      onChange={(event) => {
        onChange([
          { ...(rows[0] ?? { opens: '09:00', closes: '17:00' }), days: event.target.value },
        ]);
      }}
    />
  );
}

describe('custom widgets', () => {
  it('render for the fields they claim, labelled by the editor, and save through onChange', async () => {
    const api = fakeApi({ documents: { 'locations/main-campus': mainCampus } });
    renderStudio('#/c/locations/e/main-campus', {
      api,
      widgets: { 'store-hours': () => Promise.resolve({ default: FirstDays }) },
    });
    const user = userEvent.setup();
    const days = await screen.findByRole('textbox', { name: 'Hours (optional)' });
    expect(days).toHaveValue('Mon–Fri');
    await user.clear(days);
    await user.type(days, 'Weekdays');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    const request = api.saveEntry.mock.calls[0]?.[0] as SaveRequest & { data: { hours: Row[] } };
    expect(request.data.hours).toEqual([{ days: 'Weekdays', opens: '07:30', closes: '22:00' }]);
    await expectNoViolations();
  });

  it('fall back to the built-in control, with a note, when they fail to load', async () => {
    renderStudio('#/c/locations/e/main-campus', {
      api: fakeApi({ documents: { 'locations/main-campus': mainCampus } }),
      widgets: { 'store-hours': () => Promise.reject(new Error('Syntax error in StoreHours.tsx')) },
    });
    expect(await screen.findByText(/The “store-hours” control couldn’t load/)).toBeInTheDocument();
    // The list editor the field's type implies.
    expect(screen.getByRole('button', { name: 'Add hour' })).toBeInTheDocument();
  });
});

describe('typing', () => {
  it('draws again only the field typed in, never the rest of the entry', async () => {
    const drawn = vi.fn();
    const Counted = (props: WidgetProps<Row[]>) => {
      drawn();
      return <FirstDays {...props} />;
    };
    renderStudio('#/c/locations/e/main-campus', {
      api: fakeApi({ documents: { 'locations/main-campus': mainCampus } }),
      widgets: { 'store-hours': () => Promise.resolve({ default: Counted }) },
    });
    const user = userEvent.setup();
    const days = await screen.findByRole('textbox', { name: 'Hours (optional)' });
    const before = drawn.mock.calls.length;
    const address = screen.getByRole('textbox', { name: /^Address/ });
    await user.type(address, ', Suite 4');
    expect(address).toHaveValue('100 College Drive, Suite 4');
    expect(drawn).toHaveBeenCalledTimes(before);
    // And its own keys still reach it.
    await user.type(days, '!');
    expect(days).toHaveValue('Mon–Fri!');
    expect(drawn.mock.calls.length).toBeGreaterThan(before);
  });
});

/** Lists the events on the calendar beside the hours, as wcpl.net's recurrence editor marks closures. */
function HoursWithEvents({ id, describedBy, content }: WidgetProps<Row[]>) {
  const [events, setEvents] = useState<string[] | null>(null);
  useEffect(() => {
    void content.getCollection('events').then((entries) => {
      setEvents(
        entries.map(
          (entry) =>
            `${String(entry.data.title)} on ${(entry.data.date as Date).toISOString().slice(0, 10)}`,
        ),
      );
    });
  }, [content]);
  return (
    <div>
      <input id={id} aria-describedby={describedBy} />
      <ul aria-label="Events">
        {(events ?? []).map((event) => (
          <li key={event}>{event}</li>
        ))}
      </ul>
    </div>
  );
}

describe('a custom widget reading the site', () => {
  it('reads another collection’s entries through its props, with dates as dates', async () => {
    const launch: EntryDocument = {
      collection: 'events',
      id: 'launch',
      path: 'src/content/events/launch.md',
      version: 'v1',
      format: 'md',
      status: 'editable',
      data: { title: 'Launch night', date: { $date: '2026-11-24T00:00:00.000Z' } },
      body: '',
    };
    const api = fakeApi({
      documents: { 'locations/main-campus': mainCampus, 'events/launch': launch },
      entries: {
        events: [
          {
            id: 'launch',
            path: launch.path,
            title: 'Launch night',
            status: 'editable',
            fields: {},
          },
        ],
      },
    });
    renderStudio('#/c/locations/e/main-campus', {
      api,
      widgets: { 'store-hours': () => Promise.resolve({ default: HoursWithEvents }) },
    });
    const list = await screen.findByRole('list', { name: 'Events' });
    expect(await within(list).findByText('Launch night on 2026-11-24')).toBeInTheDocument();
    expect(api.readEntry).toHaveBeenCalledWith('events', 'launch');
    expect(api.saveEntry).not.toHaveBeenCalled();
  });
});
