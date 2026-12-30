import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { IMAGE_MARKER, VESPER_META_KEY } from '../schema/walk.ts';
import { buildManifest, type ManifestInput } from './build.ts';
import { canonicalJson } from './hash.ts';
import type { IconNode } from './types.ts';

const image = () => z.string().meta({ [VESPER_META_KEY]: IMAGE_MARKER });

const input: ManifestInput = {
  site: { srcDir: 'src', contentConfig: 'src/content.config.ts' },
  collections: [
    {
      name: 'blog',
      loader: { kind: 'glob', base: './src/content/blog', pattern: '**/[^_]*.md', customId: false },
      schema: z.object({
        title: z.string(),
        hero: image().optional(),
        summary: z.string().meta({ widget: 'nope' }),
      }),
    },
    {
      name: 'authors',
      loader: { kind: 'file', path: 'src/data/authors.json', customParser: false },
      schema: z.object({ name: z.string() }),
    },
    {
      name: 'docs',
      loader: { kind: 'other', name: 'starlight-docs' },
      schema: z.object({ title: z.string() }),
    },
    {
      name: 'broken',
      loader: { kind: 'other' },
      schema: null,
      error: 'astro:env is not available while Vesper reads your config.',
    },
  ],
  config: {
    collections: {
      blog: { label: 'Blog posts', url: '/blog/:slug', listFields: ['title'], schedule: true },
      settings: { singleton: true },
    },
  },
  forms: [
    {
      name: 'contact',
      schema: z.object({ email: z.email() }),
      options: { confirmation: { emailField: 'email' }, onSubmit: () => 1 },
    },
  ],
};

describe('buildManifest', () => {
  it('describes each collection: source, kind, editability, fields and presentation', async () => {
    const manifest = await buildManifest(input);
    const [blog, authors, docs, broken] = manifest.collections;
    expect(blog).toMatchObject({
      name: 'blog',
      label: 'Blog posts',
      editable: true,
      entryKind: 'content',
      source: {
        loader: 'glob',
        base: 'src/content/blog',
        pattern: '**/[^_]*.md',
        generateId: 'default',
        formats: ['md'],
      },
      presentation: {
        url: '/blog/:slug',
        listFields: ['title'],
        schedule: { unpublish: true, publishAt: 'publishAt', unpublishAt: 'unpublishAt' },
      },
    });
    expect(blog?.fields?.map((f) => [f.path[0], f.kind, f.widget])).toEqual([
      ['title', 'string', 'text'],
      ['hero', 'image', 'image'],
      ['summary', 'string', 'text'],
    ]);
    expect(authors).toMatchObject({
      entryKind: 'data',
      editable: true,
      source: { loader: 'file', format: 'json' },
    });
    expect(docs).toMatchObject({ editable: false, readOnlyReason: 'custom-loader', label: 'Docs' });
    expect(broken).toMatchObject({ editable: false, readOnlyReason: 'config-error', fields: null });
  });

  it('collects diagnostics: unknown widget, unconfigured names, custom loaders, config errors', async () => {
    const codes = (await buildManifest(input)).diagnostics.map((d) => d.code).sort();
    expect(codes).toEqual([
      'config-error',
      'custom-loader',
      'schedule-fields-missing',
      'unknown-collection',
      'unknown-widget',
    ]);
  });

  it('warns when a scheduled collection’s schema lacks its times, with the lines to add', async () => {
    const found = (await buildManifest(input)).diagnostics.find(
      (d) => d.code === 'schedule-fields-missing',
    );
    expect(found).toEqual({
      level: 'warning',
      code: 'schedule-fields-missing',
      collection: 'blog',
      message:
        "This collection is scheduled, but its schema has no publishAt or unpublishAt field. Astro drops values the schema doesn't list, so the build can't read those times. Add `publishAt: fields.datetime().optional(),` and `unpublishAt: fields.datetime().optional(),` to its schema.",
    });
  });

  it('orders a flat collection by a top-level number field, and explains anything else', async () => {
    const services = (orderBy: string, extra: { tree?: boolean } = {}) =>
      buildManifest({
        site: input.site,
        collections: [
          {
            name: 'services',
            loader: {
              kind: 'glob',
              base: './src/content/services',
              pattern: '[^_]*.yaml',
              customId: false,
            },
            schema: z.object({
              title: z.string(),
              order: z.number().optional(),
              group: z.string(),
            }),
          },
        ],
        config: { collections: { services: { orderBy, ...extra } } },
      });
    const ordered = await services('order');
    expect(ordered.collections[0]?.presentation.orderBy).toBe('order');
    expect(ordered.diagnostics).toEqual([]);

    const cases: [string, { tree?: boolean }, string][] = [
      [
        'position',
        {},
        "orderBy names \"position\", which isn't a top-level field in this collection's schema, so entries aren't put in order. Add `position: z.number().optional(),` to its schema.",
      ],
      [
        'group',
        {},
        'orderBy names "group", which isn\'t a number field, so entries aren\'t put in order. Make it `z.number()`.',
      ],
      [
        'order',
        { tree: true },
        'orderBy is for flat collections. A tree\'s pages are put in order by the _order.yaml in each folder, so "order" is ignored.',
      ],
    ];
    for (const [orderBy, extra, message] of cases) {
      const manifest = await services(orderBy, extra);
      expect(manifest.collections[0]?.presentation.orderBy).toBeUndefined();
      expect(manifest.diagnostics).toEqual([
        { level: 'warning', code: 'order-field', collection: 'services', message },
      ]);
    }
  });

  it('includes forms with plain-data options only', async () => {
    const manifest = await buildManifest(input);
    expect(manifest.forms).toEqual([
      expect.objectContaining({
        name: 'contact',
        options: { confirmation: { emailField: 'email' } },
      }),
    ]);
    expect(manifest.forms[0]?.fields?.[0]).toMatchObject({
      kind: 'string',
      format: 'email',
      widget: 'email',
    });
  });

  it('is deterministic and JSON-safe, and its hash tracks content only', async () => {
    const a = await buildManifest(input);
    const b = await buildManifest({
      ...input,
      generator: { name: '@vespercms/core', version: '9.9.9' },
    });
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(a.hash).toBe(b.hash);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    const c = await buildManifest({ ...input, config: {} });
    expect(c.hash).not.toBe(a.hash);
  });

  it('canonicalJson sorts keys at every level', () => {
    expect(canonicalJson({ b: 1, a: { d: [{ z: 1, y: 2 }], c: undefined } })).toBe(
      '{"a":{"d":[{"y":2,"z":1}]},"b":1}',
    );
  });
});

