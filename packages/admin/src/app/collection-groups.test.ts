import type { CollectionManifest } from '@vespercms/core';
import { describe, expect, it } from 'vitest';
import { collectionGroups } from './collection-groups.ts';

const collection = (name: string, presentation: Partial<CollectionManifest['presentation']> = {}) =>
  ({ name, label: name, presentation }) as unknown as CollectionManifest;

const names = (collections: CollectionManifest[]) =>
  collectionGroups(collections).map((g) => [g.title, g.collections.map((c) => c.name)]);

describe('collectionGroups', () => {
  it('lists collections, then singletons as Settings, when the site names no groups', () => {
    expect(
      names([collection('site', { singleton: true }), collection('pages'), collection('events')]),
    ).toEqual([
      ['Collections', ['pages', 'events']],
      ['Settings', ['site']],
    ]);
  });

  it('puts named groups between, in the order they first appear', () => {
    expect(
      names([
        collection('homepage', { singleton: true, group: 'main' }),
        collection('events'),
        collection('venues', { group: 'Event lists' }),
        collection('databases', { group: 'Library lists' }),
        collection('organizers', { group: 'Event lists' }),
        collection('site', { singleton: true }),
      ]),
    ).toEqual([
      ['Collections', ['homepage', 'events']],
      ['Event lists', ['venues', 'organizers']],
      ['Library lists', ['databases']],
      ['Settings', ['site']],
    ]);
  });

  it('joins a group the site calls Settings with the singletons', () => {
    expect(
      names([
        collection('redirects', { group: 'Settings' }),
        collection('site', { singleton: true }),
      ]),
    ).toEqual([['Settings', ['redirects', 'site']]]);
  });
});
