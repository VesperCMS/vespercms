import AxeBuilder from '@axe-core/playwright';
import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import { hrefFor, SETTINGS, type KnownRoute } from '../../packages/admin/src/app/router.ts';

/*
 * The open demo (apps/demo), built, on a plain static host: the real studio
 * on a made-up site, with everything a visitor does kept in their browser.
 * Each test has a browser of its own, so they never see each other's changes.
 */

const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
/** The demo takes a few seconds to put a publish live, as a build would. */
const LIVE = { timeout: 15_000 };

const studio = (page: Page) => page.frameLocator('#studio');
const preview = (page: Page) => studio(page).frameLocator('iframe');
const visited = (page: Page) => page.frameLocator('#page');
const tasks = (page: Page) => page.getByRole('region', { name: 'Things to try' });
const done = (page: Page, task: RegExp) =>
  expect(page.locator('#task-list li', { hasText: task })).toHaveAttribute('data-done', '');

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(tasks(page)).toBeVisible({ timeout: 20_000 });
}

/** Changes the home page's title, and waits for the draft. */
async function retitle(page: Page, to: string): Promise<FrameLocator> {
  await tasks(page)
    .getByRole('button', { name: /Change the headline/ })
    .click();
  const title = studio(page).getByRole('textbox', { name: 'Title', exact: true });
  await expect(title).toHaveValue('Make something by hand');
  await title.fill(to);
  return studio(page);
}

test('a change shows in the preview, and on the site once it’s published', async ({ page }) => {
  await open(page);
  const inside = await retitle(page, 'Make something with clay');
  await expect(preview(page).getByRole('heading', { level: 1 })).toHaveText(
    'Make something with clay',
  );
  await inside.getByRole('button', { name: 'Publish', exact: true }).click();
  await inside.getByRole('link', { name: 'View it' }).click();
  await expect(visited(page).getByRole('heading', { level: 1 })).toHaveText(
    'Make something with clay',
  );
  await page.getByRole('button', { name: 'Back to the studio' }).click();
  await page.getByRole('button', { name: /^Things to try/ }).click();
  await done(page, /Change the headline/);
  await done(page, /Publish it/);
});

test('a booking sent on the site arrives in the studio’s Forms', async ({ page }) => {
  await open(page);
  await tasks(page)
    .getByRole('button', { name: /Book a class/ })
    .click();
  const form = visited(page).locator('form');
  await form.getByRole('button').click();
  await expect(visited(page).getByRole('heading', { name: 'There is a problem' })).toBeVisible();
  await form.getByLabel('Your name').fill('Robin Vale');
  await form.getByLabel('Email').fill('robin@example.com');
  await form.getByLabel('Not sure yet').check();
  await form.getByRole('button').click();
  await expect(visited(page).getByText(/^Thanks/)).toBeVisible();
  await page.getByRole('button', { name: 'Back to the studio' }).click();
  await expect(studio(page).getByText('Robin Vale').first()).toBeVisible();
});

test('a colleague’s change is published from the review', async ({ page }) => {
  await open(page);
  await tasks(page)
    .getByRole('button', { name: /Answer a colleague/ })
    .click();
  await studio(page)
    .getByRole('link', { name: /^Review the change/ })
    .click();
  await expect(studio(page).getByRole('insertion').first()).toBeVisible();
  await studio(page).getByRole('link', { name: 'See it on the site now' }).click(LIVE);
  await expect(visited(page).getByRole('heading', { level: 1 })).toHaveText('The River Quartet');
  await page.getByRole('button', { name: 'Back to the studio' }).click();
  await studio(page).getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.locator('#count')).toHaveText('1 of 5');
  await page.getByRole('button', { name: /^Things to try/ }).click();
  await done(page, /Answer a colleague/);
});

