import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Earlier versions and deleted entries (DECISIONS.md, "History comes from
 * git in every mode"), on astro dev over the throwaway copy of the
 * playground, which is a repository with a past (scripts/studio-site.mjs).
 */

const site = fileURLToPath(new URL('../.studio-site/', import.meta.url));
const POST = `${site}src/content/blog/notes-from-the-field.md`;
const PICTURE = `${site}src/assets/blog/field-notebook.jpg`;
const SALE = `${site}src/content/events/book-sale.md`;
const FORM = `${site}src/forms/borrow.yaml`;
const SURVEY = `${site}src/forms/summer-survey.yaml`;
const read = (path: string) => readFileSync(path, 'utf8');
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function axe(page: Page): Promise<void> {
  // Not into the form preview's frame, which has no scripts of ours to answer it.
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG21_AA)
    .exclude('iframe')
    .exclude('astro-dev-toolbar')
    // React Aria's announcer names a pressed button by its id, for a few seconds after it's gone.
    .exclude('[data-live-announcer]')
    .analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

let before = { post: '', form: '' };
test.beforeEach(async ({ context, baseURL }) => {
  before = { post: read(POST), form: read(FORM) };
  const origin = baseURL ?? '';
  await context.route('**/*', (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  );
});
// Every test leaves the site as it found it, so a retry starts from the same files.
test.afterEach(() => {
  writeFileSync(POST, before.post);
  writeFileSync(FORM, before.form);
  for (const path of [PICTURE, SALE, SURVEY]) rmSync(path, { force: true });
});

async function openHistory(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: `More actions for ${title}` }).click();
  await page.getByRole('menuitem', { name: 'History' }).click();
}

test('an earlier version shows beside its history, and comes back with its picture', async ({
  page,
}) => {
  await page.goto('/admin/#/c/blog/e/notes-from-the-field');
  await openHistory(page, 'Notes from the field');
  const pane = page.getByRole('region', { name: 'History' });
  await expect(pane.getByRole('heading', { name: 'History' })).toBeFocused();
  await expect(pane.getByRole('listitem')).toHaveCount(2);
  await expect(pane.getByRole('listitem').first()).toContainText('Sam Ortiz');

  // By keyboard alone, from the heading: past Close to the second version.
  const older = pane.getByRole('button', { name: /^October 1,/ });
  await page.keyboard.press('Tab');
  await expect(pane.getByRole('button', { name: 'Close History' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(older).toBeFocused();
  await expect(older).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(older).toHaveAttribute('aria-current', 'true');

  const main = page.getByRole('main');
  await expect(main.getByText(/^Different from now: Title, Summary, Hero/)).toBeVisible();
  await expect(main.getByRole('textbox', { name: 'Summary' })).toBeDisabled();
  await expect(main.getByText('Now: Three weeks of survey work')).toBeVisible();
  await expect(main.getByText(/^Added since: Count first/)).toBeVisible();
  // Its picture was deleted since: it's shown from the version, and isn't in the site yet.
  await expect
    .poll(() =>
      main
        .locator('img[src*="field-notebook"]')
        .first()
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(existsSync(PICTURE)).toBe(false);
  await axe(page);

  await page.getByRole('button', { name: 'Restore this version' }).click();
  // The year is said once it isn't this year's.
  await expect(page.getByText(/^This is the version of October 1(, \d{4})?\./)).toBeFocused();
  expect(read(POST)).toBe(before.post);
  await axe(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => read(POST)).toContain('A first look at the notebook.');
  expect(read(POST)).toContain('This post was shorter once.');
  // Whether it's on the site isn't the version's to change.
  expect(read(POST)).toMatch(/^draft: true\r?$/m);
  const first = execFileSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { cwd: site });
  const was = execFileSync(
    'git',
    ['show', `${first.toString().trim()}:src/assets/blog/field-notebook.jpg`],
    { cwd: site, maxBuffer: 1 << 26 },
  );
  expect(readFileSync(PICTURE).equals(was)).toBe(true);

  await pane.getByRole('button', { name: 'Close History' }).click();
  await expect(page.getByRole('button', { name: 'More actions for Field notes' })).toBeFocused();
});

test('on a phone, the history and a version take the screen in turn', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/admin/#/c/blog/e/notes-from-the-field');
  await openHistory(page, 'Notes from the field');
  await expect(page.getByRole('heading', { level: 1, name: 'History' })).toBeFocused();
  await axe(page);
  await page.getByRole('button', { name: /^October 1,/ }).click();
  await expect(page.getByText(/^Different from now/)).toBeVisible();
  await axe(page);
  // Nothing is wider than the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: 'Notes from the field' }).click();
  await expect(page.getByRole('textbox', { name: 'Summary' })).toBeEnabled();
});

test('a deleted event is listed, and comes back byte for byte', async ({ page }) => {
  await page.goto('/admin/#/c/events');
  await page.getByRole('button', { name: /^Show/ }).click();
  await page.getByRole('menuitemradio', { name: 'Deleted' }).click();
  await page.getByRole('link', { name: /^Used book sale/ }).click();
  await expect(page.getByText(/as it was when Sam Ortiz deleted it/)).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Restore this event' }).click();
  await expect(page.getByText('This event is back, in its file on this computer.')).toBeFocused();
  const was = execFileSync('git', ['show', 'HEAD~1:src/content/events/book-sale.md'], {
    cwd: site,
  });
  expect(readFileSync(SALE).equals(was)).toBe(true);
  await page.goto('/admin/#/c/events/deleted');
  await expect(page.getByText('No events have been deleted.')).toBeVisible();
  await page.goto('/admin/#/c/pages/deleted');
  await expect(page.getByText('No pages have been deleted.')).toBeVisible();
  await axe(page);
});

test('a form has earlier versions, and a deleted one comes back', async ({ page }) => {
  await page.goto('/admin/#/forms/f/borrow');
  await openHistory(page, 'Borrow from another library');
  await page.getByRole('button', { name: /^October 1,/ }).click();
  await expect(page.getByText('Different from now: Form name.')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => read(FORM)).toContain('title: Borrow a book\n');
  // Leaving while the save is still under way would be held back.
  await expect(page.getByText('Saved just now')).toBeVisible();
  // The comment and every question are as they were.
  expect(read(FORM)).toBe(before.form.replace(/^title: .*$/m, 'title: Borrow a book'));

  await page.goto('/admin/#/forms/deleted');
  await page.getByRole('link', { name: /^Summer survey/ }).click();
  await axe(page);
  await page.getByRole('button', { name: 'Restore this form' }).click();
  await expect(page.getByText('This form is back, in its file on this computer.')).toBeFocused();
  expect(read(SURVEY)).toContain('title: Summer survey');
});
