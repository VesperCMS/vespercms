import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import {
  BUILD_RULE_IDS,
  ContentService,
  PageService,
  urlKey,
  type StaticRoutes,
  type UrlSettings,
} from '@vespercms/core';
import type { SiteModel } from '../node/manifest.ts';
import { LocalStorage } from '../node/storage-local.ts';
import { engineName, type A11yIssue } from './a11y-page.ts';
import { checkPages } from './a11y-pages.ts';

/*
 * Accessibility checks at build (spec §6.18, layer 2). Every built page is
 * loaded into jsdom with no browser, axe-core runs only the structure rules
 * (no colour or layout), and each page is traced back to the entry that
 * produced it. The report goes to `.vesper/a11y-report.json` in the
 * project, never into `dist/`, so it's never deployed.
 *
 * jsdom was measured against Chromium on the playground's build: the same
 * violations on every page (DECISIONS.md, "The build checks with axe-core
 * in jsdom"). It never runs the page's own scripts ('outside-only'). A page
 * whose HTML is the one an earlier build checked keeps that result.
 */

export type A11yBuildOptions = {
  /** Fail the build on an issue at this level or above. Off by default. */
  failBuildOn?: 'error' | 'warning' | false;
};

export type A11yPageEntry = {
  collection: string;
  id: string;
  /** The entry's file, site-relative. */
  file: string;
  /** Where the entry opens in the studio ("fix in studio"). */
  studio: string;
};

export type A11yPage = {
  url: string;
  /** The HTML file, relative to `dist/`. */
  file: string;
  /** The entry that produced the page, or null for pages no entry produced (listings, 404). */
  entry: A11yPageEntry | null;
  issues: A11yIssue[];
};

export type A11yReport = {
  version: 1;
  generator: string;
  note: string;
  checked: {
    pages: number;
    /** Astro's redirect pages, which aren't the site's content. */
    skipped: { redirects: number };
    engine: string;
    rules: string[];
  };
  summary: { errors: number; warnings: number; pages: number };
  /** Pages with issues, in URL order. */
  pages: A11yPage[];
};

export const REPORT_PATH = '.vesper/a11y-report.json';

/** One built HTML file: its path in `dist/` and the URL it's served at. */
export type BuiltPage = { file: string; url: string };

