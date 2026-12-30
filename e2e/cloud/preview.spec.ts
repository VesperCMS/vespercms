import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * The hosted studio's preview (spec §6.12): a private running copy of the
 * site, on an origin of its own, beside the form. The fake cloud answers with
 * a copy that `astro dev` runs (scripts/cloud-site.mjs); the real one starts a
 * container, which vespercms-cloud tests.
 */

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';
/** Under the studio's own name, as `preview--x` and `x` share vespersite.net. */
const PREVIEW = 'http://preview.studio.localhost:4412';
/** Its address for Node, which doesn't know `*.localhost` as Chromium does. */
const COPY = PREVIEW.replace('preview.studio.localhost', '127.0.0.1');
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const frameOf = (page: Page) => page.frameLocator('iframe[title^="Preview of"]');

async function openEntry(page: Page): Promise<void> {
  await fetch(`${CLOUD}/__test/sign-in-as`, {
    method: 'POST',
    body: JSON.stringify({ id: 'u_admin' }),
  });
  await page.goto(`${STUDIO}/#/c/pages/e/academics`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeVisible();
}

/** How far the fake cloud says the copy is, for as many looks as a test needs. */
const preview = (state: 'off' | 'starting' | 'ready', looks = 2) =>
  fetch(`${CLOUD}/__test/preview`, { method: 'POST', body: JSON.stringify({ state, looks }) });

test.beforeEach(() => preview('off'));

test('Preview shows the published page at once, then the preview in its place', async ({
  page,
}) => {
  await preview('off', 1000);
  await openEntry(page);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const pane = page.getByRole('region', { name: 'Preview' });
  const published = page.locator('iframe[title^="Published page of"]');
  const there = published.contentFrame();
  await expect(there.getByRole('heading', { level: 1 })).toHaveText('Academics');
  await expect(pane.getByRole('status')).toHaveText(/This is the published page/);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG21_AA).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, at: nodes.map((n) => n.target) }))).toEqual([]);

  // A page the site doesn't have yet says so.
  const other = await page.request.get(`${COPY}/none/`, {
    headers: { 'sec-fetch-dest': 'iframe' },
  });
  expect(await other.text()).toContain('This page isn’t on your site yet');

  // Narrow, so there's something to scroll.
  await pane.getByRole('button', { name: 'Phone size' }).click();
  await there.locator('body').evaluate(() => {
    window.scrollTo(0, 120);
  });
  const at = await there.locator('body').evaluate(() => window.scrollY);
  expect(at).toBeGreaterThan(0);
  await preview('ready');
  await expect(published).toHaveCount(0, { timeout: 20_000 });
  const heading = frameOf(page).getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Academics');
  await expect(frameOf(page).getByRole('button', { name: /^Edit Summary/ })).toBeAttached();
  await expect(pane.getByRole('status')).toHaveCount(0);
  // Where someone had read to, and no jump.
  expect(
    await frameOf(page)
      .locator('body')
      .evaluate(() => window.scrollY),
  ).toBe(at);
  expect(page.frames().some((frame) => frame.url().startsWith(`${PREVIEW}/`))).toBe(true);
});

test('the preview opens where a link on the published page led', async ({ page }) => {
  await preview('off', 1000);
  await openEntry(page);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const published = page.locator('iframe[title^="Published page of"]');
  const there = published.contentFrame();
  await expect(there.getByRole('heading', { level: 1 })).toHaveText('Academics');
  await there.getByRole('link', { name: 'Nursing' }).first().click();
  await expect(there.getByRole('heading', { level: 1 })).toHaveText(/Nursing/);
  await preview('ready');
  await expect(published).toHaveCount(0, { timeout: 20_000 });
  await expect(frameOf(page).getByRole('heading', { level: 1 })).toHaveText(/Nursing/);
});

test('coming back to the studio starts no preview by itself', async ({ page }) => {
  await openEntry(page);
  const button = page.getByRole('button', { name: 'Preview', exact: true });
  await button.click();
  await expect(frameOf(page).getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
  await preview('off');
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/preview')) asked.push(request.method());
  });
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeVisible();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('region', { name: 'Preview' })).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('across origins, a click opens the field and typing shows at once', async ({ page }) => {
  await openEntry(page);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const frame = frameOf(page);
  await expect(frame.getByRole('button', { name: 'Edit Summary: Degrees' })).toBeAttached({
    timeout: 20_000,
  });
  const heading = frame.getByRole('heading', { level: 1 });
  await heading.click();
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toBeFocused();
  await title.fill('Academics and more');
  await expect(heading).toHaveText('Academics and more');
});

test('the copy has no studio and no way to write the site’s files', async ({ request }) => {
  expect((await request.get(`${COPY}/`)).status()).toBe(200);
  expect((await request.get(`${COPY}/admin/`)).status()).toBe(404);
  expect((await request.get(`${COPY}/_vesper/api/manifest`)).status()).toBe(404);
});
