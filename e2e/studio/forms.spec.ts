import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { moveCaret } from './keys.ts';

/*
 * The form builder in local mode: forms made and changed on the Forms
 * screen, checked in the files on disk and on the site's own page.
 */

const site = fileURLToPath(new URL('../.studio-site/', import.meta.url));
const ROOM = `${site}src/forms/room-booking.yaml`;
const MADE = `${site}src/forms/ask-a-librarian.yaml`;
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

let before = '';
test.beforeEach(() => {
  before = readFileSync(ROOM, 'utf8');
});
test.afterEach(() => {
  writeFileSync(ROOM, before);
  rmSync(MADE, { force: true });
});

/**
 * axe on the page itself: the preview's frame runs no scripts, so axe can't be
 * put in it. The form's own markup has its checks in cloud/forms.spec.ts.
 */
async function axe(page: Page): Promise<void> {
  await page.evaluate(AXE);
  const violations = await page.evaluate(async (tags) => {
    const { axe } = window as unknown as { axe: typeof import('axe-core') };
    const result = await axe.run(document, {
      iframes: false,
      runOnly: { type: 'tag', values: tags },
    });
    return result.violations.map(({ id, help, nodes }) => ({
      id,
      help,
      targets: nodes.map((node) => node.target),
    }));
  }, WCAG21_AA);
  expect(violations).toEqual([]);
}

const preview = (page: Page) =>
  page.getByRole('region', { name: 'Preview' }).locator('iframe').contentFrame();

test('makes a form by keyboard, offers it to pages, and passes axe on the way', async ({
  page,
}) => {
  // Four axe runs and a reload take half the usual limit on a quiet machine.
  test.slow();
  await page.goto('/admin/#/');
  await page.getByRole('link', { name: 'Forms', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Forms' })).toBeFocused();
  await axe(page);
  await page.getByRole('link', { name: 'New form' }).press('Enter');
  const title = page.getByRole('textbox', { name: 'Form name' });
  await expect(page.getByRole('heading', { level: 1, name: 'New form' })).toBeFocused();
  await title.fill('Ask a librarian');
  await expect(preview(page).getByText('Your name')).toBeVisible();

  await page.getByRole('button', { name: 'Add a question' }).press('Enter');
  await page.keyboard.type('Choose one');
  await axe(page);
  await page.keyboard.press('Enter');
  const question = page.getByRole('textbox', { name: 'Question', exact: true });
  await expect(question).toBeFocused();
  await page.keyboard.type('Which branch?');
  await expect(preview(page).getByText('Which branch?')).toBeVisible();
  await page.getByRole('textbox', { name: 'Choice 1' }).fill('Main Street');
  await page.getByRole('textbox', { name: 'Choice 2' }).fill('Riverside');
  await axe(page);
  const row = page.getByRole('button', { name: /^Which branch\?/ });
  await row.press('Alt+ArrowUp');
  await expect(row).toBeFocused();

  await page.getByRole('tab', { name: 'Details' }).click();
  await expect(preview(page).getByText('Thanks. Your message was sent.')).toBeVisible();
  await axe(page);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page).toHaveURL(/#\/forms\/f\/ask-a-librarian$/);
  const text = readFileSync(MADE, 'utf8');
  expect(text).toContain('title: Ask a librarian');
  expect([...text.matchAll(/name: (.*)/g)].map((m) => m[1])).toEqual([
    'your-name',
    'email',
    'which-branch',
    'message',
  ]);
  await expect(page.getByRole('link', { name: /^Ask a librarian/ })).toBeVisible();

  // Saved, the form has three panes beside it, and the collections fold to make room. Opened
  // again here, because a click on Docs before they fold only wins on a quick machine.
  await page.getByRole('button', { name: 'Show Content' }).click();

  // On the way out the studio reads the site's forms again, so Insert offers the new one.
  // Waited for as an event: a question put to the page while it reloads is an error.
  const reloaded = page.waitForEvent('load');
  await page.getByRole('link', { name: 'Docs' }).click();
  await reloaded;
  await page.goto('/admin/#/c/docs/e/guides%2Fwriting-callouts');
  const body = page.getByRole('textbox', { name: 'Body' });
  await body.focus();
  // An empty line above the first: the last one is a partial.
  await page.keyboard.press('Enter');
  await moveCaret(page, 'ArrowUp');
  await page.keyboard.type('/form');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Form settings' }).getByRole('radio')).toHaveCount(
    4,
  );
  await expect(page.getByRole('radio', { name: 'Ask a librarian' })).toBeVisible();
});

test('changes one question’s words in the file, by clicking it in the preview', async ({
  page,
}) => {
  await page.goto('/admin/#/forms/f/room-booking');
  const first = /label: (.*)/.exec(before)?.[1] ?? '';
  await page.getByRole('button', { name: 'Click to edit' }).click();
  await preview(page).getByText(first).first().click();
  const question = page.getByRole('textbox', { name: 'Question', exact: true });
  await expect(question).toBeFocused();
  await question.fill('Who’s asking?');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/^Saved/)).toBeVisible();
  // One line changed, and the question keeps the name its answers are under.
  expect(readFileSync(ROOM, 'utf8')).toBe(
    before.replace(`label: ${first}`, 'label: Who’s asking?'),
  );
});

