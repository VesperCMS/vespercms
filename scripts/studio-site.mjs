// A throwaway copy of the playground for the studio's end-to-end tests, which
// save, upload and delete files. The copy sits at the playground's depth in
// the repo (e2e/.studio-site), so its relative imports and the workspace's
// node_modules resolve the same way, and it's gitignored.
//
// Usage: node scripts/studio-site.mjs [--serve <port>] [--site <folder>]
//   --serve runs `astro dev` on the copy after making it.
//   --site names the copy's folder in e2e/ (default .studio-site). The home
//   page's screenshots (`npm run screens`) use their own, so they never wipe
//   the copy a running `npm run e2e` is saving into.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'apps', 'playground');
const siteFlag = process.argv.indexOf('--site');
const folder = siteFlag === -1 ? '.studio-site' : (process.argv[siteFlag + 1] ?? '');
// A dot folder directly in e2e/, listed in .gitignore, .prettierignore,
// eslint.config.js and e2e/tsconfig.json like every copy of the playground.
if (!/^\.[a-z][a-z-]*$/.test(folder)) throw new Error(`studio-site: bad --site "${folder}"`);
const target = join(root, 'e2e', folder);
const PAST_POST = `---
title: Field notes
summary: A first look at the notebook.
hero:
  src: ../../assets/blog/field-notebook.jpg
  alt: A notebook open on a table
author: ada-moreno
tags: [field-notes]
category: stories
publishedAt: 2026-08-31
---

This post was shorter once.
`;
const PAST_EVENT = `---
title: Used book sale
summary: Paperbacks for a dollar.
startsAt: 2027-02-06T09:00:00-05:00
location: main-campus
---

Bring a bag.
`;
const PAST_FORM = `title: Summer survey
questions:
  - name: favorite
    label: What did you like best?
    kind: textarea
`;
const SKIP = new Set(['node_modules', 'dist', '.astro', '.vesper']);

rmSync(target, { recursive: true, force: true });
cpSync(source, target, {
  recursive: true,
  filter: (path) => !path.split(/[\\/]/).some((part) => SKIP.has(part)),
});
if (!existsSync(join(target, 'astro.config.mjs'))) throw new Error('studio-site: copy failed');
makeHistory();
console.log(`studio-site: copied the playground to ${target}`);

/**
 * A repository of its own, with a past: one post had other words and a
 * picture that's gone since, a form another name, and an event and a form
 * were deleted. The files end up as
 * the playground has them, so the other tests see no difference.
 */
function makeHistory() {
  const post = join(target, 'src/content/blog/notes-from-the-field.md');
  const old = join(target, 'src/assets/blog/field-notebook.jpg');
  const sale = join(target, 'src/content/events/book-sale.md');
  const form = join(target, 'src/forms/borrow.yaml');
  const survey = join(target, 'src/forms/summer-survey.yaml');
  const now = readFileSync(post, 'utf8');
  const formNow = readFileSync(form, 'utf8');
  const git = (/** @type {string[]} */ args, env = {}) =>
    execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], {
      cwd: target,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  const commit = (
    /** @type {string} */ name,
    /** @type {string} */ at,
    /** @type {string} */ message,
  ) => {
    git(['add', '-A']);
    const who = { NAME: name, EMAIL: 'someone@example.com', DATE: at };
    git(
      ['commit', '-q', '-m', message],
      Object.fromEntries(
        Object.entries(who).flatMap(([key, value]) => [
          [`GIT_AUTHOR_${key}`, value],
          [`GIT_COMMITTER_${key}`, value],
        ]),
      ),
    );
  };
  git(['init', '-q', '-b', 'main']);
  cpSync(join(target, 'src/assets/blog/harbor-at-dawn.jpg'), old);
  writeFileSync(post, PAST_POST);
  writeFileSync(sale, PAST_EVENT);
  writeFileSync(
    form,
    formNow.replace('title: Borrow from another library', 'title: Borrow a book'),
  );
  writeFileSync(survey, PAST_FORM);
  commit('Dana Wells', '2026-10-01T12:00:00Z', 'Add the first posts');
  rmSync(old);
  writeFileSync(post, now);
  writeFileSync(form, formNow);
  commit('Sam Ortiz', '2026-10-12T12:00:00Z', 'Rewrite the field notes');
  rmSync(sale);
  rmSync(survey);
  commit('Sam Ortiz', '2026-10-20T12:00:00Z', 'Delete the book sale');
}

const serve = process.argv.indexOf('--serve');
if (serve !== -1) {
  const port = process.argv[serve + 1] ?? '4401';
  const astro = join(root, 'node_modules', 'astro', 'bin', 'astro.mjs');
  // The workspace's Vesper packages resolve to source, as in `npm run dev`.
  // --ignore-lock keeps the server attached: under an AI agent on macOS and
  // Linux, Astro 7 otherwise starts it in the background and returns, and
  // Playwright reads that as the server exiting.
  const child = spawn(
    process.execPath,
    [
      '--conditions=@vesper/source',
      astro,
      'dev',
      '--root',
      target,
      '--port',
      port,
      '--ignore-lock',
    ],
    { stdio: 'inherit', cwd: root },
  );
  const stop = () => {
    child.kill();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  child.on('exit', (code) => process.exit(code ?? 0));
}
