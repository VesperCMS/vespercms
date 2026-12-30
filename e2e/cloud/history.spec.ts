import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createGitHubFake } from '../../scripts/github-fake.mjs';

/*
 * Earlier versions in the cloud (DECISIONS.md, "History comes from git in
 * every mode"): a restore is a draft, and the site changes only when it's
 * published. Over the fake cloud and its repository, as cloud.spec.ts is.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';
const repository = fileURLToPath(new URL('../.cloud-site-repo.git', import.meta.url));
const github = createGitHubFake({ dir: repository, login: 'vesper[bot]' });
const EVENT = 'src/content/events/spring-commencement.md';
const text = (path: string) => {
  const bytes = github.files()[path];
  return bytes ? new TextDecoder().decode(bytes) : null;
};
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function axe(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG21_AA)
    .exclude('[data-live-announcer]')
    .analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

async function signIn(page: Page, person: string, route: string): Promise<void> {
  await fetch(`${CLOUD}/__test/sign-in-as`, {
    method: 'POST',
    body: JSON.stringify({ id: person }),
  });
  await page.goto(`${STUDIO}/${route}`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeAttached();
}

test('restoring a version makes a draft, which Undo takes back and Publish sends out', async ({
  page,
}) => {
  // The tests before this one may have published the event too.
  const original = text(EVENT);
  await signIn(page, 'u_admin', '#/c/events/e/spring-commencement');
  const summary = page.getByRole('textbox', { name: 'Summary' });
  await expect(summary).toBeVisible();
  const words = await summary.inputValue();
  await summary.fill('Moved to the gym.');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(() => text(EVENT)).toContain('Moved to the gym.');
  const changed = text(EVENT);

  await page.getByRole('button', { name: 'More actions for Spring commencement' }).click();
  await page.getByRole('menuitem', { name: 'History' }).click();
  const pane = page.getByRole('region', { name: 'History' });
  await expect(pane.getByRole('listitem').first()).toContainText('Ada Admin · On the site now');
  await expect(pane.getByRole('listitem').first()).toContainText('Changed Summary');
  await pane.getByRole('listitem').nth(1).getByRole('button').click();
  await expect(page.getByText('Now: Moved to the gym.')).toBeVisible();
  await axe(page);

  await page.getByRole('button', { name: 'Restore this version' }).click();
  await expect(page.getByText(/^This is the version of .*, as a draft\./)).toBeFocused();
  await expect(summary).toHaveValue(words);
  await expect(page.getByText(/with unpublished edits/)).toBeVisible();
  await expect(pane.getByRole('listitem').first()).toContainText('Not published yet');
  await axe(page);
  expect(text(EVENT)).toBe(changed);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(summary).toHaveValue('Moved to the gym.');
  await expect(pane.getByRole('listitem').first()).toContainText('On the site now');

  await pane.getByRole('listitem').nth(1).getByRole('button').click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(() => text(EVENT)).toBe(original);
  await expect(pane.getByRole('listitem').first()).toContainText('Restored the version of');
});

test('a deleted event comes back as a draft', async ({ page }) => {
  const original = text(EVENT);
  await signIn(page, 'u_admin', '#/c/events/e/spring-commencement');
  await page.getByRole('button', { name: 'More actions for Spring commencement' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: /changes?$/ }).click();
  await page
    .getByRole('button', { name: /^Publish/ })
    .first()
    .click();
  await expect.poll(() => text(EVENT)).toBeNull();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  await page.goto(`${STUDIO}/#/c/events/deleted`);
  await page.getByRole('link', { name: /^Spring commencement/ }).click();
  // Whoever's drafts went out in the same publish is named too.
  await expect(page.getByText(/as it was when Ada Admin.* deleted it/)).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Restore this event' }).click();
  await expect(page.getByText(/^This event is back as a draft/)).toBeFocused();
  expect(text(EVENT)).toBeNull();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(() => text(EVENT)).toBe(original);
});
