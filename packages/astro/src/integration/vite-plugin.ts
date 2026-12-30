import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  DEFAULT_URL_SETTINGS,
  folderKey,
  hasDraftField,
  readDataFile,
  resolveTimeZone,
  siteRatios,
} from '@vespercms/core';
import type { Connect, Plugin, ViteDevServer } from 'vite';
import { newPreviewStore, preview } from '../runtime/preview-marks.ts';
import { focalCss } from '../images/focal-css.ts';
import { createDevApi } from './dev-api.ts';
import { markPlan, type MarkPlan } from './mark-plan.ts';
import { formsFolder } from '../node/load-site.ts';
import type { StaticRoutes } from '@vespercms/core';
import type { SiteModel } from '../node/manifest.ts';
import type { HelperData } from '../runtime/helpers.ts';
import type { ScheduleData } from '../runtime/schedule.ts';
import type { SiteModelCache } from './site-model.ts';

/*
 * The studio's virtual modules and the local-mode dev API.
 *
 * - `virtual:vesper/studio` is the /admin page's script in `astro dev`: it
 *   mounts the precompiled studio in local mode with the manifest and the
 *   widgets. A deployed site has no /admin (Phase 4.6).
 * - `virtual:vesper/manifest` is the site's manifest (spec §6.2).
 * - `virtual:vesper/widgets` maps custom widget names to their lazy
 *   `component` imports from vesper.config.ts (spec §6.3.3). They're bundled
 *   by the site's own Vite.
 * - `virtual:vesper/page` gives the page its title.
 * - `virtual:vesper/preview-overlay` is the script a page in the studio's
 *   preview runs (spec §6.12).
 * - `virtual:vesper/images` gives `<Img>` the site's aspect ratios (spec §6.6.3),
 *   and the focal points' stylesheet where the site's policy refuses inline styles.
 * - `virtual:vesper/seo` gives `<Seo>` the site's name for titles.
 */

export type StudioPluginOptions = {
  root: string;
  /** Astro's srcDir, relative to the root. */
  srcDir: string;
  cache: SiteModelCache;
  /** Absolute paths of content.config, vesper.config and forms.config, where they exist. */
  configFiles: string[];
  vesperConfig: string | undefined;
  /** Mount point of the dev API, e.g. `/_vesper/api/`. */
  apiBase: string;
  siteName: string;
  siteUrl: string;
  /** `dev` records which entries each page reads (spec §6.10); builds re-export astro:content as is. */
  command: 'dev' | 'build' | 'preview' | 'sync';
  /** Resolved `@vespercms/admin` and its stylesheet: dist/ when installed, src/ in this workspace. */
  adminEntry: string;
  adminCss: string;
  /** True in this workspace, where @vespercms/admin resolves to its TypeScript source. */
  studioFromSource: boolean;
  /** The site's static routes, for the dev API's collision checks. */
  routes?: () => StaticRoutes;
  /** The `vesper:content` helpers' runtime (runtime/helpers): TypeScript here, JavaScript once built. */
  helpersEntry: string;
  /** The scheduled loaders' runtime (runtime/schedule), likewise. */
  scheduleEntry: string;
  /** The preview's runtimes (runtime/preview-*), likewise: `astro dev` only. */
  previewEntry: string;
  previewBodyEntry: string;
  overlayEntry: string;
  /**
   * The hosted studio's origin when this dev server is the cloud's copy of
   * the site for its preview (spec §6.12), otherwise null: local mode.
   */
  hostedStudio: string | null;
  /** Whether Astro writes the site a content security policy (`security.csp`). */
  csp: boolean;
  /** The build's one instant (spec §6.17), which filters scheduled collections. */
  instant: Date;
};

/** @vespercms/core's runtime packages, which the browser loads through the studio. */
const CORE_DEPENDENCIES = [
  '@markdoc/markdoc',
  'github-slugger',
  'js-yaml',
  'jsonc-parser',
  'mdast-util-from-markdown',
  'mdast-util-gfm',
  'mdast-util-mdx',
  'micromark-extension-gfm',
  'micromark-extension-mdxjs',
  'picomatch/posix.js',
  'yaml',
];

