import { describe, expect, it } from 'vitest';
import type { CollectionManifest, Manifest } from '../manifest/types.ts';
import { MemoryStorage } from '../storage/memory.ts';
import { PageService } from './pages.ts';
import { encodeValue, type SaveRequest } from './protocol.ts';
import { ContentService, type TreeHooks } from './service.ts';

/*
 * An entry whose saved values change its address: links and redirects follow
 * it in any collection, as they do a page that moves.
 */

const string = (name: string, widget = 'text') => ({
  path: [name],
  kind: 'string',
  label: name,
  required: false,
  widget,
});

const collection = (name: string, source: object, url: string): CollectionManifest =>
  ({
    name,
    label: name,
    editable: true,
    source,
    presentation: { url },
    fields: [string('title'), string('slug', 'slug'), string('year'), string('more', 'url')],
  }) as unknown as CollectionManifest;

const manifest = {
  site: {
    srcDir: 'src',
    urls: { base: '/', trailingSlash: 'ignore', buildFormat: 'directory' },
  },
  collections: [
    collection(
      'posts',
      { loader: 'glob', base: 'src/posts', pattern: '**/*.md', formats: ['md'] },
      '/news/:id',
    ),
    collection(
      'events',
      { loader: 'glob', base: 'src/events', pattern: '**/*.md', formats: ['md'] },
      '/events/:year/:id',
    ),
    collection(
      'people',
      { loader: 'file', path: 'src/people.yaml', format: 'yaml', shape: 'object' },
      '/people/:year',
    ),
  ],
} as unknown as Manifest;

const FILES = {
  'src/posts/first.md':
    '---\ntitle: First # keep\nslug: first\n---\nBack [here](/news/first/#top), or [the second](../second/).\n',
  'src/posts/second.md':
    '---\ntitle: Second\nmore: /news/first/\n---\nSee [the first](/news/first/?a=1).\n\n`[code](/news/first/)`\n',
  'src/events/fair.md': '---\ntitle: Fair\nyear: "2026"\n---\n[First](/news/first)\n',
  'src/people.yaml':
    'ada:\n  title: Ada\n  year: ada\n  more: /people/bo/\nbo:\n  title: Bo\n  year: bo\n  more: /people/ada/\n',
};

async function setup(options: { never?: string; files?: Record<string, string> } = {}) {
  const storage = await MemoryStorage.create({ ...FILES, ...options.files });
  if (options.never !== undefined) {
    Object.assign(storage, {
      neverPublished: (path: string) => Promise.resolve(path === options.never),
    });
  }
  const now = () => new Date('2026-12-31T15:00:00Z');
  const content: ContentService = new ContentService(storage, manifest, {
    tree: (): TreeHooks => pages.hooks(),
    now,
  });
  const pages: PageService = new PageService(storage, manifest, content, {
    routes: () => new Map([['/news/archive', 'src/pages/news/archive.astro']]),
    now,
  });
  const text = async (path: string) => {
    const file = await storage.read(path);
    return file ? new TextDecoder().decode(file.bytes) : null;
  };
  const save = async (
    name: string,
    id: string,
    values: Record<string, unknown>,
    more: Partial<SaveRequest> = {},
  ) => {
    const entry = await content.entryOf(name, id);
    return content.saveEntry({
      collection: name,
      id,
      version: entry?.version ?? '',
      data: encodeValue({ ...(entry?.data as object), ...values } as never),
      ...more,
    });
  };
  return { storage, content, pages, text, save };
}

