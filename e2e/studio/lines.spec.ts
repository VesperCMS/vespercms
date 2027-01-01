import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Lines of text that link to another collection's entries (DECISIONS.md,
 * "Text can link to another collection's entries, in the site's own
 * shorthand" and "A list of short texts is edited as lines"), in Chromium on
 * astro dev over the throwaway copy of the playground.
 */

const site = fileURLToPath(new URL('../.studio-site/', import.meta.url));
const EVENT = 'src/content/events/summer-orientation.md';
const FILES = ['src/data/authors.json', EVENT];
const read = (path: string) => readFileSync(`${site}${path}`, 'utf8');
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

let before = new Map<string, string>();
test.beforeEach(async ({ page }) => {
  before = new Map(FILES.map((path) => [path, read(path)]));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/admin/#/c/events/e/summer-orientation');
  await expect(line(page, 3)).toContainText('Sam in Admissions');
});
test.afterEach(() => {
  for (const [path, text] of before) writeFileSync(`${site}${path}`, text);
});

async function axe(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG21_AA).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual(
    [],
  );
}

const line = (page: Page, number: number) =>
  page.getByRole('textbox', { name: `Good to know ${String(number)}`, exact: true });
const tools = (page: Page) => page.getByRole('toolbar', { name: 'Formatting for Good to know' });
const save = async (page: Page) => {
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Saved', { exact: false }).first()).toBeVisible();
};
/** The list as the file holds it. */
const lines = () => /goodToKnow:\n((?: {2}- .*\n)*)/.exec(read(EVENT))?.[1]?.trimEnd().split('\n');

test('links show by name, and are found by typing @', async ({ page }) => {
  await expect(line(page, 2)).toHaveText(
    'Lunch is included. Tell Ada Moreno about allergies by May 1.',
  );
  await expect(tools(page)).toHaveCount(1);

  await line(page, 3).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(line(page, 4)).toBeFocused();
  await page.keyboard.type('Ask @ad');
  const option = page.getByRole('option', { name: 'Ada Moreno' });
  await expect(option).toBeVisible();
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await expect(line(page, 4)).toBeFocused();
  await axe(page);
  await page.keyboard.press('Enter');
  await page.keyboard.type(' or a **friend**.');
  await expect(line(page, 4)).toHaveText('Ask Ada Moreno or a friend.');
  // The line people leave empty at the end isn't saved.
  await page.keyboard.press('Enter');
  await expect(line(page, 5)).toBeFocused();
  await save(page);
  expect(lines()).toEqual([
    '  - Bring a **photo ID** for your student card.',
    '  - Lunch is included. Tell [[person:ada-moreno]] about allergies by May 1.',
    '  - Families can ask [[person:sam-okafor|Sam in Admissions]] for a tour.',
    '  - Ask [[person:ada-moreno]] or a **friend**.',
  ]);
});

test('the button links the words selected, and a link says other words', async ({ page }) => {
  await line(page, 1).click();
  await page.keyboard.press('Home');
  // One letter at a time, as a person holds the key: the editor reads each
  // move of the selection a moment after the browser makes it.
  for (let i = 1; i <= 'Bring'.length; i++) {
    await page.keyboard.press('Shift+ArrowRight');
    await expect
      .poll(() => page.evaluate(() => String(window.getSelection())))
      .toBe('Bring'.slice(0, i));
  }
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await expect(tools(page).getByRole('button', { name: 'Bold' })).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(tools(page).getByRole('button', { name: 'Person' })).toBeFocused();
  await page.keyboard.press('Enter');
  const search = page.getByRole('combobox', { name: 'Search people' });
  await expect(search).toBeFocused();
  await page.keyboard.type('oka');
  await expect(page.getByRole('option', { name: 'Sam Okafor' })).toBeVisible();
  await axe(page);
  await page.keyboard.press('Enter');
  await expect(line(page, 1)).toBeFocused();

  // By keyboard: onto the link, then Enter.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  const words = page.getByRole('textbox', { name: 'Words shown' });
  await expect(words).toHaveValue('Bring');
  await axe(page);
  await words.fill('Carry');
  await page.keyboard.press('Enter');
  await expect(line(page, 1)).toHaveText('Carry a photo ID for your student card.');
  await expect(line(page, 1)).toBeFocused();

  // And by pointer: other words gone, then the link itself.
  await line(page, 3).getByText('Sam in Admissions').click();
  await page.getByRole('button', { name: 'Remove link' }).click();
  await expect(line(page, 3)).toHaveText('Families can ask Sam in Admissions for a tour.');
  await save(page);
  expect(lines()?.[0]).toBe(
    '  - "[[person:sam-okafor|Carry]] a **photo ID** for your student card."',
  );
  expect(lines()?.[2]).toBe('  - Families can ask Sam in Admissions for a tour.');
});

test('an entry that isn’t there is added beside the form, and goes into the text', async ({
  page,
}) => {
  await line(page, 1).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Ask @Zed Quill');
  const add = page.getByRole('option', { name: 'Add “Zed Quill” to people' });
  await expect(add).toBeVisible();
  // Nothing matched, so Enter alone wouldn't open a form.
  await expect(add).toHaveAttribute('aria-selected', 'false');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const form = page.locator('[data-form="1"]');
  await expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('Zed Quill');
  await form.getByRole('textbox', { name: 'Email' }).fill('zed@example.com');
  await form.getByRole('button', { name: 'Add this person' }).click();
  await expect(line(page, 1)).toHaveText(/card\. Ask Zed Quill$/);
  await expect(line(page, 1)).not.toContainText('not found');
});

test('lines split, join the keys between them, and take a pasted list', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await line(page, 2).click();
  await page.keyboard.press('Home');
  for (let i = 0; i < 'Lunch is included.'.length; i++) await page.keyboard.press('ArrowRight');
  // The browser tells the editor where the cursor went a moment later than a key this soon.
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  await expect(line(page, 2)).toHaveText('Lunch is included.');
  await expect(line(page, 3)).toHaveText('Tell Ada Moreno about allergies by May 1.');
  await expect(line(page, 3)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(line(page, 2)).toBeFocused();

  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(line(page, 3)).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(line(page, 2)).toBeFocused();
  await expect(line(page, 5)).toHaveCount(0);

  await page.evaluate(() =>
    navigator.clipboard.writeText(' Free.\n- 2 * 3 rooms\n\n• See [[person:sam-okafor]]\n'),
  );
  await page.keyboard.press('End');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(line(page, 4)).toHaveText('See Sam Okafor');
  await expect(line(page, 4)).toBeFocused();
  await save(page);
  expect(lines()?.slice(1, 5)).toEqual([
    '  - Lunch is included. Free.',
    '  - 2 \\* 3 rooms',
    '  - See [[person:sam-okafor]]',
    '  - Tell [[person:ada-moreno]] about allergies by May 1.',
  ]);
});
