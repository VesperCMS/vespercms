import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Admin → People in the hosted studio, against the fake cloud and a plain
 * stand-in for Vesper's window: the real one is the cloud app's, and its own
 * repository tests it. The tests share the fake cloud's people, so they run
 * in order, and change only Sam and an invitation.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';

async function signIn(page: Page, person: string, route: string): Promise<void> {
  await fetch(`${CLOUD}/__test/sign-in-as`, {
    method: 'POST',
    body: JSON.stringify({ id: person }),
  });
  await page.goto(`${STUDIO}/${route}`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeAttached();
}

async function axe(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

test('Admin is a site admin’s alone', async ({ page }) => {
  await signIn(page, 'u_viewer', '#/admin/people');
  await expect(page.getByRole('heading', { level: 1, name: 'Not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
});

test('an admin gives someone more access, confirmed in Vesper’s window', async ({ page }) => {
  await signIn(page, 'u_admin', '#/');
  await page.getByRole('link', { name: 'Admin', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeFocused();
  await axe(page);
  await page.getByRole('link', { name: /^Sam Ortiz/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sam Ortiz' })).toBeFocused();
  await page.getByRole('radio', { name: /^Editor/ }).check({ force: true });
  // Going elsewhere asks first, in a hosted studio too: its App is inside the sign-in's.
  await page.getByRole('link', { name: 'All people' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep editing' }).click();
  await page.getByRole('checkbox', { name: 'Blog posts' }).check({ force: true });
  await expect(page.getByText('This gives more access')).toBeVisible();
  await axe(page);

  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Save changes…' }).click();
  const vesper = await popup;
  await expect(vesper.getByRole('heading', { name: 'Give Sam Ortiz more access?' })).toBeVisible();
  expect(new URL(vesper.url()).origin).toBe(CLOUD);
  await expect(page.getByText(/^Waiting for you to confirm/)).toBeVisible();
  await axe(page);
  await vesper.getByRole('button', { name: 'Give access' }).click();
  await expect(page.getByText('Sam Ortiz’s access is saved.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Sam Ortiz/ })).toContainText('Editor');
});

test('from the keyboard: someone loses access, with no window', async ({ page, context }) => {
  await signIn(page, 'u_admin', '#/admin/people');
  const sam = page.getByRole('link', { name: /^Sam Ortiz/ });
  await expect(sam).toBeVisible();
  const tabTo = async (target: ReturnType<Page['getByRole']>) => {
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(target).toBeFocused();
    // Drawn on the control itself, or on the box a hidden input stands behind.
    const ringed = await target.evaluate((element) => {
      const label = element.closest('label') ?? element;
      return [element, ...label.querySelectorAll('*')].some((each) => {
        const style = getComputedStyle(each);
        return style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2;
      });
    });
    expect(ringed, 'the focus ring is drawn').toBe(true);
  };
  await tabTo(sam);
  await page.keyboard.press('Enter');
  await tabTo(page.getByRole('radio', { name: /^Editor/ }));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: /^Viewer/ })).toBeChecked();
  await tabTo(page.getByRole('button', { name: 'Save changes' }));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Sam Ortiz’s access is saved.')).toBeVisible();
  await expect(sam).toContainText('Viewer');
  expect(context.pages()).toHaveLength(1);

  await sam.focus();
  await page.keyboard.press('Enter');
  await tabTo(page.getByRole('button', { name: 'Remove from the site…' }));
  await page.keyboard.press('Enter');
  await axe(page);
  await tabTo(page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Sam Ortiz is no longer on this site.')).toBeVisible();
  await expect(sam).toHaveCount(0);
});

test('on a phone, in dark mode: an invitation, and withdrawing it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await signIn(page, 'u_admin', '#/');
  await page.getByRole('button', { name: 'Site', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Admin' }).click();
  await page.getByRole('link', { name: /^People/ }).click();
  await page.getByRole('link', { name: 'Invite someone' }).click();
  await page.getByRole('textbox', { name: 'Email address' }).fill('jo@example.edu');
  await axe(page);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide, 'nothing scrolls sideways').toBeLessThanOrEqual(390);
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Send invitation…' }).click();
  await (await popup).getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText(/^The invitation to jo@example.edu is sent/)).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Withdraw the invitation to jo@example.edu' }).click();
  await expect(page.getByText(/is withdrawn/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Invited' })).toHaveCount(0);
});
