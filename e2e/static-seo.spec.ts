import { expect, test, type Page } from '@playwright/test';

/*
 * <Seo> in the built playground: what search engines and shared links read.
 * One post has words of its own on its SEO tab; the other leaves it empty.
 */

const meta = (page: Page, name: string) =>
  page.locator(`head meta[name="${name}"], head meta[property="${name}"]`);

test('an entry’s SEO fields win over its own title and summary', async ({ page }) => {
  await page.goto('/blog/2026/winter-market/');
  await expect(page).toHaveTitle('Winter market dates and stalls · Vesper playground');
  await expect(page.locator('h1')).toHaveText('The winter market opens');
  await expect(meta(page, 'description')).toHaveAttribute('content', /^When the winter market/);
  // The site's name has its own tag, so a shared link's title goes without it.
  await expect(meta(page, 'og:title')).toHaveAttribute('content', 'Winter market dates and stalls');
  await expect(meta(page, 'og:site_name')).toHaveAttribute('content', 'Vesper playground');
  // No share image of its own: the post's picture.
  await expect(meta(page, 'og:image')).toHaveAttribute('content', /market\..*\.jpe?g$/);
  await expect(meta(page, 'og:image:alt')).toHaveAttribute('content', /three market stalls/);
  await expect(meta(page, 'robots')).toHaveCount(0);
});

test('without any, the page’s own words are used', async ({ page }) => {
  await page.goto('/blog/harbor-at-dawn/');
  await expect(page).toHaveTitle('Harbor at dawn · Vesper playground');
  await expect(meta(page, 'description')).toHaveCount(1);
  await expect(page.locator('head title')).toHaveCount(1);
});

test('a page kept out of search engines says so', async ({ page }) => {
  await page.goto('/404.html');
  await expect(meta(page, 'robots')).toHaveAttribute('content', 'noindex');
});