describe('buildManifest: URLs and trees (spec §6.15)', () => {
  const pages = (pattern: string) => ({
    name: 'pages',
    loader: { kind: 'glob' as const, base: 'src/content/pages', pattern, customId: false },
    schema: z.object({ title: z.string() }),
  });

  it('records Astro’s URL settings, the time zone, maxDepth and native redirect targets', async () => {
    const manifest = await buildManifest({
      site: {
        srcDir: 'src',
        urls: { base: 'college', trailingSlash: 'always', buildFormat: 'directory' },
      },
      collections: [pages('**/[^_]*.md')],
      config: {
        timeZone: 'America/New_York',
        rebuildEvery: 60,
        redirects: { native: ['apache'] },
        collections: { pages: { url: '/:path', tree: true, maxDepth: 4 } },
      },
    });
    expect(manifest.site.rebuildEvery).toBe(60);
    expect(manifest.site.urls).toEqual({
      base: '/college/',
      trailingSlash: 'always',
      buildFormat: 'directory',
      timeZone: 'America/New_York',
    });
    expect(manifest.site.redirects).toEqual({ native: ['apache'] });
    expect(manifest.collections[0]?.presentation).toEqual({
      tree: true,
      url: '/:path',
      maxDepth: 4,
    });
    expect(manifest.diagnostics).toEqual([]);
  });

  it('warns when a pattern would pick up _order.yaml, or a tree isn’t made of folders', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [
        pages('**/*'),
        {
          name: 'people',
          loader: { kind: 'file', path: 'src/data/people.json', customParser: false },
          schema: z.object({ name: z.string() }),
        },
      ],
      config: { collections: { pages: { tree: true }, people: { tree: true } } },
    });
    expect(manifest.diagnostics.map((d) => [d.collection, d.code])).toEqual([
      ['pages', 'order-file-matched'],
      ['people', 'tree-not-glob'],
    ]);
  });
});