const STUDIO = 'virtual:vesper/studio';
const MANIFEST = 'virtual:vesper/manifest';
const WIDGETS = 'virtual:vesper/widgets';
const PAGE = 'virtual:vesper/page';
const IMAGES = 'virtual:vesper/images';
/** The focal points' rules, for a site whose pages may have no inline styles (images/focal-css.ts). */
const FOCAL_CSS = 'virtual:vesper/focal.css';
const SEO = 'virtual:vesper/seo';
const OVERLAY = 'virtual:vesper/preview-overlay';
const FORMS = 'virtual:vesper/forms';
const CONTENT = 'vesper:content';
/** Told to the studio when a form's file changes, so it reads the site's forms again once it can. */
const FORMS_EVENT = 'vesper:forms-changed';
const IDS = new Set([STUDIO, MANIFEST, WIDGETS, PAGE, IMAGES, FOCAL_CSS, SEO, OVERLAY, CONTENT]);

const toPosix = (path: string) => path.split('\\').join('/');

export function studioPlugin(options: StudioPluginOptions): Plugin {
  const watched = new Set(options.configFiles.map((file) => toPosix(resolve(file))));

  return {
    name: 'vesper:studio',
    config() {
      // The studio is imported from a virtual module, so Vite's dependency
      // scan can't see its packages and would re-optimize (and reload the
      // page) on the first visit to /admin. Name them up front. The `>`
      // form finds packages that are only installed under @vespercms/admin.
      return {
        optimizeDeps: {
          include: [
            'react',
            'react/jsx-runtime',
            // Custom widgets compile with React's development runtime in dev
            // (widget-jsx.ts). Found late, it was bundled with a second
            // React, and the widget's hooks failed (wcpl.net's gap 10).
            'react/jsx-dev-runtime',
            'react-dom/client',
            // Declared MDX components' props schemas reach the studio through vesper.config.ts.
            'astro/zod',
            'vespercms > @vespercms/admin > react-aria-components',
            // The geo field's map, loaded on demand.
            'vespercms > @vespercms/admin > maplibre-gl',
            // The body editor, and SVG sanitizing for uploads.
            ...[
              '@tiptap/core',
              '@tiptap/pm/model',
              '@tiptap/pm/state',
              '@tiptap/react',
              '@tiptap/starter-kit',
              '@tiptap/markdown',
              '@tiptap/extension-image',
              'dompurify',
            ].map((dep) => `vespercms > @vespercms/admin > ${dep}`),
            ...(options.studioFromSource
              ? // This workspace: the studio is TSX compiled in dev mode, and
                // @vespercms/core is linked source, so its own packages are named.
                [
                  'react/jsx-dev-runtime',
                  ...CORE_DEPENDENCIES.map((dep) => `vespercms > @vespercms/core > ${dep}`),
                ]
              : [
                  'vespercms > @vespercms/admin > @vespercms/core',
                  // What vesper.config.ts imports, which reaches the studio with a
                  // custom widget or a url function. Found late, they reloaded the
                  // studio, and what wasn't saved was lost (wcpl.net's trial).
                  'vespercms/config',
                  'vespercms/fields',
                ]),
          ],
        },
      };
    },
    resolveId(id) {
      return IDS.has(id) ? `\0${id}` : null;
    },
    async load(id) {
      if (id === `\0${CONTENT}`) {
        const model = await options.cache.get();
        const schedules = Object.fromEntries(
          model.manifest.collections.flatMap((c) =>
            c.presentation.schedule ? [[c.name, c.presentation.schedule]] : [],
          ),
        );
        // Drafts are left out of the build as entries outside their window are.
        const drafts = model.manifest.collections.filter(hasDraftField).map((c) => c.name);
        return contentModule({
          dev: options.command === 'dev',
          helpers: toPosix(options.helpersEntry),
          preview: {
            marks: toPosix(options.previewEntry),
            body: toPosix(options.previewBodyEntry),
            plans: Object.fromEntries(
              model.manifest.collections.map((c) => [c.name, markPlan(c.fields)]),
            ),
          },
          data: {
            ...helperData(model, options.root),
            ...(options.command === 'dev' ? {} : { instant: options.instant.toISOString() }),
          },
          schedule:
            Object.keys(schedules).length > 0 || drafts.length > 0
              ? {
                  entry: toPosix(options.scheduleEntry),
                  data: { instant: options.instant.toISOString(), schedules, drafts },
                  zone: resolveTimeZone(model.manifest.site.timeZone).zone,
                }
              : undefined,
          vesperConfig:
            options.vesperConfig && Object.keys(model.urlFunctions ?? {}).length > 0
              ? toPosix(options.vesperConfig)
              : undefined,
        });
      }
      if (!id.startsWith('\0virtual:vesper/')) return null;
      const name = id.slice(1);
      if (name === MANIFEST) {
        const { manifest } = await options.cache.get();
        return `export default ${JSON.stringify(manifest)};`;
      }
      if (name === WIDGETS) {
        if (!options.vesperConfig) {
          return [
            'export const widgets = {};',
            'export const loadMdxProps = () => Promise.resolve({});',
            'export const loadUrlFunctions = () => Promise.resolve({});',
            'export const loadListDates = () => Promise.resolve({});',
          ].join('\n');
        }
        const { widgetNames } = await options.cache.get();
        return [
          // vesper.config.ts loads on first use: when a field's custom widget
          // renders, or when an MDX body needs its components' props schemas
          // (spec §6.5.2), so it and Zod stay out of /admin's first load.
          `const load = () => import(${JSON.stringify(toPosix(options.vesperConfig))}).then((module) => module.default ?? {});`,
          'export const widgets = {',
          ...widgetNames.map(
            (widget) =>
              `  ${JSON.stringify(widget)}: () => load().then((config) => config.widgets[${JSON.stringify(widget)}].component()),`,
          ),
          '};',
          'export const loadMdxProps = () => load().then((config) => Object.fromEntries(',
          '  Object.entries(config.mdx?.components ?? {}).flatMap(([name, component]) =>',
          '    component?.props ? [[name, component.props]] : []),',
          '));',
          // Function-form URL patterns, for moves and links in GitHub mode (spec §6.15.1).
          'export const loadUrlFunctions = () => load().then((config) => Object.fromEntries(',
          '  Object.entries(config.collections ?? {}).flatMap(([name, collection]) =>',
          "    typeof collection?.url === 'function' ? [[name, collection.url]] : []),",
          '));',
          // What works out an entry's next date, for the lists that show one.
          'export const loadListDates = () => load().then((config) => Object.fromEntries(',
          '  Object.entries(config.collections ?? {}).flatMap(([name, collection]) =>',
          "    typeof collection?.listDate?.next === 'function' ? [[name, collection.listDate.next]] : []),",
          '));',
        ].join('\n');
      }
      if (name === IMAGES) {
        const { manifest } = await options.cache.get();
        return [
          ...(options.csp ? [`import '${FOCAL_CSS}';`] : []),
          `export const ratios = ${JSON.stringify(manifest.site.images?.ratios ?? siteRatios())};`,
          `export const csp = ${String(options.csp)};`,
        ].join('\n');
      }
      if (name === FOCAL_CSS) return focalCss();
      if (name === SEO) {
        const { manifest } = await options.cache.get();
        return `export const seo = ${JSON.stringify(manifest.site.seo ?? {})};`;
      }
      if (name === PAGE) {
        return [
          `export const siteName = ${JSON.stringify(options.siteName)};`,
          `export const adminUrl = ${JSON.stringify(`${options.siteUrl}admin/`)};`,
          `export const studioOrigin = ${JSON.stringify(options.hostedStudio)};`,
          `export const overlayUrl = ${JSON.stringify(`${options.siteUrl}@id/${OVERLAY}`)};`,
        ].join('\n');
      }
      if (name === OVERLAY) return `import ${JSON.stringify(toPosix(options.overlayEntry))};`;
      if (name === STUDIO) {
        // /admin is astro dev's only (Phase 4.6): local mode, always.
        return [
          `import { createLocalApi, mountStudio } from ${JSON.stringify(toPosix(options.adminEntry))};`,
          `import ${JSON.stringify(toPosix(options.adminCss))};`,
          `import manifest from '${MANIFEST}';`,
          `import { widgets, loadMdxProps, loadUrlFunctions, loadListDates } from '${WIDGETS}';`,
          "const element = document.getElementById('vesper-studio');",
          'if (element) {',
          '  mountStudio(element, {',
          '    manifest,',
          '    widgets,',
          '    loadMdxProps,',
          `    api: createLocalApi(${JSON.stringify(options.apiBase)}),`,
          `    siteName: ${JSON.stringify(options.siteName)},`,
          `    siteUrl: ${JSON.stringify(options.siteUrl)},`,
          '    github: null,',
          '    cloud: null,',
          '    routes: [],',
          '    preview: true,',
          '    loadUrlFunctions,',
          '    loadListDates,',
          '  });',
          '}',
          // Astro reloads every open page when a content file changes (a
          // full-reload with path '*', or with no path at all for Markdoc
          // entries, and no triggeredBy). The studio made that change
          // itself, and a reload would throw away its state, so it steps
          // out of the way: Vite's client reads the payload after this
          // listener and only reloads for a .html path matching the page.
          // Code changes carry triggeredBy and still reload.
          'if (import.meta.hot) {',
          "  import.meta.hot.on('vite:beforeFullReload', (payload) => {",
          "    if ((payload.path === '*' || payload.path === undefined) && !payload.triggeredBy) payload.path = '/__vesper_studio_stays__.html';",
          '  });',
          `  import.meta.hot.on('${FORMS_EVENT}', () => window.dispatchEvent(new Event('${FORMS_EVENT}')));`,
          '}',
        ].join('\n');
      }
      return null;
    },
    configureServer(server) {
      server.middlewares.use(
        previewRequests(server, `${options.siteUrl}admin`, options.hostedStudio !== null),
      );
      // The dev API writes files for whoever can reach it. That's this machine's
      // user in local mode; the cloud's copy is changed only by the cloud.
      if (!options.hostedStudio) {
        server.middlewares.use(
          createDevApi({
            root: options.root,
            base: options.apiBase,
            model: () => options.cache.get(),
            formsModel: () => options.cache.beforeForms(),
            ...(options.routes ? { routes: options.routes } : {}),
          }),
        );
      }
      const onChange = (file: string) => {
        if (!watched.has(toPosix(resolve(file)))) return;
        options.cache.reset();
        reloadStudio(server);
      };
      server.watcher.on('change', onChange);
      server.watcher.on('add', onChange);
      server.watcher.on('unlink', onChange);
      // Page order lives in _order.yaml files, which aren't entries: the helpers
      // embed them, so a change reloads the site's pages (not the studio).
      const onOrder = (file: string) => {
        if (!toPosix(file).endsWith('/_order.yaml')) return;
        for (const environment of Object.values(server.environments)) {
          const module = environment.moduleGraph.getModuleById(`\0${CONTENT}`);
          if (module) environment.moduleGraph.invalidateModule(module);
        }
        server.environments.client.hot.send({ type: 'full-reload', path: '*' });
      };
      server.watcher.on('change', onOrder);
      server.watcher.on('add', onOrder);
      server.watcher.on('unlink', onOrder);
      // A form made in the studio: the site's pages draw it afresh. The studio itself stays,
      // since it made the change, and reloads as someone leaves its Forms screen (App.tsx).
      const forms = toPosix(resolve(options.root, formsFolder(options.srcDir)));
      const onForm = (file: string) => {
        const path = toPosix(resolve(file));
        if (!path.startsWith(`${forms}/`) || !path.endsWith('.yaml')) return;
        options.cache.resetForms();
        for (const environment of Object.values(server.environments)) {
          for (const id of [FORMS, MANIFEST]) {
            const module = environment.moduleGraph.getModuleById(`\0${id}`);
            if (module) environment.moduleGraph.invalidateModule(module);
          }
        }
        server.environments.client.hot.send({ type: 'full-reload', path: '*' });
        server.environments.client.hot.send({ type: 'custom', event: FORMS_EVENT });
      };
      server.watcher.on('change', onForm);
      server.watcher.on('add', onForm);
      server.watcher.on('unlink', onForm);
    },
  };
}

