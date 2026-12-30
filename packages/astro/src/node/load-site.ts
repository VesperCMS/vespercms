import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  IMAGE_MARKER,
  VESPER_META_KEY,
  type CollectionInput,
  type Diagnostic,
  type IconNode,
  type IconSet,
  patternExtensions,
  readDataFile,
  type LoaderInfo,
  type ManifestInput,
  type MarkdocConfigLike,
} from '@vespercms/core';
import type { Plugin, ViteDevServer } from 'vite';
import {
  configOf,
  envModule,
  envPlugin,
  envValues,
  type AstroSetup,
  type EnvFields,
} from './astro-setup.ts';
import { checkConfig, type VesperConfig } from '../config/index.ts';

/*
 * Reads a site's own config files (content.config.ts, vesper.config.ts,
 * forms.config.ts) with the site's own Vite, in an isolated server, so it
 * can introspect them without running Astro.
 *
 * Two modules are shimmed, and both only add information:
 * - `astro:content` re-exports Astro's real defineCollection, reference()
 *   and z from astro/content/runtime and astro/zod. Runtime-only functions
 *   (getCollection, render…) throw if a config calls them.
 * - `astro/loaders` wraps the real glob() and file(), so Astro's own option
 *   checks still run, and records their options for the manifest.
 *
 * `@astrojs/starlight/loaders` is stood in for too: its loaders are glob()
 * over a fixed folder, made only when Astro runs them, so what they'd load is
 * recorded here instead (DECISIONS.md, "Starlight's docs are edited like any
 * glob() collection").
 *
 * What Astro's own Vite gives a content config is given here too: the site's
 * aliases, `import.meta.env` from its .env files, and `astro:env`
 * (astro-setup.ts).
 *
 * Schema functions are called with an image() that marks the field, because
 * Astro's own image() is an unmarked string transform. Any other astro:*
 * module makes the config fail to load, and every collection is then listed
 * read-only with that message. Nothing crashes.
 */

export const LOADER_MARK = Symbol.for('vesper.loader');

type MarkedLoader = {
  name?: string;
  [LOADER_MARK]?:
    | { kind: 'glob'; options: GlobOptions }
    | { kind: 'file'; fileName: string; options?: { parser?: unknown } }
    | { kind: 'starlight'; folder: 'docs' | 'i18n'; options?: { generateId?: unknown } };
};
type GlobOptions = { pattern: string | string[]; base?: string | URL; generateId?: unknown };
type CollectionConfigObject = { loader?: unknown; schema?: unknown; type?: string };

const CONTENT_CONFIG_NAMES = [
  'content.config.ts',
  'content.config.mts',
  'content.config.js',
  'content.config.mjs',
];
const FORMS_CONFIG_NAMES = [
  'forms.config.ts',
  'forms.config.mts',
  'forms.config.js',
  'forms.config.mjs',
];
const ROOT_CONFIG_EXTENSIONS = ['ts', 'mts', 'js', 'mjs'];
const MARKDOC_CONFIG_NAMES = [
  'markdoc.config.js',
  'markdoc.config.mjs',
  'markdoc.config.mts',
  'markdoc.config.ts',
];

export type LoadSiteOptions = {
  /** The site root (where astro.config lives). */
  root: string;
  /** Astro's srcDir, relative to root. Defaults to `src`. */
  srcDir?: string;
  /** Astro's URL settings (base, trailingSlash, build.format, site), when loaded inside Astro. */
  urls?: NonNullable<ManifestInput['site']['urls']>;
  /**
   * What astro.config gives the site's own code, when loaded inside Astro.
   * Without it (the CLI), astro.config is read first for it.
   */
  astro?: AstroSetup;
};

export type LoadedSite = Omit<ManifestInput, 'generator'> & { root: string };

