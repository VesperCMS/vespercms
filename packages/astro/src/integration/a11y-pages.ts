import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { BUILD_RULES } from '@vespercms/core';
import { pageChecker, type A11yIssue } from './a11y-page.ts';

/*
 * Checking a page takes about a seventh of a second, which on a site of 500
 * pages was three quarters of its build. So a page is checked again only when
 * its HTML changed, and many pages are shared between threads (DECISIONS.md,
 * "The build checks again only pages that changed").
 */

type Page = { url: string; html: string };
type Kept = { made: string; pages: Record<string, A11yIssue[]> };

/** In Astro's cache folder, which hosts keep between builds. Never needed: without it, every page is checked. */
export const RESULTS_PATH = 'vesper/a11y.json';

/** Each thread loads its own jsdom and axe-core, so more of them cost memory for little time. */
const MAX_WORKERS = 4;
/** Fewer pages than this for each thread are checked sooner than another thread starts. */
const PAGES_PER_WORKER = 15;

export function workersFor(pages: number, cpus: number = availableParallelism()): number {
  return Math.min(MAX_WORKERS, cpus, Math.floor(pages / PAGES_PER_WORKER));
}

/** What a result depends on besides the page: another version of any of it starts afresh. */
function madeWith(engine: string): string {
  const { version } = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  ) as { version: string };
  return hash(JSON.stringify([version, engine, BUILD_RULES]));
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
/** The address is part of it: rules about links compare them with the page's own. */
const keyOf = (page: Page) => hash(`${page.url}\n${page.html}`);

function readKept(file: string, made: string): Map<string, A11yIssue[]> {
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8')) as Partial<Kept>;
    if (kept.made === made && kept.pages)
      return new Map(Object.entries(kept.pages).filter(([, issues]) => Array.isArray(issues)));
  } catch {
    // None yet, or cut short: check every page.
  }
  return new Map();
}

/** Each page's issues, in the pages' order, and how many were kept from an earlier build. */
export async function checkPages(
  pages: readonly Page[],
  engine: string,
  cacheDir: string,
): Promise<{ issues: A11yIssue[][]; unchanged: number }> {
  const file = join(cacheDir, RESULTS_PATH);
  const made = madeWith(engine);
  const results = readKept(file, made);
  const keyed = pages.map((page) => ({ key: keyOf(page), page }));
  const changed = new Map(
    keyed.filter(({ key }) => !results.has(key)).map(({ key, page }) => [key, page]),
  );

  await inWorkers(changed, results);
  // Few pages, or what a thread that failed left behind.
  let check: Awaited<ReturnType<typeof pageChecker>> | undefined;
  for (const [key, page] of changed) {
    if (results.has(key)) continue;
    check ??= await pageChecker();
    results.set(key, await check(page.html, page.url));
  }

  const checked = keyed.map(({ key }) => [key, results.get(key) ?? []] as const);
  // Only this build's pages, so the file doesn't grow with every edit.
  const kept: Kept = { made, pages: Object.fromEntries(checked) };
  try {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify(kept));
  } catch {
    // A folder that can't be written only costs the next build its time.
  }
  return { issues: checked.map(([, issues]) => issues), unchanged: pages.length - changed.size };
}

/** Adds the pages' results to `results`. A thread that fails leaves its pages out. */
export async function inWorkers(
  pages: ReadonlyMap<string, Page>,
  results: Map<string, A11yIssue[]>,
  count: number = workersFor(pages.size),
): Promise<void> {
  if (count < 2) return;
  // Beside this file, in src/ as in dist/.
  const script = new URL(
    import.meta.url.endsWith('.ts') ? './a11y-worker.ts' : './a11y-worker.js',
    import.meta.url,
  );
  const queue = pages.entries();
  await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise<void>((resolve) => {
          const worker = new Worker(script);
          let key = '';
          const next = () => {
            const item = queue.next();
            if (item.done) {
              void worker.terminate();
              return;
            }
            key = item.value[0];
            worker.postMessage(item.value[1]);
          };
          worker.on('message', (issues: A11yIssue[]) => {
            results.set(key, issues);
            next();
          });
          // 'exit' follows, and the page is checked again outside the thread.
          worker.on('error', () => undefined);
          worker.on('exit', () => {
            resolve();
          });
          next();
        }),
    ),
  );
}
