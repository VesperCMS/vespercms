import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Manifest } from '@vespercms/core';
import { describe, expect, it } from 'vitest';
import { Demo, HOME, type Files, type Keeper, type Kept } from './store.ts';

const root = join(import.meta.dirname, '..');
// What the store reads of it: no collections or forms are needed to keep and publish files.
const MANIFEST = { hash: 'one', collections: [], forms: [], site: {} } as unknown as Manifest;
const NOW = new Date('2027-03-01T12:00:00Z');

async function seed(): Promise<Files> {
  const entries = await readdir(join(root, 'src'), { recursive: true, withFileTypes: true });
  return Promise.all(
    entries
      .filter((entry) => entry.isFile() && /\.(md|ya?ml|jpg)$/.test(entry.name))
      .map(async (entry): Promise<Files[number]> => {
        const full = join(entry.parentPath, entry.name);
        const path = full.slice(root.length + 1).replaceAll('\\', '/');
        return [path, new Uint8Array(await readFile(full))];
      }),
  );
}

function keeper(): Keeper & { kept: Kept | undefined } {
  const at = {
    kept: undefined as Kept | undefined,
    read: () => Promise.resolve(at.kept),
    write: (kept: Kept) => {
      at.kept = kept;
      return Promise.resolve();
    },
    clear: () => {
      at.kept = undefined;
      return Promise.resolve();
    },
  };
  return at;
}

const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

describe('the demo’s store', () => {
  it('starts with a colleague’s draft waiting, and some history', async () => {
    const demo = await Demo.open(MANIFEST, await seed(), keeper(), NOW);
    expect(demo.drafts.drafts).toHaveLength(1);
    expect(demo.reviews).toHaveLength(1);
    const { versions } = await demo.published.history(HOME);
    expect(versions.length).toBeGreaterThan(1);
    expect(Object.values(await demo.done())).toEqual([false, false, false, false, false]);
  });

  it('comes back as it was, and starts again after a week or when the demo changed', async () => {
    const files = await seed();
    const kept = keeper();
    const demo = await Demo.open(MANIFEST, files, kept, NOW);
    demo.receive('booking', { 'your-name': 'Robin Vale' });
    await Promise.resolve();
    expect(kept.kept).toBeDefined();

    const count = demo.submissions.length;
    const open = (now: Date, hash = 'one') => Demo.open({ ...MANIFEST, hash }, files, kept, now);
    expect((await open(later(6))).submissions).toHaveLength(count);
    expect((await open(later(6))).published.commits).toHaveLength(demo.published.commits.length);
    expect((await open(later(8))).submissions).toHaveLength(count - 1);
    expect((await open(later(1), 'two')).submissions).toHaveLength(count - 1);
  });

  it('keeps nothing more once it’s started over', async () => {
    const kept = keeper();
    const demo = await Demo.open(MANIFEST, await seed(), kept, NOW);
    await demo.startOver();
    demo.changed();
    await Promise.resolve();
    expect(kept.kept).toBeUndefined();
  });
});
