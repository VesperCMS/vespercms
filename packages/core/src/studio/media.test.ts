import { describe, expect, it } from 'vitest';
import type { Manifest } from '../manifest/types.ts';
import { MemoryStorage } from '../storage/memory.ts';
import {
  MediaService,
  mediaReference,
  newestFirst,
  relativePath,
  resolveMediaPath,
  rootReference,
} from './media.ts';
import { ContentService } from './service.ts';

const manifest: Manifest = {
  manifestVersion: 1,
  generator: { name: 'test', version: '0' },
  hash: 'x',
  site: { srcDir: 'src' },
  collections: [
    {
      name: 'blog',
      label: 'Blog posts',
      editable: true,
      source: {
        loader: 'glob',
        base: 'src/content/blog',
        pattern: '**/*.md',
        generateId: 'default',
        formats: ['md'],
      },
      entryKind: 'content',
      fields: [{ path: ['title'], kind: 'string', required: true, label: 'Title' }],
      presentation: {},
    },
    {
      name: 'authors',
      label: 'People',
      editable: true,
      source: {
        loader: 'file',
        path: 'src/data/authors.json',
        format: 'json',
        customParser: false,
      },
      entryKind: 'data',
      fields: [{ path: ['name'], kind: 'string', required: true, label: 'Name' }],
      presentation: {},
    },
  ],
  forms: [],
  diagnostics: [],
};

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);

async function setup() {
  const storage = await MemoryStorage.create({
    'src/content/blog/harbor.md':
      '---\ntitle: Harbor\nhero:\n  src: ../../assets/blog/harbor.jpg\n---\n![Map](/images/map.png)\n',
    'src/content/blog/2026/market/index.md':
      '---\ntitle: Market\nhero: { src: ../../../../assets/blog/harbor.jpg }\n---\n',
    'src/data/authors.json': '[{ "id": "ana", "name": "Ana", "photo": "/images/ana.png" }]\n',
    'src/assets/blog/harbor.jpg': new Uint8Array([255, 216, 255, 1]),
    'src/assets/blog/unused.webp': new Uint8Array([82, 73, 70, 70]),
    'public/images/map.png': png,
    'public/images/ana.png': new Uint8Array([137, 80, 78, 71, 9]),
    'public/robots.txt': 'User-agent: *\n',
  });
  const content = new ContentService(storage, manifest);
  return { storage, media: new MediaService(storage, content) };
}

describe('the order media is listed in', () => {
  const order = (items: { path: string; modifiedAt?: string }[]) =>
    newestFirst(items).map((item) => item.path);

  it('is the latest first, by when each was added, then by the month its folder is named for', () => {
    expect(
      order([
        { path: 'src/assets/logo.svg' },
        { path: 'src/assets/media/2024/02/a.jpg' },
        { path: 'src/assets/media/2026/07/b.jpg' },
        { path: 'src/assets/new.jpg', modifiedAt: '2026-12-29T10:00:00Z' },
        { path: 'src/assets/media/2023/11/newer.jpg', modifiedAt: '2026-12-30T10:00:00Z' },
        { path: 'src/assets/banner.svg' },
      ]),
    ).toEqual([
      'src/assets/media/2023/11/newer.jpg',
      'src/assets/new.jpg',
      'src/assets/media/2026/07/b.jpg',
      'src/assets/media/2024/02/a.jpg',
      'src/assets/banner.svg',
      'src/assets/logo.svg',
    ]);
  });

  it('doesn’t take the seconds of one checkout for an order', () => {
    expect(
      order([
        { path: 'b/2024/02/x.jpg', modifiedAt: '2026-12-30T10:00:05Z' },
        { path: 'b/2026/07/y.jpg', modifiedAt: '2026-12-30T10:00:01Z' },
      ]),
    ).toEqual(['b/2026/07/y.jpg', 'b/2024/02/x.jpg']);
  });
});

describe('paths', () => {
  it('resolves values the way Astro does, and writes them back the same way', () => {
    expect(resolveMediaPath('../../assets/blog/a.jpg', 'src/content/blog/post.md')).toBe(
      'src/assets/blog/a.jpg',
    );
    expect(resolveMediaPath('./a.jpg', 'src/content/blog/post/index.md')).toBe(
      'src/content/blog/post/a.jpg',
    );
    expect(resolveMediaPath('/images/a.png', 'src/content/blog/post.md')).toBe(
      'public/images/a.png',
    );
    expect(resolveMediaPath('https://cdn.example/a.jpg', 'x.md')).toBeNull();
    expect(resolveMediaPath('~/assets/a.jpg', 'x.md')).toBeNull();
    expect(mediaReference('src/assets/blog/a.jpg', 'src/content/blog/post.md')).toBe(
      '../../assets/blog/a.jpg',
    );
    expect(mediaReference('public/images/a.png', 'src/content/blog/post.md')).toBe('/images/a.png');
    expect(relativePath('src/content', 'src/content/a.jpg')).toBe('./a.jpg');
  });

  it('writes and reads a path from the site’s root, as a tag’s image stores it', () => {
    expect(rootReference('src/assets/gallery/barn.jpg')).toBe('/src/assets/gallery/barn.jpg');
    expect(rootReference('public/files/map.png')).toBe('/files/map.png');
    // Wherever the entry is, the path finds the same file.
    expect(resolveMediaPath('/src/assets/gallery/barn.jpg', 'src/content/pages/a/b.mdoc')).toBe(
      'src/assets/gallery/barn.jpg',
    );
  });
});

