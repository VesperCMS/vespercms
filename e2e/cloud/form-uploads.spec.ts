import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Files sent with a form (Phase 6b, D21), on the playground's borrow form
 * against the fake cloud: a 10 MB PDF with JavaScript and without, a kind
 * the question doesn't take, and the download from Submissions.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';
const LIMIT = 10 * 1024 * 1024;

/** A file that begins as a PDF does, of exactly `size` bytes. */
const pdf = (name: string, size = 2000) => {
  const buffer = Buffer.alloc(size);
  buffer.write('%PDF-1.7\n');
  return { name, mimeType: 'application/pdf', buffer };
};
const program = { name: 'setup.exe', mimeType: 'application/pdf', buffer: Buffer.from('MZ') };

async function control(path: string, body: unknown): Promise<void> {
  await fetch(`${CLOUD}/__test/${path}`, { method: 'POST', body: JSON.stringify(body) });
}
async function latest(): Promise<Record<string, unknown>> {
  const state = (await (await fetch(`${CLOUD}/__test/state`)).json()) as {
    forms: { submissions: { form: string; values: Record<string, unknown> }[] };
  };
  return state.forms.submissions.find((one) => one.form === 'borrow')?.values ?? {};
}
async function axe(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}
async function fill(page: Page): Promise<void> {
  await page.getByLabel(/^Library card number/).fill('21991000000001');
  await page.getByRole('radio', { name: 'Book' }).check();
  await page.getByLabel(/^Book title/).fill('A Room of One’s Own');
}
const FILES = 'A picture or scan of the listing';

test.beforeEach(async () => {
  await control('forms', { reset: true, kill: false, keys: { resend: false, akismet: false } });
});

test('a 10 MB PDF is sent with JavaScript, and what can’t be sent is said before it’s sent', async ({
  page,
}) => {
  await page.goto('/borrow/');
  const files = page.getByLabel(FILES);
  await expect(files).toHaveAccessibleDescription(/^Up to 3 files, 10 MB each\./);
  await axe(page);
  await fill(page);
  await files.setInputFiles([program, pdf('Large.pdf', LIMIT + 1)]);
  let posts = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST') posts += 1;
  });
  await page.getByRole('button', { name: 'Send request' }).click();
  const summary = page.locator('[data-vesper-form-summary]');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('link')).toHaveText([
    `${FILES}: “setup.exe” isn’t a kind of file you can send here. Choose JPG, PNG, GIF, WebP, HEIC or PDF.`,
  ]);
  expect(posts).toBe(0);
  await axe(page);
  await summary.getByRole('link').click();
  await expect(files).toBeFocused();

  await files.setInputFiles(pdf('Listing.pdf', LIMIT));
  await expect(files).not.toHaveAttribute('aria-invalid');
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page.locator('#vesper-form-borrow-sent')).toBeFocused({ timeout: 20_000 });
  expect((await latest()).pictures).toEqual([
    expect.objectContaining({ name: 'Listing.pdf', size: LIMIT, type: 'application/pdf' }),
  ]);
});

test('and without it, where a refused file comes back to a page that links to the question', async ({
  browser,
  page: checker,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: 'http://127.0.0.1:4407',
  });
  const page = await context.newPage();
  await page.goto('/borrow/');
  await fill(page);
  await page.getByLabel(FILES).setInputFiles(program);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page).toHaveURL(`${CLOUD}/api/forms/site_playground/borrow`);
  await expect(
    page.getByRole('link', { name: /“setup.exe” isn’t a kind of file/ }),
  ).toHaveAttribute('href', /#vesper-form-borrow-pictures$/);
  await expect(page.getByLabel(/^Book title/)).toHaveValue('A Room of One’s Own');
  await expect(page.getByLabel(FILES)).toHaveAccessibleDescription(/Choose your files again/);
  await checker.setContent(await page.content());
  await axe(checker);

  // Sent again from there, 10 MB and all.
  await page.getByLabel(FILES).setInputFiles([pdf('Page 1.pdf', LIMIT), pdf('Page 2.pdf')]);
  await page.getByRole('button', { name: 'Send request' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4407/borrow/#vesper-form-borrow-sent', {
    timeout: 20_000,
  });
  expect((await latest()).pictures).toEqual([
    expect.objectContaining({ name: 'Page 1.pdf', size: LIMIT }),
    expect.objectContaining({ name: 'Page 2.pdf' }),
  ]);
  await context.close();
});

test('the form fits 320 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/borrow/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('someone who handles the form downloads it, by keyboard', async ({ page }) => {
  await control('sign-in-as', { id: 'u_admin' });
  await page.goto(`${STUDIO}/#/forms/f/borrow`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await page.locator('a[href*="#/forms/f/borrow/s/"]').first().click();
  const button = page.getByRole('button', { name: 'Download Page 2.pdf' });
  await expect(button).toBeVisible();
  await axe(page);
  await button.focus();
  const coming = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  const download = await coming;
  expect(download.suggestedFilename()).toBe('Page 2.pdf');
  expect(readFileSync(await download.path()).equals(pdf('Page 2.pdf').buffer)).toBe(true);
  // The studio is still there: a download never leaves it.
  await expect(button).toBeVisible();
});