/** A schema changed: the studio's manifest is stale, so reload any open /admin. */
function reloadStudio(server: ViteDevServer): void {
  const client = server.environments.client;
  const module = client.moduleGraph.getModuleById(`\0${MANIFEST}`);
  if (module) client.moduleGraph.invalidateModule(module);
  // triggeredBy marks a real reload, which the studio page doesn't skip.
  client.hot.send({ type: 'full-reload', path: '*', triggeredBy: 'vesper:manifest' });
}

/**
 * Marks the requests that draw a page for the studio's preview: the ones a
 * browser makes for a frame on this same site, or, for a hosted preview,
 * for any frame: only its studio can frame it. The page is told through the
 * async context, because Astro hides a request's headers and query from a
 * prerendered page, which most pages are.
 */
function previewRequests(
  server: ViteDevServer,
  admin: string,
  hosted: boolean,
): Connect.NextHandleFunction {
  // Pages drawn in this process find the store opened below. Any other
  // runtime (Cloudflare's adapter draws them in workerd) opens its own.
  preview.opened = true;
  return (request, _response, next) => {
    const framed =
      request.headers['sec-fetch-dest'] === 'iframe' &&
      (hosted || request.headers['sec-fetch-site'] === 'same-origin') &&
      !(request.url ?? '').startsWith(admin);
    if (!framed) {
      next();
      return;
    }
    const run = () => {
      preview.storage.run(newPreviewStore(), () => {
        next();
      });
    };
    if (preview.active) {
      run();
      return;
    }
    // The first preview: entries are wrapped from here on, so what Astro kept
    // from getStaticPaths before, unwrapped, has to be read again.
    preview.active = true;
    for (const [name, environment] of Object.entries(server.environments)) {
      if (name !== 'client') environment.hot.send('astro:content-changed', {});
    }
    setImmediate(run);
  };
}