describe('MediaService', () => {
  it('lists media with hashes and where each file is used', async () => {
    const { media } = await setup();
    const items = await media.list();
    expect(items.map((i) => i.path)).toEqual([
      'public/images/ana.png',
      'public/images/map.png',
      'src/assets/blog/harbor.jpg',
      'src/assets/blog/unused.webp',
    ]);
    const used = Object.fromEntries(items.map((i) => [i.path, i.usedBy.map((u) => u.title)]));
    expect(used).toEqual({
      'public/images/ana.png': ['Ana'],
      'public/images/map.png': ['Harbor'],
      'src/assets/blog/harbor.jpg': ['Market', 'Harbor'],
      'src/assets/blog/unused.webp': [],
    });
    // The git blob SHA, which every storage mode has without reading the file.
    expect(items[1]?.hash).toMatch(/^[0-9a-f]{40}$/);
    expect(items[1]?.hash).toBe(items[1]?.version);
  });

  it('reuses an identical file and never overwrites a different one', async () => {
    const { media, storage } = await setup();
    expect(await media.upload(png, 'Map.PNG', 'public/images')).toEqual({
      ok: true,
      path: 'public/images/map.png',
      reused: true,
    });
    const other = new Uint8Array([137, 80, 78, 71, 42]);
    expect(await media.upload(other, 'map.png', 'public/images')).toEqual({
      ok: true,
      path: 'public/images/map-2.png',
      reused: false,
    });
    expect((await storage.read('public/images/map-2.png'))?.bytes).toEqual(other);
  });

  it('refuses unknown types, oversized files and folders outside the site', async () => {
    const { media } = await setup();
    expect(await media.upload(png, 'run.exe', 'src/assets')).toMatchObject({ ok: false });
    expect(
      await media.upload(new Uint8Array(21 * 1024 * 1024), 'big.jpg', 'src/assets'),
    ).toMatchObject({
      ok: false,
    });
    expect(await media.upload(png, 'a.png', '../outside')).toMatchObject({ ok: false });
  });

  it('deletes only files nothing uses', async () => {
    const { media, storage } = await setup();
    expect(await media.remove('src/assets/blog/harbor.jpg')).toMatchObject({
      ok: false,
      message: 'It’s still used on “Market”, “Harbor”.',
    });
    expect(await media.remove('src/assets/blog/unused.webp')).toMatchObject({ ok: true });
    expect(await storage.read('src/assets/blog/unused.webp')).toBeNull();
  });

  it('keeps what the site’s own code uses, and finds a name an entry writes encoded', async () => {
    const storage = await MemoryStorage.create({
      'src/content/blog/harbor.md': '---\ntitle: Harbor\n---\n![Map](/images/town%20map.png)\n',
      'src/data/authors.json': '[]\n',
      'src/layouts/Base.astro':
        '---\nimport logo from \'../assets/logo.png\';\n---\n<img src="/bg.png" />',
      'src/components/Partners.astro': "import.meta.glob('/src/assets/partners/*.png');",
      'astro.config.mjs': "export default { logo: './src/assets/docs.png' };",
      'src/assets/logo.png': png,
      'src/assets/docs.png': png,
      'src/assets/partners/bank.png': png,
      'src/assets/old.png': png,
      'public/bg.png': png,
      'public/favicon.svg': png,
      'public/images/town map.png': png,
    });
    const media = new MediaService(storage, new ContentService(storage, manifest));
    const items = await media.list();
    expect(items.filter((i) => i.usedBySite).map((i) => i.path)).toEqual([
      'public/bg.png',
      'public/favicon.svg',
      'src/assets/docs.png',
      'src/assets/logo.png',
      'src/assets/partners/bank.png',
    ]);
    expect(items.find((i) => i.path === 'public/images/town map.png')?.usedBy).toHaveLength(1);
    expect(await media.remove('src/assets/logo.png')).toMatchObject({
      ok: false,
      message: 'It’s part of the site’s design, so a developer needs to take it out first.',
    });
    expect(await media.remove('src/assets/old.png')).toMatchObject({ ok: true });
  });
});
