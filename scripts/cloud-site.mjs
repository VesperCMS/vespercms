// The studio connected to the cloud for the end-to-end tests (spec §6.9): a
// copy of the playground built with `vesper({ cloud })`, its drafts kept by a
// fake cloud that publishes to a fake GitHub over real git, all on 127.0.0.1:
//
// - 4406: the fake cloud (scripts/cloud-fake.mjs): the app under /app, the API
//   under /api, and a control API under /__test for the tests. Its repository
//   is a bare git repo at e2e/.cloud-site-repo.git seeded with the copy.
// - 4407: the built site on the plain static server, as any host serves it,
//   and at studio.localhost:4407 its hosted studio (scripts/hosted-studio.mjs).
//   The build keeps `cloud` for its forms.
// - 4412: the site's preview (spec §6.12), as the cloud serves it
//   (scripts/preview-door.mjs): the built site while the copy is said to be
//   starting, then a second copy in `astro dev`, on a free port.
//
// The copies and the repository are gitignored and made fresh each run.
//
// Usage: node scripts/cloud-site.mjs [--serve] [--screens]
//
// With --screens it's what vespercms.com's pictures are taken from
// (playwright.screens.config.ts): people with names of their own, a site
// called Highlands College, and the Preview button only for a picture that asks
// for it (the `test-preview` cookie, scripts/hosted-studio.mjs), since few
// sites have hosted previews.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCloudFake, serveCloudFake } from './cloud-fake.mjs';
import { createGitHubFake } from './github-fake.mjs';
import { createSiteWithStudio } from './hosted-studio.mjs';
import { createPreviewDoor } from './preview-door.mjs';

export const PORTS = { cloud: 4406, site: 4407, preview: 4412 };
const CLOUD = `http://127.0.0.1:${String(PORTS.cloud)}`;
const SITE = `http://127.0.0.1:${String(PORTS.site)}`;
const STUDIO = `http://studio.localhost:${String(PORTS.site)}`;
const PREVIEW = `http://preview.studio.localhost:${String(PORTS.preview)}`;

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'apps', 'playground');
export const target = join(root, 'e2e', '.cloud-site');
const copy = join(root, 'e2e', '.cloud-preview');
export const repository = join(root, 'e2e', '.cloud-site-repo.git');
const SKIP = new Set(['node_modules', 'dist', '.astro', '.vesper']);

const screens = process.argv.includes('--screens');
const SITE_NAME = screens ? 'Highlands College' : 'Playground';

/** The same people as they're called in vespercms.com's pictures. */
const PICTURED = {
  u_admin: { name: 'Robin Park', email: 'robin@highlands.example' },
  u_contributor: { name: 'Cal Moreno', email: 'cal@highlands.example' },
  u_nurse: { name: 'Nia Adeyemi', email: 'nia@highlands.example' },
  u_sam: { name: 'Sam Ortiz', email: 'sam@highlands.example' },
  u_viewer: { name: 'Vi Lindqvist', email: 'vi@highlands.example' },
  u_desk: { name: 'Dee Watts', email: 'dee@highlands.example' },
};

/** The site's members, by role, as a site admin would have set them up in the dashboard. */
export const PEOPLE = [
  { id: 'u_admin', name: 'Ada Admin', email: 'ada@example.edu', role: 'admin', picture: true },
  { id: 'u_contributor', name: 'Cal Contributor', email: 'cal@example.edu', role: 'contributor' },
  {
    id: 'u_nurse',
    name: 'Nia Nursing',
    email: 'nia@example.edu',
    role: 'editor',
    grants: [{ collection: 'pages', match: 'academics/nursing/**' }],
  },
  // e2e/cloud/people.spec.ts changes and removes them, so no other test signs in as them.
  { id: 'u_sam', name: 'Sam Ortiz', email: 'sam@example.edu', role: 'contributor' },
  { id: 'u_viewer', name: 'Vi Viewer', email: 'vi@example.edu', role: 'viewer' },
  // Not on the site: they only read what people send with the contact form.
  { id: 'u_desk', name: 'Dee Desk', email: 'dee@example.edu', forms: ['contact'] },
].map((person) => (screens ? { ...person, ...PICTURED[person.id] } : person));

rmSync(target, { recursive: true, force: true });
rmSync(copy, { recursive: true, force: true });
rmSync(repository, { recursive: true, force: true });
cpSync(source, target, {
  recursive: true,
  filter: (path) => !path.split(/[\\/]/).some((part) => SKIP.has(part)),
});