/**
 * `vesper:content` (spec §6.11): Astro's own `astro:content`, re-exported.
 * In dev, the loaders also note each entry a page reads, for the toolbar's
 * "Edit this page": `shown` for `render()` and `getEntry()`, `listed` for
 * `getCollection()` and `getEntries()` (which `getStaticPaths` calls for
 * every page of a route). In builds nothing is recorded: the loaders leave
 * out scheduled entries outside their window at the build's instant (spec
 * §6.17), and a site with no scheduled collection gets a plain re-export.
 *
 * In dev, for the studio's preview, entries' text and bodies are also marked
 * with where they came from (runtime/preview-marks.ts).
 */
function contentModule(options: {
  dev: boolean;
  helpers: string;
  /** The preview's runtimes, and what each collection's text fields are. */
  preview: { marks: string; body: string; plans: Record<string, MarkPlan> };
  data: HelperData;
  schedule: { entry: string; data: ScheduleData; zone: string } | undefined;
  vesperConfig: string | undefined;
}): string {
  const helpers = [
    `import { createHelpers } from ${JSON.stringify(options.helpers)};`,
    ...(options.vesperConfig
      ? [
          `import vesperConfig from ${JSON.stringify(options.vesperConfig)};`,
          "const urlFunctions = Object.fromEntries(Object.entries(vesperConfig?.collections ?? {}).flatMap(([name, c]) => typeof c?.url === 'function' ? [[name, c.url]] : []));",
        ]
      : ['const urlFunctions = {};']),
    `const helpers = createHelpers(${JSON.stringify(options.data)}, (name) => getCollection(name), urlFunctions, (name, id) => getEntry(name, id)${options.dev ? ', withoutMarks' : ''});`,
    'export const getTree = helpers.getTree;',
    'export const getChildren = helpers.getChildren;',
    'export const getBreadcrumbs = helpers.getBreadcrumbs;',
    'export const getUrl = helpers.getUrl;',
    'export const getSingleton = helpers.getSingleton;',
    'export const getBuildTime = helpers.getBuildTime;',
  ];
  if (!options.dev && options.schedule) {
    return [
      "import * as content from 'astro:content';",
      "export * from 'astro:content';",
      `import { scheduledLoaders } from ${JSON.stringify(options.schedule.entry)};`,
      `const loaders = scheduledLoaders(content, ${JSON.stringify(options.schedule.data)});`,
      'export const getCollection = loaders.getCollection;',
      'export const getEntry = loaders.getEntry;',
      'export const getEntries = loaders.getEntries;',
      ...helpers,
    ].join('\n');
  }
  if (!options.dev) {
    return [
      "import { getCollection, getEntry } from 'astro:content';",
      "export * from 'astro:content';",
      ...helpers,
    ].join('\n');
  }
  // Scheduled entries and drafts stay in dev, marked with what their schedule says now (spec §6.17).
  const schedule = options.schedule
    ? [
        `import { scheduleNote } from ${JSON.stringify(options.schedule.entry)};`,
        `const schedules = ${JSON.stringify({ schedules: options.schedule.data.schedules, drafts: options.schedule.data.drafts, zone: options.schedule.zone })};`,
      ]
    : ['const scheduleNote = () => ({});', 'const schedules = null;'];
  return [
    "import * as content from 'astro:content';",
    "export * from 'astro:content';",
    ...schedule,
    `import { markEntry, withoutMarks } from ${JSON.stringify(options.preview.marks)};`,
    `import { markBody } from ${JSON.stringify(options.preview.body)};`,
    `const plans = ${JSON.stringify(options.preview.plans)};`,
    'const marked = (entry) => (entry ? markEntry(entry, plans) : entry);',
    "const store = () => globalThis[Symbol.for('vesper.pageEntries')]?.getStore();",
    'function note(entry, kind) {',
    '  const entries = store();',
    "  if (!entries || !entry || typeof entry.collection !== 'string' || typeof entry.id !== 'string') return entry;",
    '  const data = entry.data ?? {};',
    "  const title = withoutMarks(() => [data.title, data.name, data.label].find((t) => typeof t === 'string' && t.trim() !== ''));",
    "  const key = entry.collection + '/' + entry.id;",
    "  const shown = kind === 'shown' || entries.get(key)?.kind === 'shown';",
    "  entries.set(key, { collection: entry.collection, id: entry.id, kind: shown ? 'shown' : 'listed', ...(title ? { title } : {}), ...scheduleNote(entry, schedules) });",
    '  return entry;',
    '}',
    "export async function getEntry(...args) { return marked(note(await content.getEntry(...args), 'shown')); }",
    "export async function getEntries(...args) { const list = await content.getEntries(...args); list.forEach((e) => note(e, 'listed')); return list.map(marked); }",
    "export async function getCollection(...args) { const list = await content.getCollection(...args); list.forEach((e) => note(e, 'listed')); return list.map(marked); }",
    "export async function render(entry, ...rest) { note(entry, 'shown'); return markBody(entry, await content.render(entry, ...rest)); }",
    ...helpers,
  ].join('\n');
}

