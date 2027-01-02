import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * Admin's other parts in the hosted studio, against the fake cloud and plain
 * stand-ins for Vesper's windows. The tests share the fake cloud's settings,
 * so they run in order, and put back what they change.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';
const PARTS = [
  ['email', 'Email and spam'],
  ['branding', 'Branding'],
  ['addresses', 'Addresses'],
  ['schedule', 'Scheduled publishing'],
  ['repository', 'Repository'],
  ['updates', 'Updates'],
] as const;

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

/** Tab reaches every control of the open part, each with a solid ring; their names, in order. */
async function keyboardPass(page: Page): Promise<string[]> {
  const reached: string[] = [];
  await page.getByRole('main').locator('h1').focus();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement) || !element.closest('main, [role=main]')) return null;
      const label = element.closest('label') ?? element;
      const ringed = [element, ...label.querySelectorAll('*')].some((each) => {
        const style = getComputedStyle(each);
        return style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2;
      });
      const labelled = document.getElementById(
        element.getAttribute('aria-labelledby')?.split(' ')[0] ?? '',
      );
      const name = element.getAttribute('aria-label') ?? labelled?.innerText ?? label.innerText;
      return { name, ringed };
    });
    if (!focused) break;
    expect(focused.ringed, `focus ring on “${focused.name}”`).toBe(true);
    reached.push(focused.name);
  }
  return reached;
}

test('every part opens beside the list, light and dark', async ({ page }) => {
  // Colours fade as the scheme changes, and axe would read them half way.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, 'u_admin', '#/admin');
  const list = page.getByRole('list').filter({ has: page.getByRole('link', { name: /^People/ }) });
  for (const [route, name] of PARTS) {
    await list.getByRole('link', { name: new RegExp(`^${name}`) }).click();
    await expect(page).toHaveURL(new RegExp(`#/admin/${route}$`));
    await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
    await expect(page.getByRole('main').getByText('…', { exact: true })).toHaveCount(0);
    await page.emulateMedia({ colorScheme: 'light' });
    await axe(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await axe(page);
    expect((await keyboardPass(page)).length).toBeGreaterThan(0);
  }
});

test('on a phone, Admin is a list, and each part leads back to it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await signIn(page, 'u_admin', '#/admin');
  for (const [, name] of PARTS) {
    await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toBeVisible();
    await page.getByRole('link', { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await axe(page);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide, `${name} doesn’t scroll sideways`).toBeLessThanOrEqual(320);
    await page.getByRole('link', { name: 'Admin', exact: true }).click();
  }
});

test('a color shows on the studio as it’s chosen, and stays only once it’s saved', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/admin/branding');
  const css = () => page.evaluate(() => document.getElementById('vesper-brand')?.textContent ?? '');
  const before = await css();
  const color = page.getByRole('textbox', { name: 'Brand color', exact: true });
  await color.fill('#7a1fa2');
  await expect.poll(css).not.toBe(before);
  await axe(page);
  // Leaving asks first, then puts the saved look back.
  await page.getByRole('link', { name: /^Repository/ }).click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Repository' })).toBeVisible();
  await expect.poll(css).toBe(before);

  await page.getByRole('link', { name: /^Branding/ }).click();
  await color.fill('#7a1fa2');
  await page.getByText('Your brand color', { exact: true }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/^The branding is saved/)).toBeVisible();
  await expect(page.getByRole('link', { name: /^Branding/ })).toContainText('#7a1fa2');
  await axe(page);
  await page.getByRole('button', { name: 'Use Vesper’s own look…' }).click();
  await axe(page);
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Use Vesper’s own look' })
    .click();
  await expect(page.getByText('The studio has Vesper’s own look again.')).toBeVisible();
  await expect.poll(css).toBe('');
});

test('a key is kept in Vesper’s window, on Vesper’s address', async ({ page }) => {
  await signIn(page, 'u_admin', '#/admin/email');
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: /an email key…$|the email key…$/ }).click();
  const vesper = await popup;
  await vesper.waitForURL(`${CLOUD}/**`);
  await expect(page.getByText(/^Vesper’s window is open/)).toBeVisible();
  await axe(page);
  await vesper.locator('input[name=value]').fill('re_test');
  await vesper.locator('button').first().click();
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('The email key is saved.')).toBeVisible();
});

test('new addresses wait for Vesper’s window', async ({ page }) => {
  await signIn(page, 'u_admin', '#/admin/addresses');
  const others = page.getByRole('textbox', { name: /^Other addresses/ });
  await others.fill('ftp://preview.example');
  await page.getByRole('button', { name: 'Save changes…' }).click();
  await expect(others).toBeFocused();
  await axe(page);
  await others.fill('https://preview.example.edu');
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Save changes…' }).click();
  const vesper = await popup;
  await expect(vesper.getByRole('button', { name: 'Change addresses' })).toBeVisible();
  await axe(page);
  await vesper.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText(/^Cancelled in Vesper’s window/)).toBeVisible();
  await expect(others).toHaveValue('https://preview.example.edu');
});