describe('buildManifest: images (spec §6.6.3)', () => {
  const blog = (ratios: unknown) => ({
    name: 'blog',
    loader: { kind: 'glob', base: './src/content/blog', pattern: '**/*.md', customId: false },
    schema: z.object({
      hero: z
        .object({ src: image(), alt: z.string() })
        .meta({ widget: 'image', widgetOptions: { ratios } }),
    }),
  });

  it('lists the site’s ratios with the built-in og, and the upload limit', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [],
      config: { images: { ratios: { wide: 16 / 9, square: 1 }, maxUploadEdge: 2400 } },
    });
    expect(manifest.site.images).toEqual({
      ratios: { wide: 16 / 9, square: 1, og: 1.91 },
      maxUploadEdge: 2400,
    });
    const plain = await buildManifest({ site: { srcDir: 'src' }, collections: [] });
    expect(plain.site.images).toEqual({ ratios: { og: 1.91 } });
  });

  it('leaves out ratios the config gets wrong (loading the config reports them)', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [],
      config: { images: { ratios: { wide: 16 / 9, '4x3': 4 / 3, flat: 0 }, maxUploadEdge: 0 } },
    });
    expect(manifest.site.images).toEqual({ ratios: { wide: 16 / 9, og: 1.91 } });
  });

  it('warns about an image field that lists a ratio the site doesn’t declare', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [blog(['wide', 'wdie', 'og'])] as ManifestInput['collections'],
      config: { images: { ratios: { wide: 16 / 9 } } },
    });
    expect(manifest.diagnostics.filter((d) => d.code === 'unknown-ratio')).toEqual([
      {
        level: 'warning',
        code: 'unknown-ratio',
        message:
          'hero lists the ratio "wdie", which vesper.config.ts doesn\'t declare. Declared: wide, og.',
        collection: 'blog',
        path: ['hero'],
      },
    ]);
  });
});

describe('buildManifest: accessibility (spec §6.18)', () => {
  const fixtures = (contrast?: string) => ({
    name: 'fixtures',
    loader: { kind: 'glob', base: './src/content/fixtures', pattern: '**/*.mdoc', customId: false },
    schema: z.object({
      textColor: z
        .string()
        .meta({ widget: 'color', ...(contrast ? { widgetOptions: { contrast } } : {}) }),
    }),
  });

  it('records the publish gate, the backgrounds and each collection’s heading start', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [fixtures('text')] as ManifestInput['collections'],
      config: {
        a11y: {
          blockPublishOn: ['missing-alt', 'missing-alt', 'alt-file-name'],
          backgrounds: { 'Page, light': '#ffffff', 'Page, dark': '#12151f' },
        },
        collections: { fixtures: { headingStart: 1 } },
      },
    });
    expect(manifest.site.a11y).toEqual({
      blockPublishOn: ['missing-alt', 'alt-file-name'],
      backgrounds: [
        { name: 'Page, light', color: '#ffffff' },
        { name: 'Page, dark', color: '#12151f' },
      ],
    });
    expect(manifest.collections[0]?.presentation.headingStart).toBe(1);
    expect(manifest.diagnostics).toEqual([]);
  });

  it('leaves out what the config gets wrong, and omits empty settings', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [fixtures()] as ManifestInput['collections'],
      config: {
        a11y: { blockPublishOn: ['missing-alts'], backgrounds: { Page: 'white' } },
        collections: { fixtures: { headingStart: 7 } },
      },
    });
    expect(manifest.site.a11y).toBeUndefined();
    expect(manifest.collections[0]?.presentation.headingStart).toBeUndefined();
  });

  it('warns when a colour asks for a contrast check and there are no backgrounds', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [fixtures('text')] as ManifestInput['collections'],
    });
    expect(manifest.diagnostics.map((d) => [d.code, d.message])).toEqual([
      [
        'contrast-no-backgrounds',
        'textColor asks for a contrast check, but vesper.config.ts declares no a11y.backgrounds to check it against.',
      ],
    ]);
  });
});