const TITLE_KEYS = ['title', 'name', 'label', 'heading'];

/**
 * What the helpers need, as JSON: the URL settings, and for each collection
 * its pattern, where to read a title, and its parsed `_order.yaml` files.
 */
export function helperData(model: SiteModel, root: string): HelperData {
  const { manifest } = model;
  const settings = manifest.site.urls ?? {
    ...DEFAULT_URL_SETTINGS,
    ...(manifest.site.timeZone ? { timeZone: manifest.site.timeZone } : {}),
  };
  const collections: HelperData['collections'] = {};
  for (const collection of manifest.collections) {
    const fieldKeys = (collection.fields ?? [])
      .filter((f) => f.path.length === 1 && f.kind === 'string')
      .map((f) => String(f.path[0]))
      .filter((key) => TITLE_KEYS.includes(key));
    const titleKeys = [
      ...new Set([
        ...fieldKeys,
        'title',
        'name',
        ...(collection.presentation.listFields ?? []).slice(0, 1),
      ]),
    ];
    collections[collection.name] = {
      ...(typeof collection.presentation.url === 'string'
        ? { url: collection.presentation.url }
        : {}),
      titleKeys,
      orders:
        collection.source.loader === 'glob' ? orderFiles(join(root, collection.source.base)) : {},
      ...(collection.presentation.singleton ? { singleton: true } : {}),
    };
  }
  return { settings, collections };
}

/** Every `_order.yaml` under a folder, parsed, keyed by its folder's path in the tree. */
function orderFiles(base: string): Record<string, string[]> {
  const found: Record<string, string[]> = {};
  if (!existsSync(base)) return found;
  const visit = (dir: string, relative: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIPPED.has(entry.name))
          visit(join(dir, entry.name), relative ? `${relative}/${entry.name}` : entry.name);
      } else if (entry.name === '_order.yaml') {
        const read = readDataFile(new Uint8Array(readFileSync(join(dir, entry.name))), 'yaml');
        if (read.status === 'editable' && Array.isArray(read.value)) {
          found[folderKey(relative)] = read.value.filter((v): v is string => typeof v === 'string');
        }
      }
    }
  };
  visit(base, '');
  return found;
}

const SKIPPED = new Set(['node_modules', '.git', 'dist', '.astro', '.vesper']);
