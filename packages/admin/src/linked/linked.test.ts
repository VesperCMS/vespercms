// @vitest-environment jsdom
import type { FieldModel } from '@vespercms/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hrefFor, type KnownRoute } from '../app/router.ts';
import { playgroundManifest } from '../test/helpers.tsx';
import { referencesIn } from './references.ts';
import {
  answerAsking,
  clearLinked,
  closeLinked,
  itemsFor,
  keepLinkedFor,
  linkedSaved,
  linkedState,
  openLinked,
  staysOpenAt,
  takePicked,
  watchUnsaved,
} from './store.ts';

const event = { screen: 'edit', collection: 'events', id: 'open-day' } as const;
const at = (route: KnownRoute) => {
  window.location.hash = hrefFor(route);
};
const open = () => itemsFor(linkedState(), event).map((item) => item.id ?? item.name);

describe('items opened from an entry', () => {
  beforeEach(() => {
    at(event);
  });
  afterEach(clearLinked);

  it('stack after the entry, and opening from an earlier form replaces what’s after it', () => {
    openLinked(0, { collection: 'venues', id: 'hall', from: 'a' });
    openLinked(1, { collection: 'branches', id: 'main', from: 'b' });
    expect(open()).toEqual(['hall', 'main']);
    openLinked(0, { collection: 'venues', id: 'park', from: 'a' });
    expect(open()).toEqual(['park']);
  });

  it('ask before losing unsaved work in a form that would close, and only then', () => {
    openLinked(0, { collection: 'venues', id: 'hall', from: 'a' });
    const stop = watchUnsaved(1, () => true);
    // Going deeper loses nothing.
    openLinked(1, { collection: 'branches', id: 'main', from: 'b' });
    expect(open()).toEqual(['hall', 'main']);
    closeLinked(2);
    expect(open()).toEqual(['hall']);
    closeLinked(1);
    expect(open()).toEqual(['hall']);
    answerAsking(false);
    expect(open()).toEqual(['hall']);
    closeLinked(1);
    answerAsking(true);
    expect(open()).toEqual([]);
    stop();
  });

  it('hand a new item to the form that asked for it once it’s saved, once', () => {
    openLinked(0, {
      collection: 'organizers',
      id: null,
      name: 'Jane Smith',
      from: 'a',
      into: { path: ['organizer'], many: false },
    });
    linkedSaved(1, 'jane-smith');
    expect(linkedState().picked).toEqual([
      { depth: 0, id: 'jane-smith', path: ['organizer'], many: false },
    ]);
    takePicked(0);
    linkedSaved(1, 'jane-smith');
    expect(linkedState().picked).toEqual([]);
    expect(open()).toEqual(['jane-smith']);
  });

  it('stay open as a new entry gets its address, and go when another entry opens', () => {
    openLinked(0, { collection: 'venues', id: 'hall', from: 'a' });
    const saved: KnownRoute = { ...event, id: 'open-day-2' };
    keepLinkedFor(saved);
    expect(staysOpenAt(saved)).toBe(true);
    expect(itemsFor(linkedState(), saved)).toHaveLength(1);
    expect(itemsFor(linkedState(), { ...event, id: 'other' })).toHaveLength(0);
  });
});

describe('what an entry points at', () => {
  const fields = playgroundManifest.collections.find((c) => c.name === 'blog')
    ?.fields as FieldModel[];

  it('is read from single references and lists, each once', () => {
    expect(
      referencesIn(fields, {
        author: 'ada-moreno',
        related: ['welcome', { collection: 'blog', id: 'welcome' }, 'market'],
      }),
    ).toEqual([
      { collection: 'authors', id: 'ada-moreno' },
      { collection: 'blog', id: 'welcome' },
      { collection: 'blog', id: 'market' },
    ]);
  });

  it('is nothing when nothing is picked', () => {
    expect(referencesIn(fields, { title: 'Harbor' })).toEqual([]);
  });
});
