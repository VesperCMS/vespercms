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

export default defineConfig({
  plugins: [sourceConditionsPlugin(), react(), tailwindcss(), sharedModules()],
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
