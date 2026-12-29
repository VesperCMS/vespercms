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

test('Preview says the copy is on its way, then shows the page beside its form', async ({
  page,
}) => {
  await openEntry(page);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const pane = page.getByRole('region', { name: 'Preview' });
  await expect(pane.getByRole('status')).toHaveText(/Getting your site ready to preview/);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG21_AA).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, at: nodes.map((n) => n.target) }))).toEqual([]);

  const heading = frameOf(page).getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Academics', { timeout: 20_000 });
  await expect(pane.getByRole('status')).toHaveCount(0);
  expect(page.frames().some((frame) => frame.url().startsWith(`${PREVIEW}/`))).toBe(true);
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
  // Node doesn't know `*.localhost`, as Chromium does.
  const copy = PREVIEW.replace('preview.studio.localhost', '127.0.0.1');
  expect((await request.get(`${copy}/`)).status()).toBe(200);
  expect((await request.get(`${copy}/admin/`)).status()).toBe(404);
  expect((await request.get(`${copy}/_vesper/api/manifest`)).status()).toBe(404);
});
