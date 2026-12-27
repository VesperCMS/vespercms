import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { keys } from './keys.ts';

/*
 * The site's page beside the entry's form, clicked to edit (spec §6.12), in
 * local mode over the playground's copy (scripts/studio-site.mjs).
 */

const site = fileURLToPath(new URL('../.studio-site/', import.meta.url));
const ACADEMICS = 'src/content/pages/academics/index.md';
const STRICT = 'src/pages/strict.astro';
const DOC = 'src/content/docs/getting-started.mdoc';
const before = new Map<string, Buffer | null>();

test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(() => {
  for (const path of [ACADEMICS, STRICT, DOC])
    before.set(path, existsSync(site + path) ? readFileSync(site + path) : null);
});
test.afterEach(() => {
  for (const [path, bytes] of before) {
    if (bytes === null) rmSync(site + path, { force: true });
    else writeFileSync(site + path, bytes);
  }
});

const frameOf = (page: Page) => page.frameLocator('iframe[title^="Preview of"]');

async function openPreview(page: Page) {
  await page.goto('/admin/#/c/pages/e/academics');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  // The overlay's buttons are there once the page can be clicked.
  await expect(frameOf(page).getByRole('button', { name: 'Edit Summary: Degrees' })).toBeAttached();
}

test('clicking text on the page opens its field, typing shows at once, and a save redraws it', async ({
  page,
}) => {
  await openPreview(page);
  const heading = frameOf(page).getByRole('heading', { level: 1 });
  await heading.click();
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toBeFocused();
  await title.fill('Academics and more');
  await expect(heading).toHaveText('Academics and more');
  expect(readFileSync(site + ACADEMICS, 'utf8')).not.toContain('Academics and more');
  await page.keyboard.press(keys.save);
  await expect(page.getByText('Saved just now')).toBeVisible();
  // The browser tab's title comes only from the page being drawn again.
  await expect
    .poll(() =>
      page
        .frames()
        .find((f) => f.url().endsWith('/academics/'))
        ?.title()
        .catch(() => ''),
    )
    .toContain('Academics and more');
  await expect(heading).toHaveText('Academics and more');
});

test('a paragraph opens the body there, and a link’s text opens the page it names', async ({
  page,
}) => {
  await openPreview(page);
  await frameOf(page).getByText('our largest program').click();
  await expect(page.locator('#entry-body')).toBeFocused();
  await expect
    .poll(() => page.evaluate(() => window.getSelection()?.anchorNode?.textContent ?? ''))
    .toContain('Start with');
  // The child page's title is its own entry's: its form opens, and the page stays.
  await frameOf(page)
    .getByRole('region', { name: 'In this section' })
    .getByRole('link', { name: 'Nursing' })
    .click();
  await expect(page).toHaveURL(/#\/c\/pages\/e\/academics%2Fnursing$/);
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeFocused();
  await expect(frameOf(page).getByRole('heading', { level: 1 })).toHaveText('Academics');
});

test('in Markdoc, a click goes to the paragraph or tag under it, not the top of the body', async ({
  page,
}) => {
  await page.goto('/admin/#/c/docs/e/getting-started');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const frame = frameOf(page);
  await expect(frame.getByRole('button', { name: /^Edit Body/ })).toBeAttached();
  // Markdoc draws the whole body inside one <article>.
  const paragraph = frame.getByText('Run one command in your Astro project');
  const outline = frame.locator('vesper-preview-overlay .box');
  const cursorIn = () =>
    page.evaluate(() => {
      const at = window.getSelection()?.anchorNode;
      return (at instanceof Element ? at : at?.parentElement)?.closest('p, li, h2')?.textContent;
    });
  await paragraph.hover();
  const [around, words] = [await outline.boundingBox(), await paragraph.boundingBox()];
  expect(around?.height).toBeLessThan((words?.height ?? 0) + 20);
  await paragraph.click();
  await expect(page.locator('#entry-body')).toBeFocused();
  await expect.poll(cursorIn).toContain('Run one command');
  await frame.getByText('Astro 6 or 7').click();
  await expect.poll(cursorIn).toContain('Astro 6 or 7');
});

test('text that ends in punctuation is outlined whole and still changes as it’s typed', async ({
  page,
}) => {
  writeFileSync(
    site + ACADEMICS,
    readFileSync(site + ACADEMICS, 'utf8').replace(/^title: .*$/m, 'title: Learn with us!'),
  );
  await page.goto('/admin/#/c/pages/e/academics');
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const heading = frameOf(page).getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Learn with us!');
  await expect(
    frameOf(page).getByRole('button', { name: 'Edit Title: Learn with us' }).first(),
  ).toBeAttached();
  // Its far end is past the words, and still the heading's own.
  const size = await heading.boundingBox();
  await heading.click({ position: { x: (size?.width ?? 0) - 5, y: 5 } });
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toBeFocused();
  await title.press('End');
  await title.pressSequentially(' Today');
  await expect(heading).toHaveText('Learn with us! Today');
  await title.fill('Learn with us?');
  await expect(heading).toHaveText('Learn with us?');
});

test('by keyboard: each place has a button; and with clicking off, links work', async ({
  page,
}) => {
  await openPreview(page);
  const button = frameOf(page).getByRole('button', { name: 'Edit Summary: Degrees' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Summary (optional)' })).toBeFocused();
  await page.getByRole('button', { name: 'Click to edit' }).click();
  await expect(button).toBeHidden();
  await frameOf(page)
    .getByRole('region', { name: 'In this section' })
    .getByRole('link', { name: 'Nursing' })
    .click();
  await expect(frameOf(page).getByRole('heading', { level: 1 })).toHaveText('Nursing');
});

test('passes axe, stays on across a reload, and needs room', async ({ page }) => {
  await openPreview(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('astro-dev-toolbar')
    .analyze();
  expect(violations.map(({ id, nodes }) => ({ id, at: nodes.map((n) => n.target) }))).toEqual([]);
  await page.reload();
  await expect(frameOf(page).getByRole('heading', { level: 1 })).toHaveText('Academics');
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(page.getByRole('button', { name: 'Preview', exact: true })).toHaveCount(0);
  await expect(page.locator('iframe[title^="Preview of"]')).toHaveCount(0);
});

test('a page whose code can’t take marked text is shown plain, and outside the preview nothing changes', async ({
  page,
  request,
}) => {
  writeFileSync(
    site + STRICT,
    [
      '---',
      "import { getEntry } from 'vesper:content';",
      "const page = await getEntry('pages', 'academics');",
      "if (page?.data.title !== 'Academics') throw new Error('not the title');",
      '---',
      '<html lang="en"><head><title>Strict</title></head><body><h1>{page.data.title}</h1></body></html>',
    ].join('\n'),
  );
  await openPreview(page);
  await expect.poll(async () => (await request.get('/strict/')).status()).toBe(200);
  await page
    .locator('iframe[title^="Preview of"]')
    .evaluate((frame: HTMLIFrameElement) => frame.contentWindow?.location.assign('/strict/'));
  await expect(frameOf(page).getByRole('heading', { level: 1 })).toHaveText('Academics');
  await expect(page.getByText('This page can’t be clicked to edit')).toBeVisible();
  // A plain visit, after previews: no marks, no comments, no overlay.
  const plain = await (await request.get('/academics/')).text();
  expect(plain).not.toMatch(/[\u2061-\u2064]|vesper:\d|preview-overlay/);
});