test('a new page has an address of its own, on a host that knows nothing of it', async ({
  page,
}) => {
  await open(page);
  await page.locator('#tasks-close').click();
  await page.evaluate(() => {
    const frame = document.querySelector<HTMLIFrameElement>('#studio');
    if (frame?.contentWindow) frame.contentWindow.location.hash = '#/c/pages/new';
  });
  const title = studio(page).getByRole('textbox', { name: 'Title', exact: true });
  await title.fill('Open studios');
  await studio(page).getByRole('button', { name: 'Publish', exact: true }).click();
  await studio(page).getByRole('link', { name: 'View it' }).click(LIVE);
  await expect(page.getByText('larkspur.example/open-studios')).toBeVisible();
  await expect(visited(page).getByRole('heading', { level: 1 })).toHaveText('Open studios');
  await expect(visited(page).getByRole('link', { name: 'Open studios' })).toBeVisible();
});

test('changes are kept until “Start over”', async ({ page }) => {
  await open(page);
  await retitle(page, 'Kept in this browser');
  await expect(preview(page).getByRole('heading', { level: 1 })).toHaveText('Kept in this browser');
  // The studio keeps words within a second of their being typed. Until they're
  // in a draft too, the browser asks before it leaves them.
  await page.waitForTimeout(1000);
  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await expect(tasks(page)).toBeVisible({ timeout: 20_000 });
  await tasks(page)
    .getByRole('button', { name: /Change the headline/ })
    .click();
  const title = studio(page).getByRole('textbox', { name: 'Title', exact: true });
  await expect(title).toHaveValue('Kept in this browser');

  await page.locator('.bar').getByRole('button', { name: 'Start over' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start over?' });
  await dialog.getByRole('button', { name: 'Start over' }).click();
  await expect(tasks(page)).toBeVisible({ timeout: 20_000 });
  await tasks(page)
    .getByRole('button', { name: /Change the headline/ })
    .click();
  await expect(title).toHaveValue('Make something by hand');
});

test('nothing a visitor does is sent anywhere', async ({ page, baseURL }) => {
  const sent: string[] = [];
  const refused: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && (url.origin !== baseURL || request.method() !== 'GET'))
      sent.push(`${request.method()} ${request.url()}`);
  });
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) refused.push(message.text());
  });
  await open(page);
  const inside = await retitle(page, 'Only here');
  await inside.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(inside.getByRole('link', { name: 'View it' })).toBeVisible(LIVE);
  expect(sent).toEqual([]);
  expect(refused).toEqual([]);
});

/**
 * Every screen the studio has, on the made-up site. A new one fails the type
 * check until it's here, and this test until the demo answers what it asks.
 */
const SCREENS: { [Screen in KnownRoute['screen']]: Extract<KnownRoute, { screen: Screen }>[] } = {
  home: [{ screen: 'home' }],
  list: ['pages', 'events', 'news'].map((collection) => ({ screen: 'list', collection })),
  edit: [
    { screen: 'edit', collection: 'pages', id: 'index' },
    { screen: 'edit', collection: 'events', id: 'river-quartet' },
  ],
  deleted: [{ screen: 'deleted', collection: 'pages' }],
  new: [{ screen: 'new', collection: 'events' }],
  copy: [{ screen: 'copy', collection: 'events', id: 'river-quartet' }],
  media: [{ screen: 'media' }],
  redirects: [{ screen: 'redirects' }],
  forms: [{ screen: 'forms' }],
  'forms-deleted': [{ screen: 'forms-deleted' }],
  form: [{ screen: 'form', name: 'booking' }],
  'form-new': [{ screen: 'form-new' }],
  submission: [{ screen: 'submission', form: 'booking', id: 's_0' }],
  admin: [{ screen: 'admin' }],
  setting: SETTINGS.map((name) => ({ screen: 'setting', name })),
  people: [{ screen: 'people' }],
  person: [{ screen: 'person', id: 'u_ines' }],
  'person-new': [{ screen: 'person-new' }],
  scheduled: [{ screen: 'scheduled' }],
  changes: [{ screen: 'changes' }],
  review: [{ screen: 'review', id: 'r_wine' }],
  // A draft's ID differs at each start, so this is what an old link opens.
  change: [{ screen: 'change', id: 'd_gone' }],
};

