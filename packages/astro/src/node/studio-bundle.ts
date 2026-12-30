import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { widgetJsxPlugin } from '../integration/widget-jsx.ts';
import { envPlugin, publicEnv, type AstroSetup } from './astro-setup.ts';
import { buildProblem, importSiteVite, processConditions } from './load-site.ts';

/*
 * The site's own studio code for the hosted studio (Phase 4.6): custom
 * widgets, function-form `url`s, `listDate` functions and MDX components' props schemas from
 * vesper.config.ts, as one ES module, `_vesper/studio.js`, with its lazy
 * chunks beside it. The hosted studio is the cloud's own build, so this
 * file carries no studio and no React: `react` and `react-dom` stay bare
 * imports, which the hosted studio's import map points at its own copy.
 * Two Reacts in one page would break every hook a widget calls.
 */

const ENTRY = '\0vesper:studio-entry';
/** Kept as bare imports for the hosted studio's import map. */
export const SHARED_MODULES = /^react(?:-dom)?(?:\/.*)?$/;

/** The module the entry builds, as text: what `virtual:vesper/widgets` gives `/admin`, standalone. */
export function studioEntry(vesperConfig: string, widgetNames: readonly string[]): string {
  return [
    // Names up front, so the studio knows which fields have a widget before loading any.
    `export const widgetNames = ${JSON.stringify(widgetNames)};`,
    // vesper.config.ts loads on first use, as at /admin, so Zod stays out of the first load.
    `const load = () => import(${JSON.stringify(vesperConfig)}).then((module) => module.default ?? {});`,
    'export const loadWidgets = () => load().then((config) => Object.fromEntries(',
    '  Object.entries(config.widgets ?? {}).map(([name, widget]) => [name, () => widget.component()]),',
    '));',
    'export const loadMdxProps = () => load().then((config) => Object.fromEntries(',
    '  Object.entries(config.mdx?.components ?? {}).flatMap(([name, component]) =>',
    '    component?.props ? [[name, component.props]] : []),',
    '));',
    'export const loadUrlFunctions = () => load().then((config) => Object.fromEntries(',
    '  Object.entries(config.collections ?? {}).flatMap(([name, collection]) =>',
    "    typeof collection?.url === 'function' ? [[name, collection.url]] : []),",
    '));',
    'export const loadListDates = () => load().then((config) => Object.fromEntries(',
    '  Object.entries(config.collections ?? {}).flatMap(([name, collection]) =>',
    "    typeof collection?.listDate?.next === 'function' ? [[name, collection.listDate.next]] : []),",
    '));',
  ].join('\n');
}

function entryPlugin(vesperConfig: string, widgetNames: readonly string[]): Plugin {
  return {
    name: 'vesper:studio-entry',
    enforce: 'pre',
    resolveId: (source) => (source === ENTRY ? source : null),
    load: (id) => (id === ENTRY ? studioEntry(vesperConfig, widgetNames) : null),
  };
}

/**
 * Builds `outFile` (and `studio-*.js` chunks beside it) from `vesper.config.ts`.
 * Like the schema bundle, a failure is reported, never thrown: the site's
 * own build goes on, and the hosted studio works without the site's code.
 */
export async function buildStudioBundle(options: {
  root: string;
  vesperConfig: string;
  /** The custom widgets vesper.config.ts registers (the site model's `widgetNames`). */
  widgetNames: readonly string[];
  outFile: string;
  /** What astro.config gives the config. Only its public values reach this file, which anyone can read. */
  astro?: AstroSetup;
}): Promise<{ ok: true; bytes: number } | { ok: false; reason: string }> {
  try {
    const setup = options.astro ?? {};
    const vite = await importSiteVite(options.root);
    const outDir = dirname(options.outFile);
    const name = options.outFile.slice(outDir.length + 1);
    await vite.build({
      root: options.root,
      configFile: false,
      envDir: false,
      logLevel: 'silent',
      publicDir: false,
      resolve: {
        tsconfigPaths: true,
        // React stays the hosted studio's, whatever the site points it at.
        alias: (setup.alias ?? []).filter(({ find }) =>
          typeof find === 'string' ? !SHARED_MODULES.test(find) : !find.test('react'),
        ),
      },
      plugins: [
        entryPlugin(options.vesperConfig, options.widgetNames),
        widgetJsxPlugin(options.vesperConfig),
        envPlugin(publicEnv(vite, options.root, setup)),
        processConditions(vite),
      ],
      build: {
        outDir,
        emptyOutDir: false,
        copyPublicDir: false,
        minify: true,
        target: 'es2022',
        reportCompressedSize: false,
        // Vite's preload helper resolves chunks from the page's base, and the
        // hosted studio's page isn't at _vesper/; the imports find them anyway.
        modulePreload: false,
        rollupOptions: {
          input: ENTRY,
          external: (id) => SHARED_MODULES.test(id),
          preserveEntrySignatures: 'strict',
          output: {
            format: 'es',
            entryFileNames: name,
            chunkFileNames: 'studio-[hash].js',
            assetFileNames: 'studio-[hash][extname]',
          },
        },
      },
    });
    const bytes = readdirSync(outDir)
      .filter((file) => file === name || file.startsWith('studio-'))
      .reduce((sum, file) => sum + statSync(join(outDir, file)).size, 0);
    return { ok: true, bytes };
  } catch (error) {
    return {
      ok: false,
      reason: buildProblem(error),
    };
  }
}
