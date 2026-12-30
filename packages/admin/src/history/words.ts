import type { CollectionManifest, EntryVersion, VersionAuthor } from '@vespercms/core';
import { listed } from '../editor/ClashNotice.tsx';
import { labelOf, placeKeys } from './compare.ts';

/*
 * What the history says about a version: when, who, and what changed. Days
 * and times are the reader's own, as everywhere people's work is dated.
 */

/** "December 12", with the year where it isn't this one. */
export function versionDay(at: string, now: Date = new Date()): string {
  const date = new Date(at);
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(date);
}

/** "December 12, 2:40 PM". */
export function versionTime(at: string, now: Date = new Date()): string {
  const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${versionDay(at, now)}, ${clock.format(new Date(at))}`;
}

export function peopleWords(by: readonly VersionAuthor[]): string {
  return listed(by.map((person) => person.name));
}

/** What a version did, in one line. */
export function changeWords(
  collection: CollectionManifest,
  version: EntryVersion,
  now: Date = new Date(),
): string {
  if (version.first) return 'First version';
  if (version.restores) return `Restored the version of ${versionDay(version.restores.at, now)}`;
  const place = placeKeys(collection);
  const changed = version.changed.filter((key) => !place.has(key));
  const names = [
    ...changed.map((key) => labelOf(collection, key)),
    ...(version.bodyChanged ? ['Body'] : []),
  ];
  const parts = [
    ...(names.length > 0 ? [`Changed ${listed(names)}`] : []),
    ...(version.moved || version.changed.includes('slug') ? ['Moved it'] : []),
    ...(version.changed.includes('draft') && place.has('draft')
      ? [version.entry.data && isDraft(version) ? 'Unpublished it' : 'Made it live']
      : []),
  ];
  // Its place in the list, a time, or how the file is written.
  if (parts.length === 0) parts.push('Small changes');
  return `${parts.join('. ')}${version.studio ? '' : ', outside the studio'}`;
}

function isDraft(version: EntryVersion): boolean {
  const { data } = version.entry;
  return typeof data === 'object' && data !== null && 'draft' in data && data.draft === true;
}
