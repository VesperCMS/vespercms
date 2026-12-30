import { rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/*
 * A list of hundreds draws only the rows in view (DECISIONS.md, "A long list
 * draws only the rows in view"), in Chromium, since what's in view needs a
 * layout. The keyboard still reaches every entry, and the list is where it
 * was left. 150 posts are added to the throwaway copy, and removed after.
 */

const site = fileURLToPath(new URL('../.studio-site/', import.meta.url));
const files = Array.from(
  { length: 150 },
  (_, i) => `${site}src/content/blog/filler-${String(i + 1).padStart(3, '0')}.md`,
);

test.beforeAll(() => {
  files.forEach((file, i) => {
    const day = new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
    writeFileSync(
      file,
      `---\ntitle: Filler ${String(i + 1).padStart(3, '0')}\nsummary: One of many.\nauthor: ada-moreno\ncategory: news\npublishedAt: ${day}\n---\nText.\n`,
    );
  });
});
test.afterAll(() => {
  for (const file of files) rmSync(file, { force: true });
});

test('a long list draws the rows in view, and the keyboard reaches them all', async ({ page }) => {
  await page.goto('/admin/#/c/blog');
  const pane = page.getByRole('main', { name: 'Blog posts' });
  const grid = pane.getByRole('treegrid', { name: 'Blog posts' });
  const rows = grid.getByRole('row');
  const focused = grid.locator('[role=row]:focus');
  // Astro reads the added files first, on a server that may have only just started.
  await expect(rows.first()).toBeVisible({ timeout: 20_000 });
  expect(await rows.count()).toBeLessThan(60);
  const size = Number(await rows.first().getAttribute('aria-setsize'));
  expect(size).toBeGreaterThan(150);

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('astro-dev-toolbar')
    .analyze();
  expect(violations).toEqual([]);

  // Newest first, so the first filler is the last row.
  await rows.first().focus();
  await page.keyboard.press('End');
  await expect(focused).toHaveAttribute('aria-posinset', String(size));
  await expect(focused).toContainText('Filler 001');
  await expect(focused).toBeInViewport();
  await page.keyboard.press('ArrowUp');
  await expect(focused).toContainText('Filler 002');
  await page.keyboard.press('Home');
  await expect(focused).toHaveAttribute('aria-posinset', '1');
  await page.keyboard.type('filler 075');
  await expect(focused).toContainText('Filler 075');
  await expect(focused).toBeInViewport();

  // Searched, then whole again.
  const search = pane.getByRole('searchbox', { name: 'Search' });
  // The date in a row counts too, so "12" would also find March 12.
  await search.fill('filler 120');
  await expect(rows).toHaveCount(1);
  await search.fill('');
  await expect(rows.first()).toHaveAttribute('aria-setsize', String(size));

  // Left partway down and come back to, it's where it was.
  await pane.evaluate((element) => {
    element.scrollTop = 4000;
  });
  await expect(grid.getByRole('row', { name: /^Filler 0[78]/ }).first()).toBeInViewport();
  await page.evaluate(() => {
    location.hash = '#/c/docs';
  });
  await expect(page.getByRole('main', { name: 'Docs' })).toBeVisible();
  await page.evaluate(() => {
    location.hash = '#/c/blog';
  });
  await expect(pane.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(rows.first()).toBeVisible();
  expect(await pane.evaluate((element) => element.scrollTop)).toBe(4000);

  // A row opens its entry, and the list stays where it was beside it.
  const row = rows.filter({ hasText: 'Filler' }).nth(8);
  const name = ((await row.innerText()).split('\n')[0] ?? '').trim();
  await row.click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(name);
  await expect(
    page.getByRole('navigation', { name: 'Blog posts' }).getByRole('row', { name: /open now$/ }),
  ).toBeInViewport();
});