/** The config files Vesper reads, as absolute paths. Missing files are left out. */
export function siteConfigFiles(
  root: string,
  srcDir = 'src',
): {
  contentConfig?: string;
  vesperConfig?: string;
  formsConfig?: string;
  markdocConfig?: string;
} {
  const contentConfig = CONTENT_CONFIG_NAMES.map((name) => join(root, srcDir, name)).find((path) =>
    existsSync(path),
  );
  const vesperConfig = findRootFile(root, 'vesper.config');
  const formsConfig = FORMS_CONFIG_NAMES.map((name) => join(root, srcDir, name)).find((path) =>
    existsSync(path),
  );
  // The same names, in the same order, as @astrojs/markdoc looks for.
  const markdocConfig = MARKDOC_CONFIG_NAMES.map((name) => join(root, name)).find((path) =>
    existsSync(path),
  );
  return {
    ...(contentConfig ? { contentConfig } : {}),
    ...(vesperConfig ? { vesperConfig } : {}),
    ...(formsConfig ? { formsConfig } : {}),
    ...(markdocConfig ? { markdocConfig } : {}),
  };
}

/** astro.config, which Vesper reads only for @astrojs/markdoc's options and `deploy init`'s few settings. */
function astroConfigFile(root: string): string | undefined {
  return ['mjs', 'js', 'ts', 'mts', 'cjs', 'cts']
    .map((ext) => join(root, `astro.config.${ext}`))
    .find((path) => existsSync(path));
}

/** Loads a site's configs and returns what `buildManifest` needs. Never throws for config problems; it reports them. */
export async function loadSite(options: LoadSiteOptions): Promise<LoadedSite> {
  const root = resolve(options.root);
  const srcDir = options.srcDir ?? 'src';
  const diagnostics: Diagnostic[] = [];
  const {
    contentConfig: contentConfigPath,
    vesperConfig: vesperConfigPath,
    formsConfig: formsConfigPath,
    markdocConfig: markdocConfigPath,
  } = siteConfigFiles(root, srcDir);

  const server = await createIsolatedServer(root, options.astro ?? (await readAstroSetup(root)));
  try {
    const astroZod = (await server.ssrLoadModule('astro/zod')) as {
      z: { string: () => { meta: (m: object) => unknown } };
    };
    const markedImage = () => astroZod.z.string().meta({ [VESPER_META_KEY]: IMAGE_MARKER });

    let collections: CollectionInput[] = [];
    if (!contentConfigPath) {
      diagnostics.push({
        level: 'warning',
        code: 'no-content-config',
        message: `No content config found in ${srcDir}/.`,
      });
    } else {
      collections = await loadCollections(
        server,
        root,
        contentConfigPath,
        srcDir,
        markedImage,
        diagnostics,
      );
    }

    let config: VesperConfig | undefined;
    if (vesperConfigPath) {
      try {
        const module = (await server.ssrLoadModule(vesperConfigPath)) as { default?: unknown };
        for (const problem of checkConfig(module.default)) {
          diagnostics.push({
            level: problem.level,
            code: 'vesper-config',
            message: problem.message,
          });
        }
        if (typeof module.default === 'object' && module.default !== null) config = module.default;
      } catch (error) {
        diagnostics.push({
          level: 'error',
          code: 'vesper-config',
          message: `vesper.config could not be loaded: ${messageOf(error)}`,
        });
      }
    }

    let forms: ManifestInput['forms'] = [];
    if (formsConfigPath) {
      try {
        const module = (await server.ssrLoadModule(formsConfigPath)) as {
          forms?: Record<string, unknown>;
        };
        forms = Object.entries(module.forms ?? {}).map(([name, definition]) => {
          const { schema, ...rest } = (definition ?? {}) as { schema?: unknown };
          return { name, schema, options: rest };
        });
      } catch (error) {
        diagnostics.push({
          level: 'error',
          code: 'forms-config',
          message: `forms.config could not be loaded: ${messageOf(error)}`,
        });
      }
    }

    const icons = await loadIconSet(server);

    const usesMarkdoc = collections.some(
      (c) => c.loader.kind === 'glob' && patternExtensions(c.loader.pattern).includes('mdoc'),
    );
    const markdoc =
      markdocConfigPath || usesMarkdoc
        ? await loadMarkdoc(server, root, markdocConfigPath, diagnostics)
        : undefined;

    return {
      root,
      site: {
        srcDir,
        ...(contentConfigPath ? { contentConfig: toPosix(relative(root, contentConfigPath)) } : {}),
        ...(options.urls ? { urls: options.urls } : {}),
        formsFolder: formsFolder(srcDir),
      },
      collections,
      ...(config
        ? {
            config: {
              ...(config.collections ? { collections: config.collections } : {}),
              ...(config.widgets ? { widgets: config.widgets } : {}),
              ...(config.timeZone ? { timeZone: config.timeZone } : {}),
              ...(config.rebuildEvery !== undefined ? { rebuildEvery: config.rebuildEvery } : {}),
              ...(config.markdoc ? { markdoc: config.markdoc } : {}),
              ...(config.mdx ? { mdx: config.mdx } : {}),
              ...(config.redirects ? { redirects: config.redirects } : {}),
              ...(config.images ? { images: config.images } : {}),
              ...(config.seo ? { seo: config.seo } : {}),
              ...(config.a11y ? { a11y: config.a11y } : {}),
            },
          }
        : {}),
      ...(markdoc ? { markdoc } : {}),
      ...(icons ? { icons } : {}),
      forms,
      formFiles: readFormFiles(root, srcDir),
      diagnostics,
    };
  } finally {
    await server.close();
  }
}

