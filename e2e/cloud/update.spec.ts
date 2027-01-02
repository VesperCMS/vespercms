import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * A studio left open while the cloud deploys a newer one (DECISIONS.md, "An
 * open studio notices it was updated"): `build.json` answers another build,
 * and the files this one hasn't loaded yet are gone.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';

async function signIn(page: Page, route = ''): Promise<void> {
  await fetch(`${CLOUD}/__test/sign-in-as`, {
    method: 'POST',
    body: JSON.stringify({ id: 'u_admin' }),
  });
  await page.goto(`${STUDIO}/${route}`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeAttached();
}

async function deploy(page: Page): Promise<void> {
  await page.route('**/_studio/build.json', (route) => route.fulfill({ json: { build: 'newer' } }));
  await page.route('**/_studio/chunks/**', (route) => route.fulfill({ status: 404, body: '' }));
}

/**
 * The minute an update is given to settle passes at once. Not the page's whole
 * clock: a proof from a minute ahead of the cloud's time signs the editor out.
 */
async function hurry(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((run: () => void, ms?: number) =>
      later(run, ms === 60_000 ? 50 : ms)) as typeof window.setTimeout;
  });
}

/** What a tab coming back into view does. */
async function comeBack(page: Page): Promise<void> {
  const asked = page.waitForResponse('**/_studio/build.json');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await asked;
}

const notice = (page: Page) => page.getByRole('region', { name: 'Studio update' });

test('offers a refresh, and puts back what was typed in a new entry', async ({ page }) => {
  await hurry(page);
  await signIn(page, '#/c/blog/new');
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toBeVisible();
  await deploy(page);
  await comeBack(page);
  await expect(notice(page)).toContainText('The studio was updated.');
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)])).toEqual([]);

  // Typed and refreshed at once, before the form's own copy is written.
  await title.fill('Typed before the refresh');
  await page.unroute('**/_studio/build.json');
  await page.unroute('**/_studio/chunks/**');
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    void dialog.accept();
  });
  const loaded = page.waitForEvent('load');
  await notice(page).getByRole('button', { name: 'Refresh' }).press('Enter');
  await loaded;
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(
    'Typed before the refresh',
  );
  expect(asked).toEqual([]);
  await expect(notice(page)).toHaveCount(0);
});

test('asks first when something couldn’t be kept', async ({ page }) => {
  await hurry(page);
  await signIn(page, '#/admin/people/invite');
  const email = page.getByRole('textbox', { name: /email/i });
  await expect(email).toBeVisible();
  await deploy(page);
  await comeBack(page);
  await email.fill('new@example.edu');
  await notice(page).getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Refresh without saving?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(email).toHaveValue('new@example.edu');
  await notice(page).getByRole('button', { name: 'Not now' }).click();
  await expect(notice(page)).toHaveCount(0);
});

test('a part whose files are gone says why, and the refresh opens it', async ({ page }) => {
  await signIn(page);
  await deploy(page);
  await page.evaluate(() => {
    location.hash = '#/c/blog/e/harbor-at-dawn';
  });
  const part = page.getByRole('alert').filter({ hasText: 'The studio was updated since' });
  await expect(part).toBeVisible();
  await expect(notice(page)).toContainText('part of this older one can’t be opened');
  await page.unroute('**/_studio/build.json');
  await page.unroute('**/_studio/chunks/**');
  await part.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue(/.+/);
  await expect(part).toHaveCount(0);
});

test('a studio opened mid-update says so instead of a blank page', async ({ page }) => {
  await page.route('**/_studio/chunks/**', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto(`${STUDIO}/`);
  await expect(page.getByRole('alert')).toContainText('The studio couldn’t be loaded.');
  await page.unroute('**/_studio/chunks/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Vesper' })).toBeVisible();
});