describe('an address changed by an entry’s own values', () => {
  it('takes every link with it, and leaves a redirect, in one change set', async () => {
    const { storage, text, save } = await setup();
    const before = (await storage.head()).version;
    const result = await save('posts', 'first', { slug: 'opening' });
    expect(result).toMatchObject({ ok: true, id: 'opening', rewritten: true });
    expect((await storage.head()).version).not.toBe(before);
    expect(await text('src/posts/second.md')).toBe(
      '---\ntitle: Second\nmore: /news/opening/\n---\nSee [the first](/news/opening/?a=1).\n\n`[code](/news/first/)`\n',
    );
    expect(await text('src/events/fair.md')).toContain('[First](/news/opening)');
    expect(await text('src/posts/first.md')).toBe(
      '---\ntitle: First # keep\nslug: opening\n---\nBack [here](/news/opening/#top), or [the second](../second/).\n',
    );
    const redirects = await text('vesper.redirects.yaml');
    expect(redirects).toContain('from: /news/first');
    expect(redirects).toContain('to: /news/opening');
  });

  it('asks first, with what would change, and writes nothing', async () => {
    const { storage, save } = await setup();
    const before = (await storage.head()).version;
    expect(await save('posts', 'first', { slug: 'opening' }, { address: 'ask' })).toMatchObject({
      ok: false,
      reason: 'address',
      change: { from: '/news/first/', to: '/news/opening/', links: 3, redirect: true },
    });
    const held = await save('posts', 'first', { slug: 'opening' }, { address: 'hold' });
    expect(held).toMatchObject({ ok: false, reason: 'address' });
    expect(held).not.toHaveProperty('change.links');
    expect((await storage.head()).version).toBe(before);
  });

  it('saves without asking when the address stays', async () => {
    const { text, save } = await setup();
    for (const address of ['ask', 'hold'] as const) {
      expect(await save('posts', 'first', { title: `One ${address}` }, { address })).toMatchObject({
        ok: true,
      });
    }
    expect(await text('vesper.redirects.yaml')).toBeNull();
  });

  it('follows an address made from another field', async () => {
    const { text, save } = await setup({
      files: { 'src/posts/third.md': '---\ntitle: Third\n---\n[Fair](/events/2026/fair/)\n' },
    });
    expect(await save('events', 'fair', { year: '2027' })).toMatchObject({ ok: true });
    expect(await text('src/posts/third.md')).toContain('[Fair](/events/2027/fair/)');
  });

  it('follows an entry that shares its file with those that link to it', async () => {
    const { text, save } = await setup();
    expect(await save('people', 'ada', { year: 'ada-m' })).toMatchObject({ ok: true });
    expect(await text('src/people.yaml')).toBe(
      'ada:\n  title: Ada\n  year: ada-m\n  more: /people/bo/\nbo:\n  title: Bo\n  year: bo\n  more: /people/ada-m/\n',
    );
  });

  it('leaves no redirect from an address that was never public', async () => {
    const { text, save } = await setup({ never: 'src/posts/first.md' });
    expect(await save('posts', 'first', { slug: 'opening' })).toMatchObject({ ok: true });
    expect(await text('src/posts/second.md')).toContain('/news/opening/?a=1');
    expect(await text('vesper.redirects.yaml')).toBeNull();
  });

  it('doesn’t ask when nothing knows the old address', async () => {
    const { save } = await setup({ never: 'src/events/fair.md' });
    expect(await save('events', 'fair', { year: '2027' }, { address: 'ask' })).toMatchObject({
      ok: true,
    });
  });

  it('saves the entry alone for someone who may not change the rest', async () => {
    const { text, save } = await setup();
    expect(await save('posts', 'first', { slug: 'opening' }, { address: 'leave' })).toMatchObject({
      ok: true,
      id: 'opening',
    });
    expect(await text('src/posts/second.md')).toContain('/news/first/?a=1');
    expect(await text('vesper.redirects.yaml')).toBeNull();
  });

  it('refuses an address another page has', async () => {
    const { save } = await setup();
    expect(await save('posts', 'first', { slug: 'second' })).toMatchObject({
      ok: false,
      message: expect.stringContaining('There’s already a page at /news/second/') as string,
    });
    expect(await save('posts', 'first', { slug: 'archive' })).toMatchObject({ ok: false });
  });

  it('puts things back when the old address is restored, with no loop', async () => {
    const { text, save } = await setup();
    await save('posts', 'first', { slug: 'opening' });
    await save('posts', 'opening', { slug: 'first' });
    expect(await text('src/posts/second.md')).toBe(FILES['src/posts/second.md']);
    const redirects = (await text('vesper.redirects.yaml')) ?? '';
    expect(redirects).toContain('from: /news/opening');
    expect(redirects).not.toContain('from: /news/first');
  });
});
