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

async function setup(
  options: { never?: string; files?: Record<string, string>; manifest?: Manifest } = {},
) {
  const site = options.manifest ?? manifest;
  const storage = await MemoryStorage.create({ ...FILES, ...options.files });
  if (options.never !== undefined) {
    Object.assign(storage, {
      neverPublished: (path: string) => Promise.resolve(path === options.never),
    });
  }
  const now = () => new Date('2026-12-31T15:00:00Z');
  const content: ContentService = new ContentService(storage, site, {
    tree: (): TreeHooks => pages.hooks(),
    now,
  });
  const pages: PageService = new PageService(storage, site, content, {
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

describe('references to an entry whose ID changes', () => {
  const reference = (name: string, collection: string) => ({
    path: [name],
    kind: 'reference',
    label: name,
    required: false,
    reference: { collection },
  });
  const many = (name: string, collection: string) => ({
    path: [name],
    kind: 'array',
    label: name,
    required: false,
    children: [reference('[]', collection)],
  });
  const card = {
    path: ['cards'],
    kind: 'array',
    label: 'cards',
    required: false,
    children: [
      {
        path: ['[]'],
        kind: 'union',
        label: 'card',
        required: true,
        discriminator: 'type',
        variants: [
          { value: 'person', label: 'Person', children: [reference('who', 'authors')] },
          { value: 'words', label: 'Words', children: [string('who')] },
        ],
      },
    ],
  };
  const glob = (name: string, url: string | undefined, fields: object[], tree = false) =>
    ({
      name,
      label: name,
      editable: true,
      source: {
        loader: 'glob',
        base: `src/${name}`,
        pattern: '**/*.{md,mdx,mdoc}',
        formats: ['md'],
      },
      presentation: { ...(url ? { url } : {}), ...(tree ? { tree: true } : {}) },
      fields: [string('title'), string('slug', 'slug'), ...fields],
    }) as unknown as CollectionManifest;
  const site = {
    ...manifest,
    collections: [
      glob('authors', undefined, []),
      glob('posts', '/news/:id', [
        reference('author', 'authors'),
        many('related', 'posts'),
        card,
        string('note'),
      ]),
      glob('pages', '/:id', [many('see', 'pages')], true),
      {
        name: 'team',
        label: 'team',
        editable: true,
        source: { loader: 'file', path: 'src/team.json', format: 'json' },
        presentation: {},
        fields: [string('id'), string('name'), reference('boss', 'team')],
      },
    ],
    markdoc: {
      tags: [{ name: 'byline', fields: [reference('of', 'authors'), many('and', 'authors')] }],
    },
    mdx: { components: [{ name: 'Byline', fields: [reference('of', 'authors')] }] },
  } as unknown as Manifest;
  const files = {
    'src/authors/ada.md': '---\ntitle: Ada\nslug: ada\n---\n',
    'src/authors/bo.md': '---\ntitle: Bo\n---\n',
    'src/posts/one.md':
      '---\ntitle: One\nauthor: ada # who\nnote: ada\ncards:\n  - type: person\n    who: ada\n  - type: words\n    who: ada\n---\nada\n',
    'src/posts/two.mdoc':
      '---\ntitle: Two\nauthor:\n  collection: authors\n  id: ada\nrelated: [one, three]\n---\n{% byline of="ada" and=["bo", "ada"] /%}\n\n{% other of="ada" /%}\n\n`{% byline of="ada" /%}`\n',
    'src/posts/three.mdx':
      '---\ntitle: Three\nauthor: bo\n---\n<Byline of="ada" />\n\n<Other of="ada" />\n',
    'src/pages/about.md': '---\ntitle: About\nsee: [help, help/faq]\n---\n',
    'src/pages/help/index.md': '---\ntitle: Help\n---\n',
    'src/pages/help/faq.md': '---\ntitle: FAQ\nsee:\n  - help\n---\n',
    'src/pages/more.md': '---\ntitle: More\n---\n',
    'src/team.json':
      '[\n  { "id": "ada", "name": "Ada" },\n  { "id": "bo", "name": "Bo", "boss": "ada" }\n]\n',
  };
  const start = () => setup({ files, manifest: site });

  it('follow it with no page of its own, in fields, tags and components', async () => {
    const { text, save } = await start();
    expect(await save('authors', 'ada', { slug: 'ada-l' })).toMatchObject({
      ok: true,
      id: 'ada-l',
    });
    expect(await text('src/posts/one.md')).toBe(
      files['src/posts/one.md']
        .replace('author: ada', 'author: ada-l')
        .replace('person\n    who: ada', 'person\n    who: ada-l'),
    );
    expect(await text('src/posts/two.mdoc')).toBe(
      files['src/posts/two.mdoc']
        .replace('  id: ada', '  id: ada-l')
        .replace(
          '{% byline of="ada" and=["bo", "ada"]',
          '{% byline of="ada-l" and=["bo", "ada-l"]',
        ),
    );
    expect(await text('src/posts/three.mdx')).toBe(
      files['src/posts/three.mdx'].replace('<Byline of="ada"', '<Byline of="ada-l"'),
    );
    expect(await text('vesper.redirects.yaml')).toBeNull();
  });

  it('are counted before it’s agreed to, and nothing is written', async () => {
    const { storage, save } = await start();
    const before = (await storage.head()).version;
    expect(await save('authors', 'ada', { slug: 'ada-l' }, { address: 'ask' })).toMatchObject({
      ok: false,
      reason: 'address',
      change: {
        from: null,
        to: null,
        id: { from: 'ada', to: 'ada-l' },
        links: 0,
        references: 3,
        redirect: false,
      },
    });
    expect(await save('authors', 'ada', { slug: 'ada-l' }, { address: 'hold' })).toMatchObject({
      ok: false,
      reason: 'address',
    });
    expect((await storage.head()).version).toBe(before);
    // A post nothing refers to still moves its page.
    expect(await save('posts', 'two', { slug: 'duo' }, { address: 'ask' })).toMatchObject({
      ok: false,
      change: { from: '/news/two/', references: 0 },
    });
  });

  it('follow with the page’s links and redirect', async () => {
    const { text, save } = await start();
    expect(await save('posts', 'one', { slug: 'uno' })).toMatchObject({ ok: true });
    expect(await text('src/posts/two.mdoc')).toContain('related: [uno, three]');
    expect(await text('vesper.redirects.yaml')).toContain('to: /news/uno');
  });

  it('follow a page that moves, and those under it', async () => {
    const { pages, text } = await start();
    const request = { collection: 'pages', path: 'help', parent: 'more' };
    expect(await pages.planMove(request)).toMatchObject({ ok: true, references: 1 });
    expect(await pages.move(request)).toMatchObject({ ok: true });
    expect(await text('src/pages/about.md')).toContain('see: [more/help, more/help/faq]');
    expect(await text('src/pages/more/help/faq.md')).toContain('- more/help\n');
  });

  it('follow an entry of a list that names itself, and the save answers with it', async () => {
    const { content, text, save } = await start();
    expect(await save('team', 'ada', { id: 'ada-l' })).toMatchObject({
      ok: true,
      id: 'ada-l',
      version: (await content.entryOf('team', 'ada-l'))?.version,
    });
    expect(await text('src/team.json')).toBe(
      files['src/team.json']
        .replace('"id": "ada"', '"id": "ada-l"')
        .replace('"boss": "ada"', '"boss": "ada-l"'),
    );
  });

  it('refuse a slug another entry has, which would join the two', async () => {
    const { save } = await start();
    expect(await save('authors', 'ada', { slug: 'bo' })).toMatchObject({
      ok: false,
      message: '“Bo” already has the slug “bo”. Choose a different one.',
    });
  });

  it('are put back when the slug is', async () => {
    const { text, save } = await start();
    await save('authors', 'ada', { slug: 'ada-l' });
    await save('authors', 'ada-l', { slug: 'ada' });
    for (const path of ['src/posts/one.md', 'src/posts/two.mdoc', 'src/posts/three.mdx'] as const)
      expect(await text(path)).toBe(files[path]);
  });
});