if (screens) {
  // One event still to come, whatever the day the pictures are taken.
  const year = String(new Date().getFullYear() + 1);
  writeFileSync(
    join(target, 'src/content/events/guest-lecture.md'),
    `---
title: Guest lecture on tides
summary: A marine scientist explains what moves the harbor.
startsAt: ${year}-02-14T18:00:00-05:00
location: harbor-center
publishAt: ${year}-02-04T09:00:00-05:00
unpublishAt: ${year}-02-15T00:00:00-05:00
unpublishRedirect: /events/
---

Doors open at half past five.
`,
  );
}

const config = join(target, 'astro.config.mjs');
const text = readFileSync(config, 'utf8');
if (!text.includes('vesper({ search, a11y: true })'))
  throw new Error('cloud-site: astro.config.mjs no longer calls vesper({ search, a11y: true })');
const cloudOptions = { project: 'site_playground', app: `${CLOUD}/app`, api: `${CLOUD}/api` };
writeFileSync(
  config,
  text.replace(
    'vesper({ search, a11y: true })',
    `vesper({ search, cloud: ${JSON.stringify(cloudOptions)} })`,
  ),
);

// Its content may change under the studio's feet, so the preview has its own.
cpSync(target, copy, { recursive: true });

if (screens) {
  // A college's own site in the preview, in name and look.
  const css = join(copy, 'src/styles/site.css');
  writeFileSync(
    css,
    readFileSync(css, 'utf8') + readFileSync(join(root, 'scripts/screens-site.css'), 'utf8'),
  );
  const settings = join(copy, 'src/content/settings/site.yaml');
  const named = readFileSync(settings, 'utf8').replace(
    'siteName: Vesper playground',
    `siteName: ${SITE_NAME}`,
  );
  if (!named.includes(`siteName: ${SITE_NAME}`))
    throw new Error('cloud-site: site.yaml no longer names the site Vesper playground');
  writeFileSync(settings, named);
}

// Built as a host would build it, without this process's test variables.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !/^(VITEST.*|NODE_ENV|DEV|PROD|MODE|SSR|BASE_URL|TEST)$/.test(key),
  ),
);
const astro = join(root, 'node_modules', 'astro', 'bin', 'astro.mjs');
const build = spawnSync(
  process.execPath,
  ['--conditions=@vesper/source', astro, 'build', '--root', target],
  { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' },
);
if (build.status !== 0) {
  console.log(build.stdout);
  throw new Error('cloud-site: the build failed');
}
for (const line of build.stdout.split('\n')) if (/Cloud:/.test(line)) console.log(line.trim());
if (!existsSync(join(target, 'dist', '_vesper', 'schemas.js'))) {
  throw new Error('cloud-site: the schemas for the browser weren’t built');
}

const github = createGitHubFake({ dir: repository, login: 'vesper[bot]' });
github.seedFolder(target);
console.log(`cloud-site: built ${target} and seeded ${repository}`);

if (process.argv.includes('--serve')) {
  const manifest = JSON.parse(
    readFileSync(join(target, 'dist', '_vesper', 'manifest.json'), 'utf8'),
  );
  const cloud = createCloudFake({
    github,
    manifest,
    site: { id: 'site_playground', name: SITE_NAME, origins: [SITE], studio: STUDIO },
    people: PEOPLE,
    base: CLOUD,
    preview: PREVIEW,
  });
  await serveCloudFake(cloud, PORTS.cloud, '127.0.0.1', { control: true });
  const server = createSiteWithStudio({
    dist: join(target, 'dist'),
    settings: {
      siteName: SITE_NAME,
      siteUrl: `${SITE}/`,
      files: '/_vesper/',
      cloud: { ...cloudOptions, preview: !screens },
    },
  });
  await new Promise((resolve) => server.listen(PORTS.site, '127.0.0.1', resolve));
  const free = createServer();
  await new Promise((resolve) => free.listen(0, '127.0.0.1', resolve));
  const copyPort = free.address().port;
  await new Promise((resolve) => free.close(resolve));
  const door = createPreviewDoor({
    copy: copyPort,
    published: SITE,
    studio: STUDIO,
    starting: () => cloud.state.preview.state === 'starting',
  });
  await new Promise((resolve) => door.listen(PORTS.preview, '127.0.0.1', resolve));
  // --ignore-lock keeps it attached under an AI agent (scripts/studio-site.mjs).
  const preview = spawn(
    process.execPath,
    [
      '--conditions=@vesper/source',
      astro,
      'dev',
      '--root',
      copy,
      '--host',
      '127.0.0.1',
      '--port',
      String(copyPort),
      '--ignore-lock',
    ],
    { stdio: 'inherit', cwd: root, env: { ...env, VESPER_PREVIEW_STUDIO: STUDIO } },
  );
  const stop = () => {
    preview.kill();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  console.log(
    `cloud-site: the cloud on ${CLOUD}, the site on ${SITE}/ and its studio on ${STUDIO}/`,
  );
}
