import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { humanize, type CloudStudioSettings } from '@vespercms/core';
import type { AstroIntegration } from 'astro';
import type { PluginOption } from 'vite';
import { withCropStep } from '../images/register.ts';
import { checkBuild, REPORT_PATH, summaryLine, type A11yBuildOptions } from './a11y.ts';
import { cloudSettings, type CloudOptions } from '../node/cloud.ts';
import { siteConfigFiles } from '../node/load-site.ts';
import { configOf, type AstroSetup } from '../node/astro-setup.ts';
import { buildSchemaBundle, type GitHubOptions } from '../node/github.ts';
import { writeManifest } from '../node/manifest.ts';
import { reactProblem, reactVersionFrom } from './react-check.ts';
import { indexSearch, openSearchXml, type SearchOptions } from './search.ts';
import { formsPlugin } from './forms-plugin.ts';
import { searchPlugin } from './search-plugin.ts';
import { buildRedirects, urlSettings, writeHostRules, type BuildRedirects } from './redirects.ts';
import { SCHEDULE_PATH, buildInstant, unfilteredPages, writeSchedule } from './schedule.ts';
import {
  onDemandPages,
  staticRoutesFromFiles,
  staticRoutesOf,
  type ResolvedRoute,
} from './routes.ts';
import { checkSite, withRoutes } from './site-check.ts';
import { formatUrl } from '@vespercms/core';
import { SiteModelCache } from './site-model.ts';
import { studioPlugin } from './vite-plugin.ts';
import { widgetJsxPlugin } from './widget-jsx.ts';
import { buildStudioBundle } from '../node/studio-bundle.ts';

export type VesperOptions = {
  studio?: {
    /**
     * @deprecated Does nothing. The built site has no `/admin`: editors use
     * the site's hosted studio, and `/admin` exists only in `astro dev`
     * (Phase 4.6).
     */
    deploy?: boolean;
  };
  /** The site's name in the studio. Defaults to the host of Astro's `site`, then the package name. */
  siteName?: string;
  /**
   * The crop step (spec §6.6.5). When the site uses Astro's own Sharp image
   * service, Vesper wraps it to cut each image's stored crop before Astro
   * resizes it. `false` leaves Astro's service alone: `<Img>` then uses
   * Astro's own server crop for each ratio, with the focal point as
   * `object-position`, and manual crops aren't applied.
   */
  imageService?: boolean;
  /**
   * Accessibility checks at build (spec §6.18, layer 2), off unless
   * they're turned on with `true` or an object. After each build, every page is checked with axe-core's structure rules (no colour or
   * layout) and the issues, traced to the entries that produced them, go to
   * `.vesper/a11y-report.json`, never into `dist/`. `failBuildOn: 'error'`
   * (or `'warning'`) fails the build when there's an issue at that level;
   * by default the build never fails.
   */
  a11y?: boolean | A11yBuildOptions;
  /**
   * Site search (spec §6.19, D23). When a page of the site's own uses
   * `<Search>`, every build indexes the site with Pagefind into
   * `_vesper/search/`: plain files that work on any host. With none, the build
   * writes no index and leaves out the injected `/search` page.
   * `filters` and `sort` name each collection's fields
   * (`{ blog: ['tags'] }`), `exclude` leaves pages out by URL
   * (`['/tags/**']`). `false` turns search off.
   */
  search?: false | SearchOptions;
  /**
   * @deprecated Does nothing. GitHub mode is in the site's hosted studio,
   * through Vesper's own GitHub App, and needs no relay (Phase 4.6).
   */
  github?: GitHubOptions;
  /**
   * The site's project in the cloud (spec §6.9), for what runs on the site's
   * own pages: `<Form>` posts there. Editors don't need it: they use the
   * site's hosted studio. `true` reads the project ID from `VESPER_PROJECT`.
   * The cloud's addresses are Vesper's own unless `VESPER_CLOUD_APP` and
   * `VESPER_CLOUD_API` say otherwise.
   */
  cloud?: CloudOptions | boolean;
};

/** A file in ../runtime: TypeScript in this workspace, JavaScript once built. */
function runtimeFile(name: string): URL {
  const extension = import.meta.url.endsWith('.ts') ? '.ts' : '.js';
  return new URL(`../runtime/${name}${extension}`, import.meta.url);
}

/** A crescent, for the evening star. The toolbar names the app in text. */
const TOOLBAR_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M12.5 2.5a7.5 7.5 0 1 0 5 13.1A6 6 0 0 1 12.5 2.5Z"/></svg>';