/** Where forms made in the studio are kept, relative to the site root. */
export const formsFolder = (srcDir: string): string => `${toPosix(srcDir)}/forms`;

/** The forms made in the studio, a YAML file each. */
function readFormFiles(root: string, srcDir: string): NonNullable<ManifestInput['formFiles']> {
  const folder = formsFolder(srcDir);
  const full = join(root, folder);
  if (!existsSync(full)) return [];
  return readdirSync(full, { withFileTypes: true })
    .filter((file) => file.isFile() && file.name.endsWith('.yaml'))
    .map((file) => file.name)
    .sort()
    .map((file) => {
      const form = { name: file.slice(0, -'.yaml'.length), path: `${folder}/${file}` };
      try {
        const data = readDataFile(new Uint8Array(readFileSync(join(full, file))), 'yaml');
        // One the studio can't edit in place (it has aliases, say) still builds.
        return data.status === 'editable' || typeof data.value === 'object'
          ? { ...form, value: data.value }
          : { ...form, problem: data.message };
      } catch (error) {
        return { ...form, problem: messageOf(error) };
      }
    });
}

export type SiteSettings = {
  /** `site`, `base` and `outDir` as astro.config writes them. */
  site?: string;
  base?: string;
  outDir?: string;
  /** Why astro.config couldn't be read on its own, when it couldn't. */
  problem?: string;
  /** vesper.config.ts's `timeZone`, for a nightly build and a daily check. */
  timeZone?: string;
  /** Why vesper.config.ts couldn't be read on its own, when it couldn't. */
  vesperProblem?: string;
};

/**
 * The few settings `vesper deploy init` needs: where the live site is and
 * where the build goes, from astro.config, and the site's time zone, from
 * vesper.config.ts. Read as written, without Astro's defaults, through the
 * same isolated Vite as the site's other configs.
 */
export async function loadSiteSettings(siteRoot: string): Promise<SiteSettings> {
  const root = resolve(siteRoot);
  const path = astroConfigFile(root);
  const { vesperConfig } = siteConfigFiles(root);
  if (!path && !vesperConfig) return {};
  let server: ViteDevServer;
  try {
    server = await createIsolatedServer(root);
  } catch (error) {
    return { problem: messageOf(error) };
  }
  try {
    return {
      ...(path ? await astroSettings(server, path) : {}),
      ...(vesperConfig ? await vesperSettings(server, vesperConfig) : {}),
    };
  } finally {
    await server.close();
  }
}

/**
 * The site's aliases, env schema and env folder, from astro.config, for the
 * CLI. It takes a server of its own, since a server's aliases are fixed when
 * it starts. A config that can't be read on its own gives none, as before.
 */
