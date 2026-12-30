import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { engineName, type A11yIssue } from './a11y-page.ts';
import { checkPages, inWorkers, RESULTS_PATH, workersFor } from './a11y-pages.ts';

let cacheDir = '';
beforeEach(() => {
  cacheDir = mkdtempSync(join(tmpdir(), 'vesper-a11y-pages-'));
});
afterEach(() => {
  rmSync(cacheDir, { recursive: true, force: true });
});

const page = (name: string, body = '') => ({
  url: `/${name}/`,
  html: `<!doctype html><html lang="en"><head><title>${name}</title></head><body><main><h1>${name}</h1>${body}</main></body></html>`,
});
const bad = '<img src="/a.png">';
const engine = engineName();
const rules = (result: { issues: { rule: string }[][] }) =>
  result.issues.map((issues) => issues.map((i) => i.rule));

describe('checking the built pages', () => {
  it('checks again only pages whose HTML changed, and still reports the others’ issues', async () => {
    const first = await checkPages([page('a', bad), page('b')], engine, cacheDir);
    expect(rules(first)).toEqual([['image-alt'], []]);
    expect(first.unchanged).toBe(0);

    const second = await checkPages([page('b', bad), page('a', bad)], engine, cacheDir);
    expect(rules(second)).toEqual([['image-alt'], ['image-alt']]);
    expect(second.unchanged).toBe(1);
    expect(second.issues[1]).toEqual(first.issues[0]);

    // b as it first was isn't in the last build, so it was forgotten.
    expect((await checkPages([page('b')], engine, cacheDir)).unchanged).toBe(0);
  });

  it('starts afresh with another engine, or when what was kept can’t be read', async () => {
    await checkPages([page('a')], engine, cacheDir);
    expect((await checkPages([page('a')], 'axe-core 0', cacheDir)).unchanged).toBe(0);

    const file = join(cacheDir, RESULTS_PATH);
    writeFileSync(file, readFileSync(file, 'utf8').slice(0, -5));
    const result = await checkPages([page('a', bad)], engine, cacheDir);
    expect(result.unchanged).toBe(0);
    expect(rules(result)).toEqual([['image-alt']]);
  });

  it('checks every page when its results can’t be kept', async () => {
    const file = join(cacheDir, 'a-file');
    writeFileSync(file, '');
    expect(rules(await checkPages([page('a', bad)], engine, file))).toEqual([['image-alt']]);
  });

  it('gives many pages’ issues in the pages’ order, from several threads', async () => {
    const pages = Array.from({ length: 40 }, (_, i) => page(`p${String(i)}`, i % 3 ? '' : bad));
    const result = await checkPages(pages, engine, cacheDir);
    expect(rules(result)).toEqual(pages.map((_, i) => (i % 3 ? [] : ['image-alt'])));

    // A thread that fails is made up for without a word, so ask the threads alone.
    const alone = new Map<string, A11yIssue[]>();
    await inWorkers(new Map(pages.map((p) => [p.url, p])), alone, 2);
    expect(alone.size).toBe(40);
  });

  it('starts threads only for many pages, up to four and never more than the machine has', () => {
    expect(workersFor(3, 8)).toBe(0);
    expect(workersFor(30, 8)).toBe(2);
    expect(workersFor(503, 8)).toBe(4);
    expect(workersFor(503, 2)).toBe(2);
  });
});