/** The studio page, shipped beside src/ and dist/ so both resolve it the same way. */
const ADMIN_PAGE = new URL('../../pages/admin.astro', import.meta.url);
/** The /search page, injected unless the site has its own (spec §6.19). */
const SEARCH_PAGE = new URL('../../pages/search.astro', import.meta.url);

/** VESPER_PREVIEW_STUDIO as an origin, or null: the one page allowed to talk to a hosted preview. */
export function previewStudio(value: string | undefined): string | null {
  if (!value) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !/^https?:$/.test(url.protocol)) {
    throw new Error(`VESPER_PREVIEW_STUDIO must be the studio’s address, not “${value}”.`);
  }
  return url.origin;
}

/**
 * The Vesper integration (spec §6.1). Zero config:
 *
 * ```js
 * import vesper from 'vespercms';
 * export default defineConfig({ integrations: [vesper()] });
 * ```
 */
export default function vesper(options: VesperOptions = {}): AstroIntegration {
  let cache: SiteModelCache | undefined;
  let root = '';
  let cacheDir = '';
  let srcDir = 'src';
  let command: 'dev' | 'build' | 'preview' | 'sync' = 'dev';
  /** Astro's resolved routes, once known (spec §6.15.1). */
  let resolved: ResolvedRoute[] | null = null;
  /** The build's cleaned redirects, written as host rules when the build is done. */
  let redirects: BuildRedirects | null = null;
  const logged = new Set<string>();
  let siteName = 'Your site';
  /** Whether /search is Vesper's page, because the site has none of its own. */
  let searchInjected = false;
  /** Whether a page drawn on request has a <Search>, which no built page would show. */
  let searchOnDemand = false;
  /** The cloud's settings for built sites, or null: `<Form>` posts there. */
  let cloud: CloudStudioSettings | null = null;
  let contentConfig: string | undefined;
  let vesperConfig: string | undefined;
  /** What astro.config gives the site's own configs: aliases and environment variables. */
  let setup: AstroSetup = {};
  /** The studio's origin when this `astro dev` is the cloud's copy of the site for its preview. */
  let hostedStudio: string | null = null;
  /** The build's one instant (spec §6.17): every scheduled check in the build uses it. */
  let instant = new Date();
  const staticRoutes = () =>
    resolved ? staticRoutesOf(resolved, root) : staticRoutesFromFiles(root, srcDir);

  return {
    name: 'vespercms',
    hooks: {
      'astro:config:setup': async ({
        config,
        command: astroCommand,
        injectRoute,
        updateConfig,
        addWatchFile,
        addMiddleware,
        addDevToolbarApp,
        logger,
      }) => {
        root = fileURLToPath(config.root);
        cacheDir = fileURLToPath(config.cacheDir);
        srcDir = relative(root, fileURLToPath(config.srcDir)).split(sep).join('/') || 'src';
        command = astroCommand;
        hostedStudio = command === 'dev' ? previewStudio(process.env.VESPER_PREVIEW_STUDIO) : null;
        instant = buildInstant(process.env.VESPER_BUILD_TIME);
        if (command === 'build' && process.env.VESPER_BUILD_TIME) {
          logger.info(`Building the site as of ${instant.toISOString()} (VESPER_BUILD_TIME).`);
        }
        const files = siteConfigFiles(root, srcDir);
        contentConfig = files.contentConfig;
        vesperConfig = files.vesperConfig;
        // The built site has no /admin (Phase 4.6): say so to a config that
        // still asks for one, once, where builds are read.
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- read only to warn
        if (command === 'build' && options.github) {
          logger.warn(
            'vesper({ github }) does nothing now: GitHub mode is in the site’s hosted studio, and the relay can be taken down. Remove the option.',
          );
        }
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- read only to warn
        if (command === 'build' && options.studio?.deploy !== undefined) {
          logger.warn(
            'vesper({ studio: { deploy } }) does nothing now: the built site has no /admin, and editors use the site’s hosted studio. Remove the option.',
          );
        }
        if (options.cloud && command === 'build') {
          const found = cloudSettings(options.cloud);
          if ('problem' in found) logger.warn(found.problem);
          else cloud = found.settings;
        }
        setup = configOf(config, command === 'dev' ? 'development' : 'production');
        cache = new SiteModelCache(
          {
            root,
            srcDir,
            astro: setup,
            urls: {
              base: config.base,
              trailingSlash: config.trailingSlash,
              buildFormat: config.build.format,
              ...(config.site ? { site: config.site } : {}),
            },
          },
          logger,
        );

        const base = config.base.endsWith('/') ? config.base : `${config.base}/`;
        siteName = options.siteName ?? siteNameOf(config.site, root);
        // Local mode, on this machine. A deployed site is edited in its hosted
        // studio (Phase 4.6), so the build has no /admin.
        // Nor has the cloud's running copy of the site: its editor is the hosted studio.
        if (command === 'dev' && !hostedStudio) {
          injectRoute({ pattern: '/admin', entrypoint: ADMIN_PAGE, prerender: true });
        }
        searchInjected =
          options.search !== false && !staticRoutesFromFiles(root, srcDir).has('/search');
        if (searchInjected) {
          injectRoute({ pattern: '/search', entrypoint: SEARCH_PAGE, prerender: true });
        }
        if (command === 'dev') {
          // "Edit this page": which entries each page reads (spec §6.10). Dev only.
          addMiddleware({ order: 'pre', entrypoint: runtimeFile('page-entries') });
          addDevToolbarApp({
            id: 'vesper',
            name: 'Vesper',
            icon: TOOLBAR_ICON,
            entrypoint: runtimeFile('toolbar-app'),
          });
        }
        // The toolbar is a developer's, and would sit over the page an editor is looking at.
        if (hostedStudio) updateConfig({ devToolbar: { enabled: false } });
        // Widgets come from vesper.config.ts, so a change to it restarts the dev server.
        if (files.vesperConfig) addWatchFile(files.vesperConfig);

        const adminEntry = fileURLToPath(import.meta.resolve('@vespercms/admin'));
        // The studio runs on the React its own package resolves, which is the site's.
        if (command === 'dev') {
          const problem = reactProblem(reactVersionFrom(adminEntry));
          if (problem) throw new Error(problem);
        }
        const adminCss = fileURLToPath(import.meta.resolve('@vespercms/admin/studio.css'));
        const studioFromSource = adminCss.endsWith(`${sep}src${sep}studio.css`);
        const plugins: PluginOption[] = [
          widgetJsxPlugin(files.vesperConfig),
          searchPlugin({
            cache,
            search: options.search || {},
            settings: {
              base: config.base,
              trailingSlash: config.trailingSlash,
              buildFormat: config.build.format,
              ...(config.site ? { site: config.site } : {}),
            },
            siteName,
            dist: fileURLToPath(config.outDir),
            sitemap: config.integrations.some((i) => i.name === '@astrojs/sitemap'),
            dev: command === 'dev' && options.search !== false,
            onDemandUse: () => {
              searchOnDemand = true;
            },
          }),
          formsPlugin({
            cache,
            base,
            root,
            dev: command === 'dev',
            cloud: () => cloud,
          }),
          studioPlugin({
            srcDir,
            root,
            cache,
            configFiles: Object.values(files),
            vesperConfig: files.vesperConfig,
            apiBase: `${base}_vesper/api/`,
            routes: staticRoutes,
            helpersEntry: fileURLToPath(runtimeFile('helpers')),
            scheduleEntry: fileURLToPath(runtimeFile('schedule')),
            previewEntry: fileURLToPath(runtimeFile('preview-marks')),
            previewBodyEntry: fileURLToPath(runtimeFile('preview-body')),
            overlayEntry: fileURLToPath(runtimeFile('preview-overlay')),
            hostedStudio,
            csp: Boolean(config.security.csp),
            instant,
            siteName,
            siteUrl: base,
            command,
            adminEntry,
            adminCss,
            studioFromSource,
          }),
        ];
        // In this workspace the studio's stylesheet is its Tailwind source,
        // compiled on the fly. Installed from npm it's precompiled CSS
        // (dist/studio.css) and this never runs.
        if (studioFromSource) {
          const { default: tailwindcss } = await import('@tailwindcss/vite');
          plugins.push(tailwindcss());
        }
        updateConfig({ vite: { plugins } });

        const images = options.imageService === false ? null : withCropStep(config.image.service);
        if (images) {
          updateConfig({ image: { service: images } });
          // A visible config change (spec §6.6.5): say so where builds are read.
          if (command === 'build') {
            logger.info(
              'Crops from fields.image() are cut by Vesper’s step around the site’s image service. vesper({ imageService: false }) turns it off.',
            );
          }
        }

        if (command === 'build') {
          // Redirects reach the built site through Astro (spec §6.15.5), cleaned
          // against every page the build will have. Routes aren't resolved yet,
          // so the static ones come from src/pages directly.
          redirects = await buildRedirects({
            root,
            model: await cache.get(),
            routes: staticRoutesFromFiles(root, srcDir),
            env: process.env,
            existing: config.redirects,
            at: instant,
            publicDir: fileURLToPath(config.publicDir),
          });
          for (const warning of redirects.warnings) logger.warn(warning.message);
          if (Object.keys(redirects.astro).length > 0) updateConfig({ redirects: redirects.astro });
        }
      },

      'astro:routes:resolved': async ({ routes, logger }) => {
        resolved = routes;
        if (!cache || (command !== 'build' && command !== 'dev')) return;
        const run = async () => {
          if (!cache) return;
          const check = await checkSite(await cache.get(), root, routes);
          for (const diagnostic of check.diagnostics) {
            // Hints (tree: true) are for the developer at work, not every build log.
            if (
              logged.has(diagnostic.message) ||
              (diagnostic.level === 'info' && command === 'build')
            )
              continue;
            logged.add(diagnostic.message);
            if (diagnostic.level === 'warning') logger.warn(diagnostic.message);
            else logger.info(diagnostic.message);
          }
          if (command === 'build') {
            await cache.update(async (model) => ({
              ...model,
              manifest: await withRoutes(model.manifest, check.routes),
            }));
          }
        };
        // In dev the check runs alongside startup rather than holding it up.
        if (command === 'build') await run();
        else
          run().catch((error: unknown) => {
            logger.debug(
              `Route check skipped: ${error instanceof Error ? error.message : String(error)}`,
            );
          });
      },

      'astro:config:done': ({ injectTypes }) => {
        injectTypes({
          filename: 'vesper.d.ts',
          content: VESPER_CONTENT_TYPES,
        });
      },

      'astro:build:done': async ({ dir, logger }) => {
        if (!cache) return;
        // How the cloud learns the schema without any secrets in the build (spec §6.2).
        const model = await cache.get();
        writeManifest(model.manifest, fileURLToPath(new URL('_vesper/manifest.json', dir)));
        logger.info('Wrote _vesper/manifest.json');
        if (model.manifest.forms.length > 0 && !cloud) {
          logger.warn(
            "Forms: this build has no cloud project, so each <Form> says it isn't connected yet. Set VESPER_PROJECT, or vesper({ cloud: { project: '…' } }), to the ID from the site's settings in the dashboard.",
          );
        }
        // When the site next changes, for the scheduled rebuild and the cloud (spec §6.17).
        const schedule = await writeSchedule({
          root,
          dist: fileURLToPath(dir),
          model,
          at: instant,
        });
        logger.info(
          `Wrote ${SCHEDULE_PATH}${schedule.next ? `: the site next changes at ${schedule.next.toISOString()}` : ''}`,
        );
        for (const warning of await unfilteredPages({
          root,
          dist: fileURLToPath(dir),
          model,
          settings: urlSettings(model),
          routes: staticRoutes,
          at: instant,
        }))
          logger.warn(warning);
        if (redirects && redirects.redirects.length > 0) {
          const written = writeHostRules(fileURLToPath(dir), redirects, urlSettings(model));
          logger.info(`Wrote ${written.join(', ')}`);
        }
        // Before the accessibility check, which then never reports on a /search
        // page that search leaves out.
        if (options.search !== false) {
          const settings = urlSettings(model);
          const dist = fileURLToPath(dir);
          const result = await indexSearch({
            root,
            dist,
            model,
            settings,
            routes: staticRoutes,
            search: options.search ?? {},
            injectedPage: searchInjected,
            onDemand: { pages: onDemandPages(resolved ?? []), useSearch: searchOnDemand },
            now: instant,
          });
          for (const line of result.info) logger.info(line);
          for (const line of result.warnings) logger.warn(line);
          if (result.built && settings.site) {
            writeFileSync(
              join(dist, 'opensearch.xml'),
              openSearchXml({
                siteName,
                site: settings.site,
                searchPage: formatUrl('/search', settings),
              }),
            );
            logger.info('Wrote opensearch.xml');
          }
        }
        if (!options.a11y) {
          // One from a build that did check would pass for this build's.
          rmSync(join(root, REPORT_PATH), { force: true });
        } else {
          const result = await checkBuild({
            root,
            dist: fileURLToPath(dir),
            model,
            settings: urlSettings(model),
            routes: staticRoutes,
            a11y: options.a11y === true ? {} : options.a11y,
            cacheDir,
          });
          if (result.written) logger.info(summaryLine(result));
          else logger.warn(summaryLine(result));
          // Thrown after the report is written, so the reasons are there to read.
          if (result.failed) throw new Error(result.failed);
        }
        // What the hosted studio needs from the site (Phase 4.6), written by
        // every build: the real schemas, and the site's own studio code.
        // Neither holds a secret, and either can fail without failing the site.
        const schemas = contentConfig
          ? await buildSchemaBundle({
              root,
              contentConfig,
              outFile: fileURLToPath(new URL('_vesper/schemas.js', dir)),
              astro: setup,
            })
          : null;
        const studioCode = vesperConfig
          ? await buildStudioBundle({
              root,
              vesperConfig,
              widgetNames: model.widgetNames,
              outFile: fileURLToPath(new URL('_vesper/studio.js', dir)),
              astro: setup,
            })
          : null;
        // The site's static routes, for the hosted studio's collision checks.
        writeFileSync(
          fileURLToPath(new URL('_vesper/routes.json', dir)),
          JSON.stringify([...staticRoutes()]),
        );
        if (studioCode && !studioCode.ok) {
          logger.warn(
            `vesper.config.ts couldn't be built for the hosted studio (${studioCode.reason}). Its custom widgets and url functions won't work there.`,
          );
        }
        if (schemas?.ok) {
          logger.info(
            `The hosted studio checks entries with your content schemas (_vesper/schemas.js, ${String(Math.round(schemas.bytes / 1024))} KB).`,
          );
        } else if (schemas) {
          logger.warn(
            `Your content schemas couldn't be built for the hosted studio (${schemas.reason}). It checks entries from the manifest instead, and the site's build is the last check.`,
          );
        }
      },
    },
  };
}

