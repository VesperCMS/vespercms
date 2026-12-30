/*
 * The pictures on vespercms.com's Starlight page: `npm run screens:starlight`.
 *
 * Starlight isn't one of the workspace's packages, so fixtures/starlight-docs
 * is copied out, installed with this checkout's packages as npm would pack
 * them, and run in `astro dev`. Each picture is 1800 × 1200, in the light and
 * the dark theme, as the other pages' are (e2e/screens).
 */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'apps/site/src/assets/starlight');
const PORT = 4421;
const SITE = `http://localhost:${PORT}`;
const PAGE = `${SITE}/admin/#/c/docs/e/guides%2Fsell-tickets`;

const npm = (args, cwd) =>
  execFileSync('npm', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });

const work = mkdtempSync(join(tmpdir(), 'vesper-starlight-'));
const site = join(work, 'site');
npm(['run', 'build'], root);
for (const name of ['core', 'astro', 'admin'])
  npm(['pack', '-w', `packages/${name}`, '--pack-destination', work], root);
cpSync(join(root, 'fixtures/starlight-docs'), site, { recursive: true });
const packs = readdirSync(work).filter((file) => file.endsWith('.tgz'));
npm(['install', ...packs.map((file) => join(work, file)), 'react', 'react-dom'], site);
mkdirSync(out, { recursive: true });

const server = spawn(
  process.execPath,
  [join(site, 'node_modules/.bin/astro'), 'dev', '--ignore-lock', '--port', `${PORT}`],
  {
    cwd: site,
    stdio: ['ignore', 'ignore', 'inherit'],
    // This repository's condition points at sources, which a packed package doesn't have.
    env: { ...process.env, NODE_OPTIONS: '' },
  },
);

/** Each picture's frame, in CSS pixels wide, and how its screen is brought to rest. */
const shots = [
  {
    name: 'editor',
    frame: 1272,
    prepare: async (page) => {
      await page.goto(PAGE);
      await page.getByRole('button', { name: 'Settings for Tip' }).waitFor();
      await page
        .getByRole('button', { name: /Hide|Collapse/ })
        .first()
        .click();
    },
  },
  {
    name: 'site',
    frame: 1272,
    prepare: async (page) => {
      await page.goto(`${SITE}/guides/sell-tickets/`);
      await page.locator('.starlight-aside').first().waitFor();
    },
  },
  {
    name: 'box',
    frame: 900,
    prepare: async (page) => {
      await page.goto(PAGE);
      await page.getByRole('button', { name: 'Settings for Tip' }).click();
      await page.getByRole('dialog').waitFor();
    },
  },
  {
    name: 'new-page',
    frame: 900,
    prepare: async (page) => {
      await page.goto(`${SITE}/admin/#/c/docs/new`);
      await page.getByRole('button', { name: /Folder/ }).click();
      await page.getByRole('option', { name: 'guides' }).click();
      await page.getByRole('textbox', { name: /^Title/ }).fill('Welcome a school group');
    },
  },
];

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
try {
  for (let tries = 0; tries < 60; tries++) {
    if (
      await fetch(SITE).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  for (const theme of ['light', 'dark']) {
    for (const { name, frame, prepare } of shots) {
      const page = await browser.newPage({
        colorScheme: theme,
        reducedMotion: 'reduce',
        viewport: { width: frame, height: Math.round((frame * 2) / 3) },
        deviceScaleFactor: 1800 / frame,
      });
      await prepare(page);
      await page.mouse.move(0, 0);
      await page.evaluate('document.activeElement?.blur(), document.fonts.ready.then(() => null)');
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(out, `${name}-${theme}.png`) });
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.kill();
  rmSync(work, { recursive: true, force: true });
}