/** Every HTML file in `dist/`, with its URL (`base` included), skipping Astro's assets and Vesper's files. */
export function builtPages(dist: string, base: string): BuiltPage[] {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const files = readdirSync(dist, { recursive: true, encoding: 'utf8' })
    .map((file) => file.split(sep).join('/'))
    .filter((file) => file.endsWith('.html') && !/^(?:_astro|_vesper)\//.test(file))
    .sort();
  return files.map((file) => ({ file, url: prefix + urlPathOf(file) }));
}

/** `blog/welcome/index.html` → `blog/welcome/`, `about.html` → `about`, `index.html` → ``. */
export function urlPathOf(file: string): string {
  if (file === 'index.html') return '';
  if (file.endsWith('/index.html')) return file.slice(0, -'index.html'.length);
  return file.slice(0, -'.html'.length);
}

/**
 * Astro's static redirect pages (a meta refresh). A built site has no studio
 * shell to skip any more (Phase 4.6), so a page at /admin is the site's own.
 */
export function skipReason(_file: string, html: string): 'redirect' | null {
  return /<meta\s+http-equiv=["']?refresh/i.test(html) ? 'redirect' : null;
}

/** Each entry's page by URL key, with what the report says about it. */
async function entriesByKey(
  root: string,
  model: SiteModel,
  routes: () => StaticRoutes,
  base: string,
): Promise<Map<string, A11yPageEntry>> {
  const storage = new LocalStorage(root);
  const content = new ContentService(storage, model.manifest);
  const pages = new PageService(storage, model.manifest, content, {
    routes,
    ...(model.urlFunctions ? { urlFunctions: model.urlFunctions } : {}),
  });
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const map = new Map<string, A11yPageEntry>();
  for (const page of await pages.pageEntries()) {
    map.set(page.key, {
      collection: page.collection,
      id: page.id,
      file: page.path,
      studio: `${prefix}admin/#/c/${encodeURIComponent(page.collection)}/e/${encodeURIComponent(page.id)}`,
    });
  }
  return map;
}

export type CheckBuildResult = {
  report: A11yReport;
  written: string | null;
  failed: string | null;
  /** Pages whose HTML hadn't changed since the build before, so its result was kept. */
  unchanged: number;
};

/**
 * Checks every built page and writes the report. Returns why the build
 * should fail under `failBuildOn`, or null.
 */
export async function checkBuild(options: {
  root: string;
  dist: string;
  model: SiteModel;
  settings: UrlSettings;
  routes: () => StaticRoutes;
  a11y: A11yBuildOptions;
  /** Astro's cache folder, where the results are kept between builds. */
  cacheDir: string;
}): Promise<CheckBuildResult> {
  const { root, dist, model, settings } = options;
  const entries = await entriesByKey(root, model, options.routes, settings.base);
  const skipped = { redirects: 0 };
  const pages: A11yPage[] = [];
  const toCheck: (BuiltPage & { html: string })[] = [];
  for (const page of builtPages(dist, settings.base)) {
    const html = readFileSync(join(dist, page.file), 'utf8');
    const skip = skipReason(page.file, html);
    if (skip === 'redirect') skipped.redirects++;
    else toCheck.push({ ...page, html });
  }
  const engine = engineName();
  const { issues: found, unchanged } = await checkPages(toCheck, engine, options.cacheDir);
  toCheck.forEach((page, i) => {
    const issues = found[i] ?? [];
    if (issues.length === 0) return;
    const key = urlKey(page.url, settings);
    pages.push({
      url: page.url,
      file: page.file,
      entry: (key === null ? undefined : entries.get(key)) ?? null,
      issues,
    });
  });
  const all = pages.flatMap((p) => p.issues);
  const report: A11yReport = {
    version: 1,
    generator: 'vespercms',
    note: 'Automated checks find some problems, not all. Colour contrast and other visual checks need a rendered page, and nothing replaces testing with a keyboard and a screen reader.',
    checked: { pages: toCheck.length, skipped, engine, rules: [...BUILD_RULE_IDS] },
    summary: {
      errors: all.filter((i) => i.level === 'error').length,
      warnings: all.filter((i) => i.level === 'warning').length,
      pages: pages.length,
    },
    pages,
  };
  const written = writeReport(root, dist, report);
  const { failBuildOn = false } = options.a11y;
  const failing =
    failBuildOn === 'error'
      ? report.summary.errors
      : failBuildOn === 'warning'
        ? report.summary.errors + report.summary.warnings
        : 0;
  return {
    report,
    written,
    unchanged,
    failed:
      failing > 0
        ? `Accessibility: ${String(failing)} ${failBuildOn === 'error' ? 'errors' : 'issues'} at build, and vesper({ a11y: { failBuildOn: '${String(failBuildOn)}' } }) fails the build on them. See ${REPORT_PATH}.`
        : null,
  };
}

/**
 * Writes the report to `.vesper/` in the project, with a `.gitignore` so it
 * never reaches git by accident. Never into `dist/`: when the output folder
 * would contain it, nothing is written. Returns the path, or null.
 */
export function writeReport(root: string, dist: string, report: A11yReport): string | null {
  const folder = resolve(root, '.vesper');
  const out = resolve(dist);
  if (folder === out || folder.startsWith(out + sep)) return null;
  mkdirSync(folder, { recursive: true });
  const ignore = join(folder, '.gitignore');
  if (!existsSync(ignore)) writeFileSync(ignore, '# Written by Vesper at build. Not for git.\n*\n');
  const path = join(folder, 'a11y-report.json');
  writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
  return relative(root, path).split(sep).join('/');
}

/** One line for the build log. */
export function summaryLine(result: CheckBuildResult): string {
  const { report, written, unchanged } = result;
  const { errors, warnings, pages } = report.summary;
  const found =
    errors + warnings === 0
      ? 'no issues'
      : `${String(errors + warnings)} ${errors + warnings === 1 ? 'issue' : 'issues'} on ${String(pages)} ${pages === 1 ? 'page' : 'pages'} (${String(errors)} ${errors === 1 ? 'error' : 'errors'})`;
  const where = written
    ? `Report: ${written}`
    : 'No report written: the output folder contains .vesper/.';
  const checked = report.checked.pages;
  const kept = unchanged > 0 ? ` (${String(unchanged)} unchanged since the last build)` : '';
  return `Accessibility: checked ${String(checked)} ${checked === 1 ? 'page' : 'pages'}${kept}, ${found}. ${where}`;
}
