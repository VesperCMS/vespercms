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
  const original = text();
  await page.goto(`${STUDIO}/#/c/events/e/spring-commencement`);
  await page.getByRole('button', { name: 'Sign in with GitHub' }).click();
  const summary = page.getByRole('textbox', { name: 'Summary' });
  await summary.fill('Moved to the gym.');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(text).toContain('Moved to the gym.');
  await page.getByRole('button', { name: 'More actions for Spring commencement' }).click();
  await page.getByRole('menuitem', { name: 'History' }).click();
  const pane = page.getByRole('region', { name: 'History' });
  await expect(pane.getByRole('listitem')).toHaveCount(2);
  await pane.getByRole('listitem').last().getByRole('button').click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await expect(page.getByText(/Read it over, then publish it\.$/)).toBeFocused();
  await expect(summary).toHaveValue('Graduation for the class of 2027.');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect.poll(text).toBe(original);
});