test('every screen of the studio opens, with nothing it asks for missing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // While it records a trace, Playwright puts a script in every frame, and the
    // form's preview, which has none of its own, is a frame that runs none.
    const tracing = message.text().startsWith("Blocked script execution in 'about:blank'");
    if (message.type() === 'error' && !tracing) errors.push(message.text());
  });
  await open(page);
  await page.locator('#tasks-close').click();
  const inside = studio(page);
  const wrong = inside
    .getByRole('alert')
    .or(inside.getByText(/switched off in the demo|couldn’t be|stopped working|isn’t here/i));
  for (const route of Object.values(SCREENS).flat()) {
    const address = hrefFor(route);
    await test.step(address, async () => {
      await page.evaluate((hash) => {
        const frame = document.querySelector<HTMLIFrameElement>('#studio');
        if (frame?.contentWindow) frame.contentWindow.location.hash = hash;
      }, address);
      await expect(inside.getByRole('heading').first()).toBeVisible();
      // What a screen asks for is answered at once here, and then drawn.
      await page.waitForTimeout(300);
      await expect(inside.getByText('Loading', { exact: false })).toHaveCount(0);
      expect(await wrong.allInnerTexts(), address).toEqual([]);
    });
  }
  expect(errors).toEqual([]);
});

test('a demo left open offers the newer studio, and keeps what was changed', async ({ page }) => {
  let build: string | null = null;
  await page.route('**/build.json', (route) =>
    build === null ? route.continue() : route.fulfill({ json: { build } }),
  );
  await page.clock.install();
  await open(page);
  await retitle(page, 'Still here after an update');
  await expect(preview(page).getByRole('heading', { level: 1 })).toHaveText(
    'Still here after an update',
  );
  const notice = studio(page).getByRole('region', { name: 'Studio update' });
  await page.clock.runFor(6 * 60_000);
  await expect(notice).toBeHidden();
  build = 'newer';
  await page.clock.runFor(7 * 60_000);
  await expect(notice).toBeVisible();
  await notice.getByRole('button', { name: 'Refresh' }).click();
  await expect(notice).toBeHidden();
  await expect(studio(page).getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Still here after an update',
  );
});

test('a page of the site opened by itself comes back inside the demo', async ({ page }) => {
  await page.goto('/site/visit/');
  await expect(page.getByRole('button', { name: 'Back to the studio' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText('larkspur.example/visit')).toBeVisible();
  await expect(visited(page).getByRole('heading', { level: 1 })).toBeVisible();
});

test('the demo passes axe, in both themes and on a phone', async ({ page }) => {
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG21_AA).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)])).toEqual([]);
  };
  await open(page);
  await check();
  await page.emulateMedia({ colorScheme: 'dark' });
  await check();
  await page.getByRole('button', { name: 'Use it on your site' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check();
  await page.keyboard.press('Escape');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole('button', { name: /^Things to try/ }).click();
  await tasks(page)
    .getByRole('button', { name: /Book a class/ })
    .click();
  await expect(visited(page).locator('form')).toBeVisible();
  await check();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBe(320);
});

test('the bar, the list and its questions work from the keyboard', async ({ page }) => {
  await open(page);
  const focused = () =>
    page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement)) return null;
      const { outlineStyle, outlineWidth } = getComputedStyle(element);
      const name = element.textContent.trim().replace(/\s+/g, ' ');
      return { name, ring: `${outlineWidth} ${outlineStyle}` };
    });
  const names: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    const at = await focused();
    expect(at?.ring).toBe('2px solid');
    names.push(at?.name ?? '');
  }
  expect(names[0]).toMatch(/^Things to try/);
  expect(names[1]).toBe('Start over');
  expect(names[2]).toMatch(/^Use it on your site/);
  expect(names[3]).toMatch(/^Change the headline/);
  expect(names.slice(-2)).toEqual(['Start over', 'Close']);

  await page.keyboard.press('Enter');
  await expect(tasks(page)).toBeHidden();
  expect((await focused())?.name).toMatch(/^Things to try/);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(tasks(page)).toBeHidden();

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Start over?' });
  await expect(dialog.getByRole('button', { name: 'Keep my changes' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect((await focused())?.name).toBe('Start over');
});