/** Types for `vesper:content`: astro:content, plus the site helpers (spec §6.15.7). */
const VESPER_CONTENT_TYPES = `declare module 'vesper:content' {
  export * from 'astro:content';
  import type { CollectionEntry, CollectionKey } from 'astro:content';
  /** A page in a collection's tree. Folders with no section page have no entry and no URL. */
  export type PageNode<C extends CollectionKey = CollectionKey> = {
    path: string;
    slug: string;
    title: string;
    id?: string;
    entry?: CollectionEntry<C>;
    url: string | null;
    depth: number;
    children: PageNode<C>[];
  };
  export type Crumb = { title: string; url: string | null; id?: string };
  /** A collection's pages, nested by folder and ordered by _order.yaml, the root page first. */
  export function getTree<C extends CollectionKey>(collection: C): Promise<PageNode<C>[]>;
  /** A page's children, in order. */
  export function getChildren<C extends CollectionKey>(
    collection: C,
    entry: CollectionEntry<C> | string,
  ): Promise<PageNode<C>[]>;
  /** The trail from the home page to the entry, both included. */
  export function getBreadcrumbs<C extends CollectionKey>(
    collection: C,
    entry: CollectionEntry<C> | string,
  ): Promise<Crumb[]>;
  /** The entry's URL from its collection's url pattern, or undefined for a collection without one. */
  export function getUrl(entry: { collection: string; id: string; data?: unknown }): string | undefined;
  /** A singleton collection's one entry, whatever its file is called. Throws for a collection that isn't one. */
  export function getSingleton<C extends CollectionKey>(collection: C): Promise<CollectionEntry<C> | undefined>;
  /** The time the page is built as: the build's one instant (VESPER_BUILD_TIME, or when the build started), which also decides which scheduled entries it keeps. The current time in astro dev. */
  export function getBuildTime(): Date;
}
/** Internal: the site's aspect ratios, for <Img> in vespercms/components. */
declare module 'virtual:vesper/images' {
  export const ratios: Record<string, number>;
  /** Whether the site has Astro's security.csp, which refuses inline styles. */
  export const csp: boolean;
}
/** Internal: the site's name for titles, for <Seo> in vespercms/components. */
declare module 'virtual:vesper/seo' {
  export const seo: { siteName?: string; separator?: string };
}
`;

function siteNameOf(site: string | undefined, root: string): string {
  if (site) {
    try {
      return new URL(site).hostname;
    } catch {
      // Not a URL; fall through.
    }
  }
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name?: unknown };
    if (typeof pkg.name === 'string' && pkg.name)
      return humanize(pkg.name.replace(/^@[^/]+\//, ''));
  } catch {
    // No package.json: use the default.
  }
  return 'Your site';
}
