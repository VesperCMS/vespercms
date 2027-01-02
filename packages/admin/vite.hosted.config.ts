import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { sourceConditionsPlugin } from '../../scripts/vite-source-conditions.mjs';

// The hosted studio's build (Phase 4.6), ready to serve at a studio host's
// /_studio/: the studio with every dependency bundled, and React's modules
// as entries of their own. A site's code (_vesper/studio.js) imports React
// by bare name, and the page's import map (core's hostedStudioPage) sends
// it to these entries, which share one React with the studio: two copies in
// one page would break every hook a widget calls. The names must match
// core's HOSTED_SHARED_MODULES; a test checks they do.
export const SHARED = {
  react: 'react',
  'react/jsx-runtime': 'react-jsx-runtime',
  'react-dom': 'react-dom',
  'react-dom/client': 'react-dom-client',
} as const;
const PREFIX = '\0vesper-shared:';

/**
 * Each shared module as an ES module with its real named exports. React is
 * CommonJS, and `export * from 'react'` would carry no names across, so the
 * names are read from the module itself, here, at build.
 */
function sharedModules(): Plugin {
  const require = createRequire(import.meta.url);
  return {
    name: 'vesper:shared-modules',
    resolveId: (id) => (id.startsWith(PREFIX) ? id : null),
    load(id) {
      if (!id.startsWith(PREFIX)) return null;
      const name = id.slice(PREFIX.length);
      const names = Object.keys(require(name) as object).filter(
        (key) => /^[A-Za-z_$][\w$]*$/.test(key) && key !== 'default',
      );
      return [
        `import * as shared from ${JSON.stringify(name)};`,
        'const module = shared.default ?? shared;',
        'export default module;',
        `export const { ${names.join(', ')} } = module;`,
      ].join('\n');
    },
  };
}

/** What hosted-main.ts holds where its build's ID goes. */
const BUILD = '__VESPER_BUILD__';

/**
 * Gives the build an ID, in its main script and in `build.json`, so a studio
 * that's open can tell when another is being served (src/app/update.ts). It's
 * a hash of everything in the build: a deploy that leaves the studio as it
 * was asks nobody to refresh.
 */
function buildId(): Plugin {
  return {
    name: 'vesper:build-id',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      for (const [name, file] of Object.entries(bundle).sort(([a], [b]) => (a < b ? -1 : 1))) {
        hash.update(name).update(file.type === 'chunk' ? file.code : file.source);
      }
      const id = hash.digest('hex').slice(0, 16);
      const main = bundle['main.js'];
      if (main?.type !== 'chunk' || !main.code.includes(BUILD))
        throw new Error(`main.js has no ${BUILD} to write the build's ID over.`);
      main.code = main.code.replace(BUILD, id);
      this.emitFile({
        type: 'asset',
        fileName: 'build.json',
        source: `${JSON.stringify({ build: id })}\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [sourceConditionsPlugin(), react(), tailwindcss(), sharedModules(), buildId()],
  // Served at /_studio/ on every studio host (core's HOSTED_ASSETS), so the
  // stylesheet's fonts and the chunks' preloads are found there.
  base: '/_studio/',
  publicDir: false,
  build: {
    outDir: 'dist/hosted',
    emptyOutDir: true,
    target: 'es2022',
    cssCodeSplit: false,
    rollupOptions: {
      input: {
        main: 'src/hosted-main.ts',
        ...Object.fromEntries(
          Object.entries(SHARED).map(([name, entry]) => [entry, `${PREFIX}${name}`]),
        ),
      },
      preserveEntrySignatures: 'strict',
      output: {
        format: 'es',
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.css'))
            ? 'studio.css'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
