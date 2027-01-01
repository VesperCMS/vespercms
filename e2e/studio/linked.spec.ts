import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * A new item opened from a relation field, in a pane beside the entry
 * (DECISIONS.md, "A linked item opens beside its entry"), in Chromium on
 * astro dev over the throwaway copy of the playground.
 */

const site = fileURLToPath(new URL('../.studio-site/', import.meta.url));
const FILES = ['src/data/authors.json', 'src/content/blog/harbor-at-dawn.md'];
const read = (path: string) => readFileSync(`${site}${path}`, 'utf8');
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

let before = new Map<string, string>();
test.beforeEach(() => {
  before = new Map(FILES.map((path) => [path, read(path)]));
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

const form = (page: Page, depth: number) => page.locator(`[data-form="${String(depth)}"]`);

test('a new author is added from the post by keyboard, and picked once saved', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/admin/#/c/blog/e/harbor-at-dawn');
  const author = form(page, 0).getByRole('combobox', { name: /^Author/ });
  await expect(author).toHaveValue('Ada Moreno');
  await author.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Zed Quill');
  await expect(page.getByRole('option', { name: 'Add “Zed Quill”' })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');

  // Its form is beside the post's, with the name filled in and focused.
  const name = form(page, 1).getByRole('textbox', { name: 'Name' });
  await expect(name).toHaveValue('Zed Quill');
  await expect(name).toBeFocused();
  await expect(form(page, 0)).toBeVisible();
  // What it is comes from the field, not the collection's name (People).
  await expect(page.getByRole('heading', { level: 1, name: 'New Author entry' })).toBeAttached();
  await axe(page);
  // The post hasn't changed: nothing is picked until the author exists.
  expect(read(FILES[0] ?? '')).toBe(before.get(FILES[0] ?? ''));

  await form(page, 1).getByRole('textbox', { name: 'Email' }).fill('zed@example.com');
  // Ctrl+S in the author's form is its one button: it saves the author and only that,
  // picks it, and closes the pane.
  await expect(form(page, 1).getByRole('button', { name: 'Add this author' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(author).toHaveValue('Zed Quill');
  expect(read(FILES[0] ?? '')).toContain('Zed Quill');
  expect(read(FILES[1] ?? '')).toBe(before.get(FILES[1] ?? ''));
  await expect(form(page, 1)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add to People for Author' })).toBeFocused();

  await author.focus();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => read(FILES[1] ?? '')).toContain('author: zed-quill');
});

test('closing an unsaved item asks, and leaves nothing behind', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/admin/#/c/blog/e/harbor-at-dawn');
  await page.getByRole('button', { name: 'Add to People for Author' }).click();
  await form(page, 1).getByRole('textbox', { name: 'Name' }).fill('Nobody');
  await form(page, 1)
    .getByRole('button', { name: /^Close/ })
    .click();
  const ask = page.getByRole('alertdialog', { name: 'Close without saving?' });
  await axe(page);
  await ask.getByRole('button', { name: 'Keep editing' }).click();
  await expect(form(page, 1).getByRole('textbox', { name: 'Name' })).toHaveValue('Nobody');
  await form(page, 1)
    .getByRole('button', { name: /^Close/ })
    .click();
  await ask.getByRole('button', { name: 'Close without saving' }).click();
  await expect(form(page, 1)).toHaveCount(0);
  for (const [path, text] of before) expect(read(path)).toBe(text);
});

test('on a phone the item takes the screen, with a way back to what was typed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/admin/#/c/blog/e/harbor-at-dawn');
  await form(page, 0).getByRole('textbox', { name: 'Title' }).fill('Harbor at dusk');
  await page
    .getByRole('button', { name: /^Open / })
    .first()
    .click();
  await expect(form(page, 1)).toBeVisible();
  await expect(form(page, 0)).toBeHidden();
  await axe(page);
  await page.getByRole('button', { name: 'Back to the entry' }).click();
  await expect(form(page, 0).getByRole('textbox', { name: 'Title' })).toHaveValue('Harbor at dusk');
});

test('linked items are rows: one opens from its name, and moves by drag, keyboard and menu', async ({
  page,
}) => {
  const post = FILES[1] ?? '';
  writeFileSync(
    `${site}${post}`,
    read(post).replace('  - welcome\n', '  - welcome\n  - notes-from-the-field\n'),
  );
  const related = () => /^related:\n((?: {2}- .*\n)+)/m.exec(read(post))?.[1];
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/admin/#/c/blog/e/harbor-at-dawn');
  const list = page.getByRole('group', { name: /^Related/ });
  const rows = list.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toHaveText('Notes from the field');
  await list.scrollIntoViewIfNeeded();
  await axe(page);

  // By the handle: the pointer's alone, so it's found by what it is.
  const first = await rows.nth(1).boundingBox();
  await rows
    .nth(0)
    .locator('[draggable="true"]')
    .dragTo(rows.nth(1), { targetPosition: { x: 60, y: (first?.height ?? 40) - 4 } });
  await expect(rows.nth(0)).toHaveText('Notes from the field');
  const notes = list.getByRole('button', { name: 'Open Notes from the field' });
  const welcome = rows.nth(1).getByRole('button', { name: /^Open / });
  await expect(welcome).toBeFocused();
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(related).toBe('  - notes-from-the-field\n  - welcome\n');

  // By keyboard: back to where it was, and Shift+F10 opens the row's menu.
  await page.keyboard.press('Alt+ArrowUp');
  await expect(rows.nth(1)).toHaveText('Notes from the field');
  await notes.focus();
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menuitem')).toHaveText(['Open', 'Move up', 'Move down', 'Remove']);
  await axe(page);
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.getByRole('button', { name: /^Open / })).toBeFocused();

  // Its name opens it over the entry, and closing it comes back to the row.
  await page.keyboard.press('Enter');
  await expect(form(page, 1)).toBeVisible();
  await form(page, 1)
    .getByRole('button', { name: /^(Close|Back)/ })
    .click();
  await expect(rows.getByRole('button', { name: /^Open / })).toBeFocused();
});