describe('buildManifest: collection icons', () => {
  const blog = {
    name: 'blog',
    loader: { kind: 'glob', base: './src/content/blog', pattern: '**/*.md', customId: false },
    schema: z.object({ title: z.string() }),
  };
  const newspaper: IconNode = [
    ['path', { d: 'M15 18h-5' }],
    ['rect', { width: 8, height: 4, x: 10, y: 6, rx: 1 }],
  ];

  it('carries the drawing of the icon the config names', async () => {
    const icons = { newspaper };
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [blog] as ManifestInput['collections'],
      config: { collections: { blog: { icon: 'newspaper' } } },
      icons,
    });
    expect(manifest.collections[0]?.presentation.icon).toEqual({
      name: 'newspaper',
      node: newspaper,
    });
    expect(manifest.collections[0]?.presentation.icon?.node).not.toBe(newspaper);
  });

  it('leaves the icon out when its drawing wasn’t loaded, so the studio shows the default', async () => {
    for (const icon of ['calendar-days', 'constructor', '__proto__']) {
      const manifest = await buildManifest({
        site: { srcDir: 'src' },
        collections: [blog] as ManifestInput['collections'],
        config: { collections: { blog: { icon } } },
        icons: { newspaper },
      });
      expect(manifest.collections[0]?.presentation.icon).toBeUndefined();
    }
  });

  it('looks names up in the icon set it’s handed, and warns about one the set lacks', async () => {
    const asked: string[] = [];
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [blog, { ...blog, name: 'news' }] as ManifestInput['collections'],
      config: { collections: { blog: { icon: 'newspaper' }, news: { icon: 'newspapr' } } },
      icons: (name) => {
        asked.push(name);
        return name === 'newspaper' ? newspaper : undefined;
      },
    });
    expect(asked).toEqual(['newspaper', 'newspapr']);
    expect(manifest.collections.map((c) => c.presentation.icon?.name)).toEqual([
      'newspaper',
      undefined,
    ]);
    expect(manifest.diagnostics).toEqual([
      {
        level: 'warning',
        code: 'vesper-config',
        message:
          'collections.news.icon: "newspapr" isn\'t a Lucide icon name, so the collection shows its default icon. Names are as lucide.dev/icons lists them, such as "newspaper".',
        collection: 'news',
      },
    ]);
  });

  it('says to install lucide, once, when there’s no icon set', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [blog, { ...blog, name: 'news' }] as ManifestInput['collections'],
      config: { collections: { blog: { icon: 'newspaper' }, news: { icon: 'rss' } } },
    });
    expect(manifest.collections.map((c) => c.presentation.icon)).toEqual([undefined, undefined]);
    expect(manifest.diagnostics.map((d) => d.message)).toEqual([
      'Collection icons need the lucide package: run "npm install lucide". Until then each collection shows its default icon.',
    ]);
  });
});