test('drags a question, and asks before leaving it unsaved', async ({ page }) => {
  await page.goto('/admin/#/forms/f/room-booking');
  const rows = page.locator('[data-question]');
  await expect(rows.first()).toBeVisible();
  const words = await rows.locator('h3 .font-semibold').allInnerTexts();
  const from = await rows.nth(0).locator('[draggable="true"]').boundingBox();
  const to = await rows.nth(1).boundingBox();
  if (!from || !to) throw new Error('No rows');
  const x = from.x + from.width / 2;
  await page.mouse.move(x, from.y + from.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++)
    await page.mouse.move(x, from.y + ((to.y + to.height - 4 - from.y) * i) / 10);
  await page.mouse.up();
  await expect(rows.locator('h3 .font-semibold').first()).toHaveText(words[1] ?? '');

  // The collections are folded to make room for the preview.
  await page.getByRole('button', { name: 'Show Content' }).click();
  await page.getByRole('link', { name: 'Media' }).click();
  const leave = page.getByRole('alertdialog', { name: 'Leave without saving?' });
  await leave.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Media' })).toBeVisible();
  expect(readFileSync(ROOM, 'utf8')).toBe(before);
});

test('on a phone, the preview is a tab, nothing runs off the side, and axe passes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/admin/#/forms');
  await axe(page);
  await page.getByRole('link', { name: /^Book a study room/ }).click();
  await page.locator('[data-question] h3 button').nth(1).click();
  await axe(page);
  const wide = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await wide()).toBe(0);
  await page.getByRole('tab', { name: 'Preview' }).click();
  await expect(page.locator('iframe').contentFrame().locator('form')).toBeVisible();
  await axe(page);
  expect(await wide()).toBe(0);
  expect(existsSync(MADE)).toBe(false);
});

test('a form in the site’s code opens read only', async ({ page }) => {
  await page.goto('/admin/#/forms/f/contact');
  await expect(page.getByText(/A developer wrote this form/)).toBeVisible();
  await expect(preview(page).getByText('Your name')).toBeVisible();
  await axe(page);
});

test('makes a question depend on an answer and checks one, by keyboard, and tries it in the preview', async ({
  page,
}) => {
  await page.goto('/admin/#/forms/f/room-booking');
  await page.getByRole('button', { name: 'Add a question' }).press('Enter');
  await page.keyboard.type('Choose one');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Bringing food?');
  await page.getByRole('textbox', { name: 'Choice 1' }).fill('Yes');
  await page.getByRole('textbox', { name: 'Choice 2' }).fill('No');
  await page.getByRole('button', { name: 'Add a question' }).press('Enter');
  await page.keyboard.type('Short answer');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Caterer’s phone extension');

  await page.getByRole('button', { name: /^Check the answer/ }).press('Enter');
  await page.getByRole('checkbox', { name: 'Only digits' }).press('Space');
  await page.getByRole('spinbutton', { name: 'Fewest characters (optional)' }).fill('4');
  await page.getByRole('spinbutton', { name: 'Most characters (optional)' }).fill('4');
  await page.getByRole('button', { name: /^When it shows/ }).press('Enter');
  await page.getByRole('button', { name: /Show this question$/ }).press('Enter');
  await page.keyboard.type('Only');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Yes' })).toBeChecked();
  await axe(page);

  const form = preview(page);
  const extension = form.getByLabel('Caterer’s phone extension');
  await expect(extension).toBeHidden();
  await form.getByRole('radio', { name: 'Yes' }).check();
  await extension.fill('12');
  await form.getByRole('button').last().click();
  await expect(form.getByRole('link', { name: /Enter 4 digits/ })).toBeVisible();
  await form.getByRole('radio', { name: 'No' }).check();
  await expect(extension).toBeHidden();

  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText(/^Saved/)).toBeVisible();
  const text = readFileSync(ROOM, 'utf8');
  expect(text).toMatch(/showWhen:\n {6}question: bringing-food\n {6}equals:\n {8}- "?Yes/);
  expect(text).toMatch(/check:\n {6}digits: true\n {6}min: 4\n {6}max: 4/);
});
