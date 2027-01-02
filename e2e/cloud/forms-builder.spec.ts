import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { createGitHubFake } from '../../scripts/github-fake.mjs';

/*
 * The form builder in the hosted studio, against the fake cloud: a form is a
 * draft like an entry until it's published, and only a site's admins may
 * build one. The tests share the repository, so they run in order.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';
const repository = fileURLToPath(new URL('../.cloud-site-repo.git', import.meta.url));
const github = createGitHubFake({ dir: repository, login: 'vesper[bot]' });
const ROOM = 'src/forms/room-booking.yaml';
const TOUR = 'src/forms/book-a-tour.yaml';
const text = (path: string) => new TextDecoder().decode(github.files()[path]);

async function signIn(page: Page, person: string, route: string): Promise<void> {
  await fetch(`${CLOUD}/__test/sign-in-as`, {
    method: 'POST',
    body: JSON.stringify({ id: person }),
  });
  await page.goto(`${STUDIO}/${route}`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeAttached();
}

/** The room form in the builder: in the cloud a form opens on what people sent. */
async function openQuestions(page: Page): Promise<void> {
  await signIn(page, 'u_admin', '#/forms/f/room-booking');
  await page.getByRole('tab', { name: 'Questions' }).click();
}

test('an editor has no Forms, and its address leads nowhere', async ({ page }) => {
  await signIn(page, 'u_viewer', '#/');
  await expect(page.getByRole('link', { name: 'Media' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Forms' })).toHaveCount(0);
  await page.goto(`${STUDIO}/#/forms`);
  await expect(page.getByRole('heading', { level: 1, name: 'Not found' })).toBeVisible();
});

test('a change to a form is a draft until it’s published', async ({ page }) => {
  await openQuestions(page);
  const before = text(ROOM);
  await page.locator('[data-question] h3 button').first().click();
  const question = page.getByRole('textbox', { name: 'Question', exact: true });
  await question.fill('Who is it for?');
  // It saves itself, and the site's own file waits.
  await expect(page.getByText(/Draft saved/)).toBeVisible();
  expect(text(ROOM)).toBe(before);
  await expect(page.getByRole('link', { name: /^Book a study room/ })).toContainText(
    'changes to publish',
  );
  await expect(question).toHaveValue('Who is it for?');

  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByRole('link', { name: /^Book a study room/ })).not.toContainText(
    'changes to publish',
  );
  expect(text(ROOM)).toBe(before.replace(/label: .*/, 'label: Who is it for?'));
});

test('someone else’s newer form is never saved over, even after a reload', async ({
  page: ada,
  browser,
}) => {
  await openQuestions(ada);
  const late = await (await browser.newContext()).newPage();
  await openQuestions(late);
  const lateName = late.getByRole('textbox', { name: 'Form name' });
  await expect(lateName).toBeVisible();
  await ada.getByRole('textbox', { name: 'Form name' }).fill('Book a room, from Ada');
  await expect(ada.getByText(/Draft saved/)).toBeVisible();

  await lateName.fill('Book a room, from the old version');
  const reload = late.getByRole('button', { name: 'Reload this form' });
  await expect(reload).toBeVisible();
  // Long enough for the edits to be kept on this device.
  await late.waitForTimeout(500);
  late.on('dialog', (dialog) => void dialog.accept());
  await late.reload();
  await late.getByRole('tab', { name: 'Questions' }).click();
  await expect(lateName).toHaveValue('Book a room, from the old version');
  await expect(reload).toBeVisible();
  await reload.click();
  await expect(lateName).toHaveValue('Book a room, from Ada');
  await late.context().close();
});

test('a new form is published from the builder, and can be deleted again', async ({ page }) => {
  await signIn(page, 'u_admin', '#/forms/new');
  await page.getByRole('textbox', { name: 'Form name' }).fill('Book a tour');
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page).toHaveURL(/#\/forms\/f\/book-a-tour$/);
  await expect.poll(() => Object.keys(github.files())).toContain(TOUR);
  await expect(page.getByRole('link', { name: /^Book a tour/ })).toContainText('Live');

  await page.getByRole('button', { name: 'More actions for Book a tour' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page
    .getByRole('alertdialog', { name: 'Delete “Book a tour”?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Forms' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Book a tour/ })).toHaveCount(0);
  // The site keeps it until that's published too. Other tests' drafts count as well.
  expect(Object.keys(github.files())).toContain(TOUR);
  await page.getByRole('button', { name: /^\d+ changes?$/ }).click();
  await expect(
    page.getByRole('dialog').getByRole('link', { name: 'Delete the form “Book a tour”' }),
  ).toBeVisible();
});