describe('buildManifest: icon fields (fields.icon)', () => {
  const drawings: Record<string, IconNode> = {
    leaf: [['path', { d: 'M11 20A7 7 0 0 1 9.8 6.1' }]],
    layers: [['path', { d: 'm12.83 2.18-8.58 3.91' }]],
    rocket: [['circle', { cx: 12, cy: 12, r: 3 }]],
  };
  const icons = (name: string) => (Object.hasOwn(drawings, name) ? drawings[name] : undefined);
  const icon = (names: [string, ...string[]]) => z.enum(names).meta({ widget: 'icon' });
  const collection = (schema: unknown) =>
    ({
      name: 'pages',
      loader: { kind: 'glob', base: './src/content/pages', pattern: '**/*.md', customId: false },
      schema,
    }) as ManifestInput['collections'][number];

  it('resolves to the icon widget, and carries only the drawings of the names fields offer', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [
        collection(
          z.object({
            icon: icon(['rocket', 'leaf']).optional(),
            points: z.array(z.object({ icon: icon(['leaf', 'layers']) })),
          }),
        ),
      ],
      icons,
    });
    expect(manifest.collections[0]?.fields?.[0]).toMatchObject({ kind: 'enum', widget: 'icon' });
    // In the order fields first offer them, each once.
    expect(manifest.icons).toEqual({
      rocket: drawings.rocket,
      leaf: drawings.leaf,
      layers: drawings.layers,
    });
    expect(manifest.icons?.leaf).not.toBe(drawings.leaf);
    expect(manifest.diagnostics).toEqual([]);
  });

  it('finds icon fields in forms, Markdoc tags and MDX components too', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [],
      forms: [{ name: 'contact', schema: z.object({ topic: icon(['rocket']) }) }],
      markdoc: {
        config: {
          tags: {
            feature: { attributes: { icon: { type: String, matches: ['layers'] } } },
          },
        },
        options: {},
      },
      config: {
        markdoc: { tags: { feature: { attributes: { icon: { widget: 'icon' } } } } },
        mdx: { components: { Badge: { props: z.object({ icon: icon(['leaf']) }) } } },
      },
      icons,
    });
    expect(Object.keys(manifest.icons ?? {})).toEqual(['rocket', 'layers', 'leaf']);
  });

  it('still offers a name the icon set lacks, by name, and its field warns', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [
        collection(
          z.object({
            points: z.array(z.object({ icon: icon(['leaf', 'leef', 'constructor', '__proto__']) })),
            badge: icon(['rokcet']),
          }),
        ),
      ],
      icons,
    });
    const points = manifest.collections[0]?.fields?.[0]?.children?.[0]?.children?.[0];
    expect(points?.constraints?.options?.map((o) => o.value)).toEqual([
      'leaf',
      'leef',
      'constructor',
      '__proto__',
    ]);
    expect(manifest.icons).toEqual({ leaf: drawings.leaf });
    expect(manifest.diagnostics).toEqual([
      {
        level: 'warning',
        code: 'unknown-icon',
        message:
          'points.[].icon offers "leef", "constructor" and "__proto__", which aren\'t Lucide icon names, so the studio lists them by name, without pictures. Names are as lucide.dev/icons lists them, such as "newspaper".',
        collection: 'pages',
        path: ['points', '[]', 'icon'],
      },
      {
        level: 'warning',
        code: 'unknown-icon',
        message:
          'badge offers "rokcet", which isn\'t a Lucide icon name, so the studio lists it by name, without a picture. Names are as lucide.dev/icons lists them, such as "newspaper".',
        collection: 'pages',
        path: ['badge'],
      },
    ]);
  });

  it('says to install lucide, once, when there’s no icon set', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [collection(z.object({ a: icon(['leaf']), b: icon(['rocket']) }))],
    });
    expect(manifest.icons).toBeUndefined();
    expect(manifest.diagnostics.map((d) => [d.code, d.message])).toEqual([
      [
        'icons-unavailable',
        'Icon fields need the lucide package: run "npm install lucide". Until then the studio lists their icons by name, without pictures.',
      ],
    ]);
  });

  it('has no icons when no field offers one, whatever the icon set holds', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [collection(z.object({ kind: z.enum(['leaf', 'rocket']) }))],
      icons,
    });
    expect(manifest).not.toHaveProperty('icons');
  });
});

describe('buildManifest: editor tabs', () => {
  it('keeps the tabs vesper.config.ts declares, and places fields on them', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [
        {
          name: 'blog',
          loader: { kind: 'glob', base: './src/content/blog', pattern: '**/*.md', customId: false },
          schema: z.object({
            title: z.string(),
            seoTitle: z.string().optional().meta({ placement: 'seo' }),
            ogImage: z.string().optional(),
            note: z.string().optional().meta({ placement: 'nowhere' }),
          }),
        },
      ] as ManifestInput['collections'],
      config: {
        collections: {
          blog: { tabs: { seo: 'SEO', details: 'Ignored' }, placement: { ogImage: 'seo' } },
        },
      },
    });
    const blog = manifest.collections[0];
    expect(blog?.presentation.tabs).toEqual([{ id: 'seo', label: 'SEO' }]);
    expect(blog?.fields?.map((f) => [f.path[0], f.placement])).toEqual([
      ['title', undefined],
      ['seoTitle', 'seo'],
      ['ogImage', 'seo'],
      ['note', undefined],
    ]);
    expect(manifest.diagnostics.map((d) => d.code)).toContain('unknown-tab');
  });
});

