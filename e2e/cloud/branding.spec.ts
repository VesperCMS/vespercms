import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { StudioBranding } from '@vespercms/core';

/*
 * A studio in its organization's colours: the stand-in draws its page
 * with a brand, as the cloud does. Nothing here saves.
 */

const STUDIO = 'http://studio.localhost:4407';
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
/** A dark navy square with gaps around it, which would vanish on a dark page. */
const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#0b2545"/></svg>')}`;

async function open(page: Page, branding: StudioBranding): Promise<void> {
  // The stand-in reads the brand from here (scripts/hosted-studio.mjs).
  await page
    .context()
    .addCookies([
      { name: 'test-branding', value: encodeURIComponent(JSON.stringify(branding)), url: STUDIO },
    ]);
  await fetch('http://127.0.0.1:4406/__test/sign-in-as', {
    method: 'POST',
    body: JSON.stringify({ id: 'u_admin' }),
  });
  await page.goto(`${STUDIO}/`);
}

async function signIn(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeAttached();
}

async function axe(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG21_AA).analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

/** A colour as the screen has it: Chromium reports oklch() as written. */
const painted = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const context = document.createElement('canvas').getContext('2d', {
        willReadFrequently: true,
      });
      if (!context) return '';
      context.fillStyle = getComputedStyle(element).backgroundColor;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',');
    });

const LIBRARY: StudioBranding = { brand: '#701471', backgrounds: 'plain', bar: 'plain' };

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the studio wears a brand, in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, LIBRARY);
    await expect(page.getByRole('heading', { name: 'Sign in to edit this site' })).toBeVisible();
    if (colorScheme === 'light') expect(await painted(page, 'main button')).toBe('112,20,113');
    await expect(page.locator('main [data-brand-icon]')).toHaveText('P');
    await axe(page);
    await signIn(page);

    // Vesper's mark gives way to the site's letter, and the tab has it too.
    await expect(page.locator('header [data-brand-icon]')).toHaveText('P');
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /^data:image\/svg/);
    await page.goto(`${STUDIO}/#/c/blog/e/harbor-at-dawn`);
    await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(/Harbor at dawn/);
    await expect(page.getByRole('button', { name: 'Insert' }).first()).toBeVisible();
    await axe(page);
  });

  test(`the top bar takes the exact brand color, in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, {
      ...LIBRARY,
      brand: '#ffcc00',
      bar: 'brand',
      icon: { src: ICON, light: 0.02 },
    });
    await signIn(page);
    expect(await painted(page, 'header')).toBe('255,204,0');
    await expect(page.locator('header [data-brand-icon] img')).toBeVisible();
    await axe(page);
    // What opens from the bar is the page's, not the bar's.
    await page.getByRole('button', { name: /Ada Admin/ }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await axe(page);
    await page.keyboard.press('Escape');
    // A phone's editor has its own controls in the bar.
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`${STUDIO}/#/c/blog/e/harbor-at-dawn`);
    await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(/Harbor at dawn/);
    await axe(page);
  });
}
