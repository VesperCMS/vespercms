import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Manifest } from '@vespercms/core';

/*
 * Astro settings a site may turn on that Vesper once stumbled over, in one
 * small site: a content config that uses astro:env, a .env value and a Vite
 * alias; pages drawn on request; and a content security policy. The adapter
 * is a stand-in that only lets such a site build.
 */

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const site = join(repo, 'e2e', '.setups-site');

const FILES: Record<string, string> = {
  'package.json': '{ "name": "setups-site", "type": "module", "private": true }',
  '.env': 'PUBLIC_FOLDER=posts\nTITLE_LENGTH=70\nPRIVATE_KEY=never-in-the-build\n',
  // An adapter's entry draws the site's pages, which is what puts them in the server's build.
  'server.mjs': `
    import { createApp } from 'astro/app/entrypoint';
    export const handler = (request) => createApp().render(request);`,
  'astro.config.mjs': `
    import { fileURLToPath } from 'node:url';
    import { defineConfig, envField } from 'astro/config';
    import vesper from 'vespercms';
    import { sourceConditionsPlugin } from '../../scripts/vite-source-conditions.mjs';
    const adapter = {
      name: 'stand-in',
      hooks: {
        'astro:config:done': ({ setAdapter }) => setAdapter({
          name: 'stand-in',
          entrypointResolution: 'auto',
          serverEntrypoint: fileURLToPath(new URL('./server.mjs', import.meta.url)),
          supportedAstroFeatures: { serverOutput: 'stable', hybridOutput: 'stable', staticOutput: 'stable' },
        }),
      },
    };
    export default defineConfig({
      output: 'server',
      adapter,
      security: { csp: true },
      env: { schema: { TITLE_LENGTH: envField.number({ context: 'server', access: 'public' }) } },
      vite: {
        plugins: [sourceConditionsPlugin()],
        resolve: { alias: { '~lib': fileURLToPath(new URL('./lib', import.meta.url)) } },
      },
      integrations: [vesper()],
    });`,
  'lib/image.ts': `
    import { fields } from 'vespercms/fields';
    export const hero = (image) => fields.image(image);`,
  'src/content.config.ts': `
    import { defineCollection } from 'astro:content';
    import { TITLE_LENGTH } from 'astro:env/server';
    import { glob } from 'astro/loaders';
    import { z } from 'astro/zod';
    import { hero } from '~lib/image.ts';
    export const collections = {
      posts: defineCollection({
        loader: glob({ pattern: '**/*.md', base: './src/content/' + import.meta.env.PUBLIC_FOLDER }),
        schema: ({ image }) => z.object({ title: z.string().max(TITLE_LENGTH), hero: hero(image) }),
      }),
    };`,
  'src/content/posts/hello.md':
    '---\ntitle: Hello\nhero:\n  src: ../../assets/boats.jpg\n  alt: Boats\n  focus: { x: 0.2, y: 0.8 }\n---\n\nHi.\n',
  'src/pages/index.astro': `---
import { Search } from 'vespercms/components';
---
<html lang="en"><head><title>Home</title></head><body><Search /><main>Home</main></body></html>`,
  'src/pages/built.astro': `---
import { getEntry } from 'astro:content';
import { Img } from 'vespercms/components';
export const prerender = true;
const post = await getEntry('posts', 'hello');
---
<html lang="en"><head><title>Built</title></head><body><main><h1>Boats in the harbor</h1><Img image={post.data.hero} /></main></body></html>`,
};

let build: SpawnSyncReturns<string>;
const dist = join(site, 'dist', 'client');
const read = (path: string) => readFileSync(join(dist, path), 'utf8');

beforeAll(async () => {
  rmSync(site, { recursive: true, force: true });
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(site, path)), { recursive: true });
    writeFileSync(join(site, path), text);
  }
  mkdirSync(join(site, 'src/assets'), { recursive: true });
  await sharp({ create: { width: 300, height: 200, channels: 3, background: '#456' } })
    .jpeg()
    .toFile(join(site, 'src/assets/boats.jpg'));
  // Without Vitest's variables, as in a real build (DECISIONS.md).
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(VITEST.*|NODE_ENV|DEV|PROD|MODE|SSR|BASE_URL|TEST)$/.test(key),
    ),
  );
  build = spawnSync(
    process.execPath,
    [
      '--conditions=@vesper/source',
      join(repo, 'node_modules/astro/bin/astro.mjs'),
      'build',
      '--root',
      site,
    ],
    { cwd: repo, encoding: 'utf8', env },
  );
});

afterAll(() => {
  rmSync(site, { recursive: true, force: true });
});

describe('a site with astro:env, an alias, server output and a security policy', () => {
  it('builds', () => {
    expect(build.stderr + build.stdout).toContain('Complete!');
    expect(build.status).toBe(0);
  });

  it('has its collection in the studio, with the values its config reads', () => {
    const manifest = JSON.parse(read('_vesper/manifest.json')) as Manifest;
    expect(manifest.collections.map((c) => c.name)).toEqual(['posts']);
    const text = JSON.stringify(manifest.collections[0]);
    expect(text).toContain('src/content/posts');
    expect(text).toContain('70');
  });

  it('keeps the site’s private values out of what it publishes', () => {
    for (const file of readdirSync(join(dist, '_vesper'), { recursive: true, encoding: 'utf8' }))
      if (/\.(js|json)$/.test(file))
        expect(read(join('_vesper', file)), file).not.toContain('never-in-the-build');
  });

  it('keeps /search and its index for a <Search> on a page drawn on request', () => {
    expect(existsSync(join(dist, 'search/index.html'))).toBe(true);
    expect(existsSync(join(dist, '_vesper/search/pagefind.js'))).toBe(true);
    expect(build.stdout).toContain('indexed 1 page ');
    expect(build.stdout).toContain('Search: / is drawn on request, so search can’t find it.');
  });

  it('gives a focal point as attributes, with a rule for them in a stylesheet', () => {
    const html = read('built/index.html');
    const img = /<img[^>]*>/.exec(html)?.[0] ?? '';
    expect(img).toContain('data-vesper-focus-x="20"');
    expect(img).toContain('data-vesper-focus-y="80"');
    expect(img).not.toContain('style=');
    const sheets = [...html.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)].map((m) =>
      read(m[1] ?? ''),
    );
    expect([html, ...sheets].join('')).toMatch(/\[data-vesper-focus-x="?20"?\]/);
  });
});
