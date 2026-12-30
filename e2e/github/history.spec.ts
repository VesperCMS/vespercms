import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { createGitHubFake } from '../../scripts/github-fake.mjs';

/*
 * Earlier versions in GitHub mode (DECISIONS.md, "History comes from git in
 * every mode"), read from GitHub in the browser. Runs after github.spec.ts,
 * over the same repository.
 */

const repository = fileURLToPath(new URL('../.github-site-repo.git', import.meta.url));
const github = createGitHubFake({ dir: repository });
const STUDIO = 'http://studio.localhost:4405';
const EVENT = 'src/content/events/spring-commencement.md';
const text = () => new TextDecoder().decode(github.files()[EVENT]);

test('an earlier version is restored as unsaved changes, and published', async ({ page }) => {
  await page.goto(`${STUDIO}/#/c/events/e/spring-commencement`);
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  const summary = page.getByRole('textbox', { name: 'Summary' });
  await expect(summary).toBeVisible();
  const original = text();
  const words = await summary.inputValue();
  await summary.fill('Moved to the gym.');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(text).toContain('Moved to the gym.');
  await page.getByRole('button', { name: 'More actions for Spring commencement' }).click();
  await page.getByRole('menuitem', { name: 'History' }).click();
  const pane = page.getByRole('region', { name: 'History' });
  // The tests before this one may have published the event too.
  await pane.getByRole('listitem').nth(1).getByRole('button').click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await expect(page.getByText(/Read it over, then publish it\.$/)).toBeFocused();
  await expect(summary).toHaveValue(words);
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(text).toBe(original);
});