test('recent scheduled changes are under the settings, passing axe and fitting a phone', async ({
  page,
}) => {
  await page.route(/\/settings$/, async (route) => {
    const response = await route.fetch();
    if (!response.ok() || route.request().method() !== 'GET') {
      await route.fulfill({ response });
      return;
    }
    const settings = (await response.json()) as { schedule: Record<string, unknown> };
    const event = (id: string, path: string, rest: object) => ({
      id,
      path: `src/content/${path}`,
      at: '2026-10-26T13:00:00.000Z',
      change: 'publish',
      ...rest,
    });
    settings.schedule.recent = [
      event('one', 'events/career-fair.md', {
        state: 'failed',
        message: 'The host refused the deploy hook. A site admin can set it again under Admin.',
      }),
      event('two', 'blog/a-long-file-name-about-the-fall-term-timetable.md', { state: 'live' }),
      event('three', 'events/open-day.md', { state: 'started', change: 'unpublish' }),
    ];
    await route.fulfill({ response, json: settings });
  });
  await signIn(page, 'u_admin', '#/admin/schedule');
  const heading = page.getByRole('heading', { name: 'Recent scheduled changes' });
  await expect(heading).toBeVisible();
  await expect(page.getByText('The host refused the deploy hook.')).toBeVisible();
  await axe(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(heading).toBeVisible();
  await axe(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test('an update runs from Admin, goes live, and can be gone back on', async ({ page }) => {
  await signIn(page, 'u_admin', '#/admin/updates');
  const button = page.getByRole('button', { name: 'Update this site' });
  await button.focus();
  await page.keyboard.press('Enter');
  const heading = page.getByRole('heading', { level: 2, name: /^Changing the site to Vesper/ });
  await expect(heading).toBeFocused();
  await expect(page.getByRole('main').getByRole('status').first()).toContainText(/Step \d of 6/);
  await axe(page);
  const done = page.getByRole('heading', { level: 2, name: /^The site is on Vesper/ });
  await expect(done).toBeVisible({ timeout: 40_000 });
  await expect(done).toBeFocused();
  await expect(page.getByText(/Every one reads the same/)).toBeVisible();
  expect(await keyboardPass(page)).toContainEqual(expect.stringMatching(/^Go back to/));
  await axe(page);
});

test('saying no to an update, and going back, each say where the site stands and keep the focus', async ({
  page,
}) => {
  const changed = [{ page: '/ask/', before: 'Email (required)', after: 'Email' }];
  const run = {
    from: '0.1.0',
    to: '0.2.0',
    startedAt: '2026-10-26T13:00:00.000Z',
    by: 'Ada Admin',
    state: 'asks',
    step: 'compare',
    report: { pages: 12, same: 11, changes: 1, changed },
    message: null,
    said: null,
    url: null,
  };
  const updates = {
    version: '0.1.0',
    offered: { version: '0.2.0', releasedAt: '2026-10-20T00:00:00.000Z', notes: ['Better.'] },
    can: true,
    back: null as string | null,
    run: run as object | null,
  };
  await page.route(/\/settings$/, async (route) => {
    const response = await route.fetch();
    if (!response.ok() || route.request().method() !== 'GET') return route.fulfill({ response });
    const settings = (await response.json()) as object;
    return route.fulfill({ response, json: { ...settings, updates } });
  });
  // The fake has no such update, so only its headers are used.
  await page.route(/\/settings\/updates(\/answer)?$/, async (route) => {
    const response = await route.fetch();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ response });
    return route.fulfill({ response, status: 200, json: updates });
  });
  await signIn(page, 'u_admin', '#/admin/updates');
  const no = page.getByRole('button', { name: 'Don’t change it' });
  await expect(no).toBeVisible();
  updates.run = null;
  await no.press('Enter');
  await expect(page.getByText('The site stays on 0.1.0.')).toBeVisible();
  await expect(page.getByText('An update is ready.').locator('..')).toBeFocused();

  // Back on the old version, the newer one is on offer again.
  updates.run = { ...run, from: '0.2.0', to: '0.1.0', state: 'done', step: 'live', report: null };
  await page.getByRole('button', { name: 'Update this site' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'The site is on Vesper 0.1.0' })).toBeFocused();
  await expect(page.getByText('An update is ready.')).toBeVisible();
  await axe(page);
});

for (const [name, run, words] of [
  [
    'asks about pages that read differently',
    {
      state: 'asks',
      step: 'compare',
      report: {
        pages: 503,
        same: 501,
        changes: 2,
        changed: [
          {
            page: '/services/a-long-address-that-has-to-break-somewhere-on-a-phone/',
            before: 'Email (required)',
            after: 'Email',
          },
          { page: '/old/', before: 'An old page', after: null },
        ],
      },
    },
    'Put it live',
  ],
  [
    'says what the build said',
    {
      state: 'stopped',
      step: 'after',
      message: 'The site doesn’t build with Vesper 0.2.0 yet.',
      said: Array.from({ length: 40 }, (_, i) => `[vespercms] Line ${String(i)} of the build`).join(
        '\n',
      ),
    },
    'Copy this for your developer',
  ],
  [
    'says the host refused it',
    {
      state: 'undone',
      step: 'live',
      message: 'The site’s host couldn’t build Vesper 0.2.0, though Vesper’s own copy could.',
      url: 'https://host.example/builds/1',
    },
    'The host’s own report',
  ],
] as const)
  test(`an update ${name}, passing axe and fitting a phone`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route(/\/settings$/, async (route) => {
      const response = await route.fetch();
      if (!response.ok() || route.request().method() !== 'GET') {
        await route.fulfill({ response });
        return;
      }
      const settings = (await response.json()) as { updates: Record<string, unknown> };
      settings.updates.run = {
        from: '0.1.0',
        to: '0.2.0',
        startedAt: '2026-10-26T13:00:00.000Z',
        by: 'Ada Admin',
        report: null,
        message: null,
        said: null,
        url: null,
        ...run,
      };
      await route.fulfill({ response, json: settings });
    });
    await signIn(page, 'u_admin', '#/admin/updates');
    await expect(page.getByText(words, { exact: true })).toBeVisible();
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await axe(page);
    }
    expect((await keyboardPass(page)).join('\n')).toContain(words);
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByText(words, { exact: true })).toBeVisible();
    await axe(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
