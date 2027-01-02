// @ts-check
import vesper from 'vespercms';
import { defineConfig } from 'astro/config';
import { sourceConditions } from '../../scripts/vite-source-conditions.mjs';

// The made-up site, built only for what Vesper publishes beside a site: its
// manifest and its schemas (build.mjs takes those). Its pages are drawn in
// the visitor's browser (app/site.ts), under /site/.
export default defineConfig({
  output: 'static',
  base: '/site',
  outDir: './.build',
  // The cloud's addresses are never asked: app/client.ts answers instead.
  integrations: [
    vesper({
      cloud: { project: 'site_demo', app: 'https://app.invalid', api: 'https://api.invalid' },
    }),
  ],
  vite: sourceConditions(),
});