async function readAstroSetup(root: string): Promise<AstroSetup> {
  const path = astroConfigFile(root);
  if (!path) return {};
  try {
    const server = await createIsolatedServer(root);
    try {
      const module = (await server.ssrLoadModule(path)) as { default?: unknown };
      return configOf(module.default, 'production');
    } finally {
      await server.close();
    }
  } catch {
    return {};
  }
}

async function astroSettings(server: ViteDevServer, path: string): Promise<SiteSettings> {
  try {
    const module = (await server.ssrLoadModule(path)) as { default?: unknown };
    const config = (
      typeof module.default === 'object' && module.default !== null ? module.default : {}
    ) as { site?: unknown; base?: unknown; outDir?: unknown };
    const outDir =
      config.outDir instanceof URL
        ? fileURLToPath(config.outDir)
        : typeof config.outDir === 'string'
          ? config.outDir
          : undefined;
    return {
      ...(typeof config.site === 'string' ? { site: config.site } : {}),
      ...(typeof config.base === 'string' ? { base: config.base } : {}),
      ...(outDir !== undefined ? { outDir } : {}),
    };
  } catch (error) {
    return { problem: messageOf(error) };
  }
}

async function vesperSettings(server: ViteDevServer, path: string): Promise<SiteSettings> {
  try {
    const module = (await server.ssrLoadModule(path)) as { default?: unknown };
    const config = (
      typeof module.default === 'object' && module.default !== null ? module.default : {}
    ) as { timeZone?: unknown };
    if (config.timeZone === undefined) return {};
    if (typeof config.timeZone === 'string') {
      // Throws for a name the runtime doesn't know, as checkConfig's own test does.
      new Intl.DateTimeFormat('en', { timeZone: config.timeZone });
      return { timeZone: config.timeZone };
    }
    throw new Error('its timeZone isn’t a time zone name');
  } catch (error) {
    return { vesperProblem: messageOf(error) };
  }
}

/**
 * A lookup into the site's own `lucide`, an optional peer (DECISIONS.md, "A
 * collection's icon is named in vesper.config.ts"): the manifest takes from
 * it only the drawings of the icons the site names, and warns about names it
 * lacks. Undefined when `lucide` isn't installed; the manifest then says to
 * install it wherever an icon was wanted. It's loaded whether or not the site
 * names an icon, because only the manifest's walk of the schemas finds the
 * names icon fields offer; it's one file, which Node reads in about 40ms.
 */
async function loadIconSet(server: ViteDevServer): Promise<IconSet | undefined> {
  let icons: unknown;
  try {
    ({ icons } = (await server.ssrLoadModule('lucide')) as { icons?: unknown });
  } catch {
    return undefined;
  }
  if (typeof icons !== 'object' || icons === null) return undefined;
  const set = icons as Record<string, unknown>;
  return (name) => {
    const key = pascalCase(name);
    // Own keys only: a name such as "constructor" mustn't reach Object.prototype.
    const node = Object.hasOwn(set, key) ? set[key] : undefined;
    return isIconNode(node) ? node : undefined;
  };
}