describe('buildManifest: the SEO tab', () => {
  const build = async (config: ManifestInput['config']) =>
    buildManifest({
      site: { srcDir: 'src' },
      collections: [
        {
          name: 'blog',
          loader: { kind: 'glob', base: './src/content/blog', pattern: '**/*.md', customId: false },
          schema: z.object({
            title: z.string(),
            seo: z
              .object({ title: z.string().optional(), noindex: z.boolean().default(false) })
              .meta({ widget: 'seo', placement: 'seo' }),
          }),
        },
      ] as ManifestInput['collections'],
      config,
    });

  it('comes with the field, with nothing to declare', async () => {
    const manifest = await build({});
    expect(manifest.diagnostics).toEqual([]);
    expect(manifest.collections[0]?.presentation.tabs).toEqual([{ id: 'seo', label: 'SEO' }]);
    expect(manifest.collections[0]?.fields?.[1]).toMatchObject({ widget: 'seo', placement: 'seo' });
  });

  it('keeps the site’s own name and place for it, and goes when the field is placed elsewhere', async () => {
    const own = await build({
      collections: { blog: { tabs: { seo: 'Search engines', more: 'More' } } },
    });
    expect(own.collections[0]?.presentation.tabs).toEqual([
      { id: 'seo', label: 'Search engines' },
      { id: 'more', label: 'More' },
    ]);
    const moved = await build({ collections: { blog: { placement: { seo: 'details' } } } });
    expect(moved.collections[0]?.presentation.tabs).toBeUndefined();
  });

  it('carries the site’s name for titles, and nothing when there’s none', async () => {
    expect((await build({ seo: { siteName: ' City Library ' } })).site.seo).toEqual({
      siteName: 'City Library',
    });
    expect((await build({ seo: { separator: ' · ' } })).site.seo).toBeUndefined();
  });
});

describe('buildManifest: hide from site search', () => {
  const pages = (schema: z.ZodType) => ({
    name: 'pages',
    loader: { kind: 'glob', base: './src/content/pages', pattern: '**/*.md', customId: false },
    schema,
  });
  const hide = z
    .boolean()
    .default(false)
    .meta({ label: 'Hide from site search', search: 'hide', placement: 'details' });

  it('names the switch for searched collections with pages', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [
        pages(z.object({ title: z.string(), hidden: hide })),
      ] as ManifestInput['collections'],
      config: { collections: { pages: { url: '/:id' } } },
    });
    expect(manifest.collections[0]?.presentation.searchHidden).toEqual(['hidden']);
    expect(manifest.collections[0]?.fields?.[1]).toMatchObject({ search: 'hide', default: false });
  });

  it('has none without a URL, with search: false, or without the field', async () => {
    const build = async (schema: z.ZodType, config: object) =>
      (
        await buildManifest({
          site: { srcDir: 'src' },
          collections: [pages(schema)] as ManifestInput['collections'],
          config: { collections: { pages: config } },
        })
      ).collections[0]?.presentation.searchHidden;
    expect(await build(z.object({ hidden: hide }), {})).toBeUndefined();
    expect(await build(z.object({ hidden: hide }), { url: '/:id', search: false })).toBeUndefined();
    expect(await build(z.object({ title: z.string() }), { url: '/:id' })).toBeUndefined();
    expect(
      await build(z.object({ seo: z.object({ noindex: z.boolean() }) }), { url: '/:id' }),
    ).toEqual(['seo', 'noindex']);
  });
});

describe('buildManifest: Markdoc attribute hints (spec §6.5.1)', () => {
  it('resolves a hint’s widget against the attribute’s type, as for a schema field', async () => {
    const manifest = await buildManifest({
      site: { srcDir: 'src' },
      collections: [],
      markdoc: {
        config: {
          tags: {
            badge: { attributes: { color: { type: String }, place: { type: Object } } },
          },
        },
        options: {},
      },
      config: {
        markdoc: {
          tags: { badge: { attributes: { color: { widget: 'color' }, place: { widget: 'geo' } } } },
        },
      },
    });
    // A Markdoc Object attribute has no fields of its own, so geo can't edit it.
    expect(manifest.markdoc?.tags[0]?.fields.map((f) => [f.path[0], f.kind, f.widget])).toEqual([
      ['color', 'string', 'color'],
      ['place', 'unknown', 'raw'],
    ]);
    expect(manifest.diagnostics.map((d) => [d.code, d.collection])).toEqual([
      ['widget-rejected', 'markdoc:badge'],
    ]);
  });
});

