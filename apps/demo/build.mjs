// Builds the demo into dist/: plain files for any static host (spec D16).
//
// Astro builds the made-up site for its manifest and schemas, and Vite the
// pages that run in the browser. The site's own files go beside them, as the
// repository the demo starts from.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, posix } from 'node:path';
import { build } from 'astro';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build as viteBuild } from 'vite';
import { sourceConditionsPlugin } from '../../scripts/vite-source-conditions.mjs';

const root = import.meta.dirname;
const dist = join(root, 'dist');
const site = join(root, '.build');

await build({ root, logLevel: 'warn' });
await viteBuild({
  root: join(root, 'app'),
  configFile: false,
  logLevel: 'warn',
  plugins: [sourceConditionsPlugin(), react(), tailwindcss()],
  build: {
    outDir: dist,
    emptyOutDir: true,
    target: 'es2022',
    // The studio is one big script.
    chunkSizeWarningLimit: 3000,
    rolldownOptions: {
      input: ['index', 'studio', 'site'].map((name) => join(root, 'app', `${name}.html`)),
    },
  },
});
await mkdir(join(dist, '_vesper'), { recursive: true });
for (const file of ['manifest.json', 'schemas.js'])
  await copyFile(join(site, '_vesper', file), join(dist, '_vesper', file));

// What the studio can read of the site: its content, not its code.
const FOLDERS = ['content', 'data', 'forms', 'assets'].map((name) => `src/${name}`);
const seed = [];
await mkdir(join(dist, 'seed'));
for (const folder of FOLDERS) {
  for (const entry of await readdir(join(root, folder), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    const path = full.slice(root.length + 1).replaceAll('\\', '/');
    // As plain text, so no host serves a Markdown file as a page of its own.
    const type = extname(path) === '.jpg' ? '.jpg' : '.txt';
    const file = `/seed/${seed.length}${type}`;
    await copyFile(full, join(dist, file));
    seed.push({ path, file });
  }
}
await writeFile(join(dist, 'seed.json'), JSON.stringify(seed));

// A folder's address, which every host serves as it is: some send /x.html to /x.
await mkdir(join(dist, 'studio'));
await rename(join(dist, 'studio.html'), join(dist, 'studio', 'index.html'));

// Which build this is, in the studio's page and beside it, so a demo left open
// can tell it was updated. Every file's name in assets/ is a hash of what's in it.
const id = createHash('sha256')
  .update((await readdir(join(dist, 'assets'))).sort().join('\n'))
  .digest('hex')
  .slice(0, 16);
const studio = join(dist, 'studio', 'index.html');
const html = await readFile(studio, 'utf8');
const marked = html.replace('<head>', `<head>\n    <meta name="vesper-build" content="${id}" />`);
if (marked === html) throw new Error('studio.html has no <head> to write the build into.');
await writeFile(studio, marked);
await writeFile(join(dist, 'build.json'), `${JSON.stringify({ build: id })}\n`);

// The site's one page, at each address the site starts with. One an editor
// makes later has no file, so the host's 404 page is the same page again.
const page = join(dist, 'site.html');
const addresses = ['', 'events', 'news'];
for (const { path } of seed) {
  const [, collection, id] = /^src\/content\/(pages|events|news)\/(.+)\.md$/.exec(path) ?? [];
  if (collection === 'pages' && id !== 'index') addresses.push(id);
  else if (collection && collection !== 'pages') addresses.push(posix.join(collection, id));
}
for (const address of addresses) {
  const file = join(dist, 'site', address, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await copyFile(page, file);
}
await copyFile(page, join(dist, '404.html'));
await rm(page);
await rm(site, { recursive: true });
