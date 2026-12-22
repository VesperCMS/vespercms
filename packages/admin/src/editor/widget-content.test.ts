import type { EntryDocument, EntrySummary } from '@vespercms/core';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../app/api.ts';
import { widgetContent } from './widget-content.ts';

// wcpl.net's closures: the days a branch is shut, which its recurrence
// editor marks on the calendar.
const closures: Record<string, EntryDocument> = {
  'new-year': {
    collection: 'closures',
    id: 'new-year',
    path: 'src/content/closures/new-year.yaml',
    version: 'v1',
    format: 'yaml',
    status: 'editable',
    data: {
      title: 'New Year’s Day',
      date: { $date: '2027-01-01T00:00:00.000Z' },
      branches: ['all'],
    },
  },
  'snow-day': {
    collection: 'closures',
    id: 'snow-day',
    path: 'src/content/closures/snow-day.yaml',
    version: 'v1',
    format: 'yaml',
    status: 'editable',
    data: { title: 'Snow day', date: { $date: '2027-01-12T00:00:00.000Z' }, branches: ['glade'] },
  },
};

function summary(doc: EntryDocument): EntrySummary {
  const { title } = doc.data as { title: string };
  return { id: doc.id, path: doc.path, title, status: doc.status, fields: {} };
}

function api(documents: Record<string, EntryDocument>, list?: EntrySummary[]) {
  return {
    listEntries: vi.fn((collection: string) =>
      collection === 'closures'
        ? Promise.resolve(list ?? Object.values(documents).map(summary))
        : Promise.reject(new ApiError(404, `There's no collection called "${collection}".`)),
    ),
    readEntry: vi.fn((collection: string, id: string) => {
      const doc = documents[id];
      return doc && collection === 'closures'
        ? Promise.resolve(structuredClone(doc))
        : Promise.reject(new ApiError(404, `"${id}" wasn't found in ${collection}.`));
    }),
  };
}

describe('widgetContent', () => {
  it('reads a whole collection, with dates as dates', async () => {
    const content = widgetContent(api(closures));
    const entries = await content.getCollection('closures');
    expect(entries).toEqual([
      {
        id: 'new-year',
        collection: 'closures',
        data: { title: 'New Year’s Day', date: new Date('2027-01-01'), branches: ['all'] },
      },
      {
        id: 'snow-day',
        collection: 'closures',
        data: { title: 'Snow day', date: new Date('2027-01-12'), branches: ['glade'] },
      },
    ]);
  });

  it('reads one entry, and answers undefined for one that isn’t there', async () => {
    const content = widgetContent(api(closures));
    expect((await content.getEntry('closures', 'snow-day'))?.data.title).toBe('Snow day');
    expect(await content.getEntry('closures', 'christmas')).toBeUndefined();
  });

  it('rejects a collection the site doesn’t have, and errors other than a missing entry', async () => {
    const content = widgetContent(api(closures));
    await expect(content.getCollection('holidays')).rejects.toThrow(
      'There\'s no collection called "holidays".',
    );
    const failing = widgetContent({
      listEntries: () => Promise.resolve([]),
      readEntry: () => Promise.reject(new ApiError(500, 'GitHub didn’t answer.')),
    });
    await expect(failing.getEntry('closures', 'new-year')).rejects.toThrow('GitHub didn’t answer.');
  });

  it('leaves out an entry deleted between the list and its read', async () => {
    const listed = Object.values(closures).map(summary);
    const { 'snow-day': _gone, ...left } = closures;
    const content = widgetContent(api(left, listed));
    expect((await content.getCollection('closures')).map((entry) => entry.id)).toEqual([
      'new-year',
    ]);
  });

  it('hands each call its own copy, so a widget can’t change what the studio holds', async () => {
    // The back end hands back the object it holds, as a cache would.
    const held = closures['new-year'];
    const content = widgetContent({
      listEntries: () => Promise.resolve([]),
      readEntry: () => (held ? Promise.resolve(held) : Promise.reject(new Error('missing'))),
    });
    const first = await content.getEntry('closures', 'new-year');
    (first?.data.branches as string[]).push('glade');
    const second = await content.getEntry('closures', 'new-year');
    expect(second?.data.branches).toEqual(['all']);
    expect(Object.isFrozen(content)).toBe(true);
  });
});