describe('listSort', () => {
  const events = {
    name: 'events',
    loader: { kind: 'glob', base: './src/content/events', pattern: '**/*.md', customId: false },
    schema: z.object({ title: z.string(), summary: z.string(), startsAt: z.coerce.date() }),
  };
  const sorted = async (config: ManifestInput['config']) =>
    buildManifest({
      site: { srcDir: 'src' },
      collections: [events] as ManifestInput['collections'],
      config,
    });

  it('keeps a sort by title or a list field, ascending unless it says otherwise', async () => {
    const byTitle = await sorted({ collections: { events: { listSort: { field: 'title' } } } });
    expect(byTitle.collections[0]?.presentation.listSort).toEqual({
      field: 'title',
      direction: 'ascending',
    });
    expect(byTitle.diagnostics.filter((d) => d.code === 'list-sort')).toEqual([]);
    const byDate = await sorted({
      collections: {
        events: {
          listFields: ['startsAt'],
          listSort: { field: 'startsAt', direction: 'descending' },
        },
      },
    });
    expect(byDate.collections[0]?.presentation.listSort).toEqual({
      field: 'startsAt',
      direction: 'descending',
    });
  });

  it('warns and ignores a field that isn’t listed', async () => {
    const manifest = await sorted({
      collections: { events: { listSort: { field: 'summary', direction: 'descending' } } },
    });
    expect(manifest.collections[0]?.presentation.listSort).toBeUndefined();
    expect(manifest.diagnostics.find((d) => d.code === 'list-sort')?.message).toContain(
      "isn't one of this collection's listFields",
    );
  });
});

describe('fields that choose a form', () => {
  const section = z.discriminatedUnion('type', [
    z.object({ type: z.literal('form'), form: z.string().meta({ widget: 'form' }) }),
  ]);
  const site = (forms: ManifestInput['forms']): ManifestInput => ({
    site: { srcDir: 'src' },
    collections: [
      {
        name: 'pages',
        loader: { kind: 'glob', base: 'src/content/pages', pattern: '**/*.mdoc', customId: false },
        schema: z.object({ blocks: z.array(section) }),
      },
    ],
    config: {
      mdx: {
        components: { Form: { props: z.object({ name: z.string().meta({ widget: 'form' }) }) } },
      },
    },
    markdoc: {
      config: {
        tags: {
          form: {
            selfClosing: true,
            attributes: { name: { type: String, required: true, vesper: { kind: 'form' } } },
          },
        },
      },
      options: {},
    },
    ...(forms ? { forms } : {}),
  });
  const contact = {
    name: 'contact',
    schema: z.object({ email: z.email() }),
    options: { title: 'Contact us' },
  };

  it('offers the site’s forms by title, in a section, a Markdoc tag and an MDX prop', async () => {
    const manifest = await buildManifest(
      site([contact, { name: 'cards', schema: z.object({ name: z.string() }) }]),
    );
    const choice = {
      kind: 'enum',
      widget: 'radio',
      required: true,
      constraints: { options: [{ value: 'contact', label: 'Contact us' }, { value: 'cards' }] },
    };
    const blocks = manifest.collections[0]?.fields?.[0];
    expect(blocks?.children?.[0]?.variants?.[0]?.children.at(-1)).toMatchObject(choice);
    expect(manifest.mdx?.components[0]?.fields?.[0]).toMatchObject(choice);
    const tag = manifest.markdoc?.tags[0];
    expect(tag?.fields[0]).toMatchObject({ ...choice, label: 'Which form' });
    expect(tag).toMatchObject({
      summary: 'name',
      attributes: [{ name: 'name', matches: { values: ['contact', 'cards'] } }],
    });
    expect(manifest.diagnostics).toEqual([]);
  });

  it('is a text field, with a warning, on a site with no forms', async () => {
    const manifest = await buildManifest(site(undefined));
    const tag = manifest.markdoc?.tags[0];
    expect(tag?.fields[0]).toMatchObject({ kind: 'string', widget: 'text' });
    expect(tag?.attributes[0]).not.toHaveProperty('matches');
    expect(manifest.diagnostics.map((d) => [d.level, d.code])).toEqual([
      ['warning', 'no-forms'],
      ['warning', 'no-forms'],
      ['warning', 'no-forms'],
    ]);
  });
});