/** "calendar-days" → "CalendarDays", as lucide names its exports. */
function pascalCase(name: string): string {
  return name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function isIconNode(value: unknown): value is IconNode {
  return (
    Array.isArray(value) &&
    value.every(
      (part) =>
        Array.isArray(part) &&
        typeof part[0] === 'string' &&
        typeof part[1] === 'object' &&
        part[1] !== null,
    )
  );
}

type MarkdocOptions = { allowHTML?: boolean; ignoreIndentation?: boolean };

/**
 * The site's Markdoc config, merged exactly as @astrojs/markdoc merges it
 * (its own `setupConfig`: heading ids, `extends`, the HTML tag), and the
 * integration's options, read from astro.config. Undefined when the site
 * doesn't use @astrojs/markdoc at all.
 */
async function loadMarkdoc(
  server: ViteDevServer,
  root: string,
  configPath: string | undefined,
  diagnostics: Diagnostic[],
): Promise<{ config: MarkdocConfigLike; options: MarkdocOptions } | undefined> {
  const options = await markdocOptions(server, root, diagnostics);
  if (options === null && !configPath) return undefined;

  let user: object = {};
  if (configPath) {
    try {
      const module = (await server.ssrLoadModule(configPath)) as { default?: unknown };
      if (typeof module.default === 'object' && module.default !== null) user = module.default;
    } catch (error) {
      diagnostics.push({
        level: 'error',
        code: 'markdoc-config',
        message: `${toPosix(relative(root, configPath))} could not be loaded: ${messageOf(error)}`,
      });
      return undefined;
    }
  }
  let config = user as MarkdocConfigLike;
  try {
    const runtimePath = createRequire(join(root, 'package.json')).resolve(
      '@astrojs/markdoc/runtime',
    );
    const runtime = (await import(pathToFileURL(runtimePath).href)) as {
      setupConfig: (config: object, options: MarkdocOptions) => Promise<MarkdocConfigLike>;
    };
    config = await runtime.setupConfig(user, options ?? {});
  } catch (error) {
    diagnostics.push({
      level: 'warning',
      code: 'markdoc-config',
      message: `Vesper couldn't merge the Markdoc config the way Astro does (${messageOf(error)}), so the studio's checks may differ from the build's.`,
    });
  }
  return { config, options: options ?? {} };
}

/**
 * @astrojs/markdoc's options, recorded by the wrapper when astro.config is
 * loaded; null when astro.config has no Markdoc integration. When
 * astro.config can't be read in isolation, Astro's defaults are assumed.
 */
async function markdocOptions(
  server: ViteDevServer,
  root: string,
  diagnostics: Diagnostic[],
): Promise<MarkdocOptions | null> {
  const path = astroConfigFile(root);
  if (!path) return null;
  let integrations: unknown;
  try {
    const module = (await server.ssrLoadModule(path)) as {
      default?: { integrations?: unknown };
    };
    integrations = module.default?.integrations;
  } catch (error) {
    diagnostics.push({
      level: 'info',
      code: 'markdoc-options',
      message: `Vesper couldn't read astro.config on its own (${messageOf(error)}), so it parses Markdoc with @astrojs/markdoc's default options.`,
    });
    return {};
  }
  const flat = Array.isArray(integrations) ? (integrations.flat(Infinity) as unknown[]) : [];
  for (const integration of flat) {
    if (typeof integration !== 'object' || integration === null) continue;
    const recorded = (integration as { [MARKDOC_OPTIONS]?: unknown })[MARKDOC_OPTIONS];
    if (typeof recorded === 'object' && recorded !== null) {
      const { allowHTML, ignoreIndentation } = recorded as MarkdocOptions;
      return {
        ...(allowHTML === true ? { allowHTML } : {}),
        ...(ignoreIndentation === true ? { ignoreIndentation } : {}),
      };
    }
  }
  return null;
}

async function loadCollections(
  server: ViteDevServer,
  root: string,
  configPath: string,
  srcDir: string,
  markedImage: () => unknown,
  diagnostics: Diagnostic[],
): Promise<CollectionInput[]> {
  let module: { collections?: Record<string, CollectionConfigObject> };
  try {
    module = (await server.ssrLoadModule(configPath)) as typeof module;
  } catch (error) {
    diagnostics.push({
      level: 'error',
      code: 'content-config',
      message: `${toPosix(relative(root, configPath))} could not be loaded: ${messageOf(error)}`,
    });
    return [];
  }

  const configured = Object.entries(module.collections ?? {});
  // Starlight takes .mdoc files too, but only where the site has Markdoc.
  const starlight = configured.some(([, { loader }]) => {
    const mark = loader ? (loader as MarkedLoader)[LOADER_MARK] : undefined;
    return mark?.kind === 'starlight';
  });
  const markdoc =
    starlight &&
    resolveFrom(createRequire(join(root, 'package.json')), '@astrojs/markdoc') !== undefined &&
    (await markdocOptions(server, root, [])) !== null;

  return configured.map(([name, collection]): CollectionInput => {
    const loader = loaderInfo(collection.loader, { root, srcDir, markdoc });
    let schema: unknown = collection.schema;
    if (typeof schema === 'function') {
      try {
        schema = (schema as (context: { image: () => unknown }) => unknown)({ image: markedImage });
      } catch (error) {
        return {
          name,
          loader,
          schema: null,
          error: `The schema function for "${name}" threw: ${messageOf(error)}`,
        };
      }
    }
    return { name, loader, schema: schema ?? null };
  });
}

/** Of the file types Starlight's docsLoader() takes, those Vesper edits: not `.mdown`, `.mkdn`, `.mkd` or `.mdwn`. */
const STARLIGHT_DOCS = ['md', 'mdx', 'markdown'];

/** Starlight's settings that most pages never touch. Its `docsSchema()` can't say so itself. */
const STARLIGHT_DETAILS = Object.fromEntries(
  [
    'sidebar',
    'template',
    'hero',
    'banner',
    'tableOfContents',
    'prev',
    'next',
    'lastUpdated',
    'editUrl',
    'pagefind',
    'draft',
    'head',
  ].map((key) => [key, 'details']),
);

type LoaderSite = { root: string; srcDir: string; markdoc: boolean };

function loaderInfo(loader: unknown, site: LoaderSite): LoaderInfo {
  const { root } = site;
  if (typeof loader !== 'object' || loader === null) return { kind: 'other' };
  const marked = loader as MarkedLoader;
  const mark = marked[LOADER_MARK];
  if (mark?.kind === 'glob') {
    const base = mark.options.base ?? '.';
    const basePath =
      base instanceof URL ? fileURLToPath(base) : isAbsolute(base) ? base : resolve(root, base);
    return {
      kind: 'glob',
      base: toPosix(relative(root, basePath)) || '.',
      pattern: mark.options.pattern,
      customId: typeof mark.options.generateId === 'function',
    };
  }
  if (mark?.kind === 'file') {
    return {
      kind: 'file',
      path: toPosix(mark.fileName).replace(/^\.\//, ''),
      customParser: typeof mark.options?.parser === 'function',
    };
  }
  if (mark?.kind === 'starlight') {
    const docs = mark.folder === 'docs';
    const extensions = docs
      ? [...STARLIGHT_DOCS, ...(site.markdoc ? ['mdoc'] : [])]
      : ['json', 'yml', 'yaml'];
    return {
      kind: 'glob',
      base: `${toPosix(site.srcDir)}/content/${mark.folder}`,
      pattern: `**/[^_]*.{${extensions.join(',')}}`,
      customId: typeof mark.options?.generateId === 'function',
      // Starlight's own route serves every page at its id.
      ...(docs ? { defaults: { url: '/:path', placement: STARLIGHT_DETAILS }, asides: true } : {}),
    };
  }
  return typeof marked.name === 'string' ? { kind: 'other', name: marked.name } : { kind: 'other' };
}

/** The site's own Vite, so Vesper never brings a second one (Vite 8 on Astro 7, Vite 7 on Astro 6). */
export async function importSiteVite(root: string): Promise<typeof import('vite')> {
  const fromSite = createRequire(join(root, 'package.json'));
  let vitePath: string;
  try {
    vitePath = fromSite.resolve('vite');
  } catch {
    const astroPackage = fromSite.resolve('astro/package.json');
    vitePath = createRequire(astroPackage).resolve('vite');
  }
  // createRequire resolves the CommonJS entry; the ESM build sits beside it.
  const esm = join(dirname(vitePath), 'index.js');
  return (await import(
    pathToFileURL(existsSync(esm) ? esm : vitePath).href
  )) as typeof import('vite');
}

async function createIsolatedServer(root: string, setup: AstroSetup = {}): Promise<ViteDevServer> {
  const vite = await importSiteVite(root);
  // Astro's real loaders, from the site's own Astro. Vite externalizes bare
  // `astro/*` imports in SSR before any plugin sees them, so the shim is
  // wired in with an alias rather than resolveId.
  const fromSite = createRequire(join(root, 'package.json'));
  const realLoaders = fromSite.resolve('astro/loaders');
  // @astrojs/markdoc keeps its options in a closure; a wrapper records them
  // when astro.config calls it, so Vesper parses Markdoc as Astro does.
  const realMarkdoc = resolveFrom(fromSite, '@astrojs/markdoc');
  const env = envValues(vite, root, setup);
  return vite.createServer({
    root,
    configFile: false,
    envDir: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: {
      tsconfigPaths: true,
      alias: [
        { find: /^astro\/loaders$/, replacement: LOADERS_SPECIFIER },
        { find: /^@astrojs\/starlight\/loaders$/, replacement: STARLIGHT_SPECIFIER },
        ...(realMarkdoc ? [{ find: /^@astrojs\/markdoc$/, replacement: MARKDOC_SPECIFIER }] : []),
        // The site's own come after Vesper's, which have to win.
        ...(setup.alias ?? []),
      ],
    },
    plugins: [
      vesperShims(realLoaders, realMarkdoc, { fields: setup.env ?? {}, values: env }),
      envPlugin(env),
      processConditions(vite),
    ],
  });
}

function resolveFrom(require: NodeJS.Require, specifier: string): string | undefined {
  try {
    return require.resolve(specifier);
  } catch {
    return undefined;
  }
}

/**
 * Custom export conditions the Node process runs with (`--conditions=x`, on
 * the command line or in NODE_OPTIONS), such as a monorepo that resolves
 * workspace packages to source. Astro's own Vite sees whatever the site's
 * config sets; this throwaway server has no config, so it follows the
 * process instead. With no custom conditions, it changes nothing.
 */
export function customConditions(
  execArgv: readonly string[],
  nodeOptions: string | undefined,
): string[] {
  const args = [...execArgv, ...(nodeOptions ?? '').split(/\s+/)].filter(Boolean);
  const found: string[] = [];
  args.forEach((arg, i) => {
    const inline = /^(?:--conditions|-C)=(.+)$/.exec(arg);
    if (inline?.[1]) found.push(inline[1]);
    else if ((arg === '--conditions' || arg === '-C') && args[i + 1])
      found.push(args[i + 1] as string);
  });
  return [...new Set(found)];
}

export function processConditions(vite: typeof import('vite')): Plugin {
  const extra = customConditions(process.execArgv, process.env.NODE_OPTIONS);
  return {
    name: 'vesper:process-conditions',
    configEnvironment(name, config) {
      if (extra.length === 0) return;
      const consumer = config.consumer ?? (name === 'client' ? 'client' : 'server');
      const base =
        config.resolve?.conditions ??
        (consumer === 'client' ? vite.defaultClientConditions : vite.defaultServerConditions);
      config.resolve = {
        ...config.resolve,
        conditions: [...extra, ...base.filter((c) => !extra.includes(c))],
        ...(consumer === 'server'
          ? {
              externalConditions: [
                ...extra,
                ...(config.resolve?.externalConditions ?? []).filter((c) => !extra.includes(c)),
              ],
            }
          : {}),
      };
    },
  };
}

const CONTENT_ID = '\0vesper:astro-content';
const LOADERS_SPECIFIER = 'virtual:vesper/astro-loaders';
const LOADERS_ID = '\0vesper:astro-loaders';
const STARLIGHT_SPECIFIER = 'virtual:vesper/starlight-loaders';
const STARLIGHT_ID = '\0vesper:starlight-loaders';
const MARKDOC_SPECIFIER = 'virtual:vesper/astro-markdoc';
const MARKDOC_ID = '\0vesper:astro-markdoc';
const UNAVAILABLE_PREFIX = '\0vesper:unavailable:';
/** Where the wrapped @astrojs/markdoc integration keeps the options it was called with. */
export const MARKDOC_OPTIONS = Symbol.for('vesper.markdocOptions');

/**
 * The `astro:content`, `astro/loaders` and `@astrojs/markdoc` shims described
 * at the top of this file. `realLoaders` and `realMarkdoc` are the absolute
 * paths of the site's own modules.
 */
export function vesperShims(
  realLoaders: string,
  realMarkdoc?: string,
  env: { fields: EnvFields; values: Record<string, string> } = { fields: {}, values: {} },
): Plugin {
  return {
    name: 'vesper:shims',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'astro:content') return CONTENT_ID;
      if (source === LOADERS_SPECIFIER) return LOADERS_ID;
      if (source === STARLIGHT_SPECIFIER) return STARLIGHT_ID;
      if (source === MARKDOC_SPECIFIER && realMarkdoc) return MARKDOC_ID;
      if (source === 'astro:env/server' || source === 'astro:env/client')
        return `\0vesper:${source}`;
      if (source.startsWith('astro:')) return `${UNAVAILABLE_PREFIX}${source}`;
      return null;
    },
    load(id) {
      if (id === CONTENT_ID) {
        return [
          "import { createReference } from 'astro/content/runtime';",
          "export { defineCollection, defineLiveCollection } from 'astro/content/runtime';",
          "export { z } from 'astro/zod';",
          'export const reference = createReference();',
          'const unavailable = (name) => () => {',
          "  throw new Error(`${name}() isn't available while Vesper reads your content config.`);",
          '};',
          ...[
            'getCollection',
            'getEntry',
            'getEntries',
            'render',
            'getLiveCollection',
            'getLiveEntry',
            'getEntryBySlug',
            'getDataEntryById',
          ].map((name) => `export const ${name} = unavailable('${name}');`),
        ].join('\n');
      }
      if (id === '\0vesper:astro:env/server') return envModule(env, 'server');
      if (id === '\0vesper:astro:env/client') return envModule(env, 'client');
      if (id === LOADERS_ID) {
        const real = JSON.stringify(toPosix(realLoaders));
        return [
          `import * as real from ${real};`,
          `export * from ${real};`,
          "const MARK = Symbol.for('vesper.loader');",
          "export function glob(options) { const loader = real.glob(options); loader[MARK] = { kind: 'glob', options }; return loader; }",
          "export function file(fileName, options) { const loader = real.file(fileName, options); loader[MARK] = { kind: 'file', fileName, options }; return loader; }",
        ].join('\n');
      }
      if (id === STARLIGHT_ID) {
        return [
          "const MARK = Symbol.for('vesper.loader');",
          "export const docsLoader = (options) => ({ name: 'starlight-docs-loader', [MARK]: { kind: 'starlight', folder: 'docs', options } });",
          "export const i18nLoader = () => ({ name: 'starlight-i18n-loader', [MARK]: { kind: 'starlight', folder: 'i18n' } });",
        ].join('\n');
      }
      if (id === MARKDOC_ID && realMarkdoc) {
        const real = JSON.stringify(toPosix(realMarkdoc));
        return [
          `import real from ${real};`,
          "const MARK = Symbol.for('vesper.markdocOptions');",
          'export default function markdoc(options) { const integration = real(options); integration[MARK] = options ?? {}; return integration; }',
        ].join('\n');
      }
      if (id.startsWith(UNAVAILABLE_PREFIX)) {
        const name = id.slice(UNAVAILABLE_PREFIX.length);
        return `throw new Error(${JSON.stringify(`${name} isn't available while Vesper reads your config. Move code that needs it out of content.config.ts.`)});`;
      }
      return null;
    },
  };
}

function findRootFile(root: string, base: string): string | undefined {
  return ROOT_CONFIG_EXTENSIONS.map((ext) => join(root, `${base}.${ext}`)).find((path) =>
    existsSync(path),
  );
}

const toPosix = (path: string) => path.split('\\').join('/');

function messageOf(error: unknown): string {
  return error instanceof Error ? (error.message.split('\n')[0] ?? error.message) : String(error);
}

/** This package's version, for the manifest's `generator`. */
export function packageVersion(): string {
  const manifest = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  ) as { version: string };
  return manifest.version;
}

/** What went wrong in a Vite build, in one line: the first error's own words, since the build's say only how many there were. */
export function buildProblem(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const [first] = (error as { errors?: unknown[] }).errors ?? [];
  const { message } = first instanceof Error ? first : error;
  const line = message.split('\n').find((text) => text.trim() !== '') ?? '';
  // It's quoted inside a sentence.
  return line.replace(/\.$/, '');
}
