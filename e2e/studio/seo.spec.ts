import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * The SEO tab (`fields.seo()`), in a real browser and by keyboard. Nothing
 * here saves, so the site copy is never changed.
 */

const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function expectAccessible(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const { violations } = await new AxeBuilder({ page })
      .withTags(WCAG21_AA)
      .exclude('astro-dev-toolbar')
      .analyze();
    expect(
      violations.map(({ id, nodes }) => ({ id, colorScheme, targets: nodes.map((n) => n.target) })),
    ).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

test.beforeEach(async ({ context, baseURL }) => {
  const origin = baseURL ?? '';
  await context.route('**/*', (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
});

test('the SEO tab previews the search result as it’s typed', async ({ page }) => {
  await page.goto('/admin/#/c/blog/e/harbor-at-dawn');
  const content = page.getByRole('tab', { name: 'Content' });
  await expect(content).toBeVisible({ timeout: 20_000 });

  // By keyboard: along the tabs, then into the panel's fields in order.
  await content.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'SEO' })).toBeFocused();
  const result = page.getByRole('figure', { name: 'About how it looks in search results' });
  await expect(result).toContainText('Harbor at dawn · Vesper playground');
  await expect(result).toContainText('/blog/harbor-at-dawn');
  await expectAccessible(page);

  const title = page.getByRole('textbox', { name: /^Search title/ });
  await title.focus();
  await page.keyboard.type('Where to watch the sunrise');
  await expect(result).toContainText('Where to watch the sunrise · Vesper playground');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: /^Search description/ })).toBeFocused();
  await page.keyboard.type('The five best spots on the harbor wall, and when to be there.');
  await expect(result).toContainText('The five best spots');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/seo-tab.png` });

  await page.getByRole('switch', { name: 'Hide from search engines' }).focus();
  await page.keyboard.press('Space');
  await expect(result).toContainText('Search engines are asked to leave this page out.');
  await expectAccessible(page);
});

test('the SEO tab fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin/#/c/blog/e/harbor-at-dawn');
  await page.getByRole('tab', { name: 'SEO' }).click({ timeout: 20_000 });
  await expect(page.getByRole('figure')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/seo-phone.png` });
});
