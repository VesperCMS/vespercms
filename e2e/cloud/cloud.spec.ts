import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createGitHubFake } from '../../scripts/github-fake.mjs';

/*
 * The cloud (spec §6.9, Phase 4): a built playground on the plain static
 * server, connected to a fake cloud that keeps its drafts and publishes to a
 * fake GitHub whose repository is real git (scripts/cloud-site.mjs). The
 * criteria: an editor with no GitHub account drafts, requests review and is
 * published by an approver; the site works from a plain static host; and
 * with the cloud unreachable, unsaved work is kept.
 *
 * The tests share the repository, so they run one at a time, in order.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
/** The site's hosted studio (Phase 4.6), served beside the site (scripts/hosted-studio.mjs). */
const STUDIO = 'http://studio.localhost:4407';
const repository = fileURLToPath(new URL('../.cloud-site-repo.git', import.meta.url));
// The same bare repository the fake cloud publishes to, read with git directly.
const github = createGitHubFake({ dir: repository, login: 'vesper[bot]' });
const WCAG21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const HARBOR = 'src/content/blog/harbor-at-dawn.md';
const text = (path: string) => new TextDecoder().decode(github.files()[path]);

async function control(path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${CLOUD}/__test/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return response.json();
}

async function axe(page: Page): Promise<void> {
  // React Aria's announcer names a button that was busy by its id, for seven
  // seconds. When the button has gone with its screen, axe reads that as unnamed.
  await expect(page.locator('[data-live-announcer] [role="img"]')).toHaveCount(0, {
    timeout: 10_000,
  });
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG21_AA).analyze();
  expect(
    violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((n) => n.target) })),
  ).toEqual([]);
}

async function signIn(page: Page, person: string, route = ''): Promise<void> {
  await control('sign-in-as', { id: person });
  await page.goto(`${STUDIO}/${route}`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  // Only the signed-in studio has a skip link; the sign-in screens don't.
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeAttached();
}

test.afterEach(async () => {
  await control('down', { down: false });
});

test('signs in with Vesper, and every screen on the way passes axe', async ({ page }) => {
  await control('sign-in-as', { id: 'u_admin' });
  await page.goto(`${STUDIO}/`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Sign in to edit this site' }),
  ).toBeVisible();
  // Signed out, nothing of the cloud's features shows (spec §6.9).
  await expect(page.getByRole('button', { name: /changes?$/ })).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back, Ada' })).toBeVisible();
  // The one-time code never stays in the address.
  expect(page.url()).not.toContain('code=');
  await axe(page);
  // The cloud's picture, from the API's own origin (DECISIONS.md, "The user menu shows the person's picture").
  await expect(page.getByRole('button', { name: 'Ada Admin' }).locator('img')).toHaveAttribute(
    'src',
    /\/api\/avatars\/u_admin\.svg$/,
  );
  await page.getByRole('button', { name: 'Ada Admin' }).click();
  await expect(page.getByRole('menuitem', { name: 'Your sites' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Your account' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Sign out of Vesper' })).toBeVisible();
  await axe(page);
});

test('stays signed in across a reload, with nothing in sessionStorage or localStorage', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/c/blog');
  await expect(page.getByRole('heading', { level: 1, name: 'Blog posts' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Blog posts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ada Admin' })).toBeVisible();
  // The key and its tokens live in IndexedDB; the key can't be read back out.
  const kept = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage).filter((key) => key.startsWith('vesper.cloud')),
  }));
  expect(kept).toEqual({ local: [], session: [] });
});

test('finishes a sign-in in the tab an email link opens', async ({ page, context }) => {
  await control('sign-in-as', { id: 'u_admin' });
  await page.goto(`${STUDIO}/#/c/blog`);
  // The real app emails a sign-in link, and the mail client opens it in a new
  // tab: the site's localStorage, but a sessionStorage of its own. The fake
  // signs in at once, so its redirect back is held here and opened in a new tab.
  let callback = '';
  await page.route(/\/app\/authorize\?/, async (route) => {
    const answer = await route.fetch({ maxRedirects: 0 });
    callback = answer.headers()['location'] ?? '';
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Check your email</title><h1>Check your email</h1>',
    });
  });
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  expect(callback).toContain(`${STUDIO}/#/callback?code=`);
  const tab = await context.newPage();
  await tab.goto(callback);
  await expect(tab.getByRole('heading', { level: 1, name: 'Blog posts' })).toBeVisible();
  await expect(tab.getByRole('button', { name: 'Ada Admin' })).toBeVisible();
  expect(tab.url()).not.toContain('code=');
});

test('saves a draft as the editor types, and publishes it as one commit by the app', async ({
  page,
}) => {
  const before = text(HARBOR);
  const commits = github.log().length;
  await signIn(page, 'u_admin', '#/c/blog/e/harbor-at-dawn');
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toHaveValue('Harbor at dawn');
  await title.fill('Harbor at dawn, drafted');
  await expect(page.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  // A draft is never a commit.
  expect(github.log()).toHaveLength(commits);
  expect(text(HARBOR)).toBe(before);

  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  // The host has started building the commit (the fake reports so at once).
  await expect(page.getByText('Published. The site is building now.')).toBeVisible();
  const log = github.log();
  expect(log).toHaveLength(commits + 1);
  expect(log[0]?.author).toBe('vesper[bot]');
  expect(log[0]?.message).toBe(
    'Update "Harbor at dawn, drafted" in Blog posts\n\nVesper-Collection: blog\nVesper-Editor: u_admin\nCo-authored-by: Ada Admin <u_admin@users.noreply.vesper.test>',
  );
  expect(log[0]?.changed).toEqual([`M\t${HARBOR}`]);
  expect(text(HARBOR)).toContain('title: Harbor at dawn, drafted\n');

  // The host reports the build, and the studio says so.
  await control('deploy', { commit: log[0]?.sha, state: 'live' });
  await expect(page.getByText('Published. It’s live on the site.')).toBeVisible({
    timeout: 15_000,
  });
});

test('a contributor requests review, and an approver reads what it changes and publishes it', async ({
  page,
  browser,
}) => {
  await signIn(page, 'u_contributor', '#/c/blog/e/harbor-at-dawn');
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toHaveValue('Harbor at dawn, drafted');
  await title.fill('Harbor at dawn, reviewed');
  await expect(page.getByRole('button', { name: 'Publish', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Request review' }).click();
  const dialog = page.getByRole('dialog', { name: 'Request review' });
  await dialog.getByRole('textbox', { name: 'Note for the approver (optional)' }).fill('New title');
  await axe(page);
  await dialog.getByRole('button', { name: 'Send for review' }).click();
  await expect(
    page.getByText('Sent for review. An approver will publish it or ask for changes.'),
  ).toBeVisible();

  // The approver follows the email's link, in a browser of their own, and
  // lands in Changes once signed in.
  const { emails } = (await control('state')) as { emails: { to: string; url: string }[] };
  const link = emails.findLast((e) => e.to === 'ada@example.edu')?.url ?? '';
  expect(link).toBe(`${STUDIO}/#/changes`);
  const approver = await (await browser.newContext()).newPage();
  const commits = github.log().length;
  await control('sign-in-as', { id: 'u_admin' });
  await approver.goto(link);
  await approver.getByRole('button', { name: 'Sign in with Vesper' }).click();
  const drawer = approver.getByRole('dialog', { name: 'Changes' });
  await expect(drawer).toBeVisible();
  const review = drawer.getByRole('article', { name: /^Cal Contributor asked/ });
  await expect(review.getByText('New title')).toBeVisible();
  await axe(approver);
  await review.getByRole('link', { name: 'Review the change from Cal Contributor' }).click();

  // What's on the site and what would be, and the answer to it.
  await expect(approver).toHaveURL(/#\/changes\/r\//);
  await expect(
    approver.getByRole('heading', { level: 1, name: 'Cal Contributor asked for a review' }),
  ).toBeFocused();
  const changed = approver.getByRole('region', { name: 'Title', exact: true });
  await expect(changed.getByRole('insertion')).toHaveText(/reviewed/);
  await expect(approver.getByText('Everything else is the same.')).toBeVisible();
  await axe(approver);
  await approver.setViewportSize({ width: 320, height: 640 });
  const publish = approver.getByRole('button', { name: 'Publish', exact: true });
  await expect(publish).toBeInViewport({ ratio: 1 });
  expect(
    await approver.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await axe(approver);
  await approver.getByRole('button', { name: 'Ask for changes' }).press('Enter');
  await expect(approver.getByRole('textbox', { name: 'What should change?' })).toBeFocused();
  await axe(approver);
  await approver.getByRole('button', { name: 'Cancel' }).press('Enter');
  await expect(approver.getByRole('button', { name: 'Ask for changes' })).toBeFocused();
  await publish.click();
  await expect(drawer.getByText('Published 1 change.')).toBeVisible();
  await axe(approver);
  expect(github.log()).toHaveLength(commits + 1);
  expect(text(HARBOR)).toContain('title: Harbor at dawn, reviewed\n');
  await approver.context().close();
});

test('publishes two people’s drafts as one commit that credits each of them', async ({
  page,
  browser,
}) => {
  // Cal drafts one post in a browser of their own; Ada drafts another and
  // publishes both from Changes.
  const cal = await (
    await browser.newContext({ baseURL: test.info().project.use.baseURL })
  ).newPage();
  await signIn(cal, 'u_contributor', '#/c/blog/e/welcome');
  await cal.getByRole('textbox', { name: 'Title' }).fill('Welcome to the playground, by Cal');
  await expect(cal.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  await cal.context().close();

  await signIn(page, 'u_admin', '#/c/blog/e/harbor-at-dawn');
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toHaveValue('Harbor at dawn, reviewed');
  await title.fill('Harbor at dawn, by Ada');
  await expect(page.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  const commits = github.log().length;
  // Home opens on the start page, beside the collections.
  await page.goto(`${STUDIO}/#/`);
  const waiting = page.getByRole('region', { name: 'Waiting to be published' });
  await expect(waiting.getByRole('link', { name: 'Harbor at dawn, by Ada' })).toBeVisible();
  await expect(
    waiting.getByRole('link', { name: 'Welcome to the playground, by Cal' }),
  ).toBeVisible();
  await axe(page);
  await waiting.getByRole('button', { name: 'Review and publish…' }).click();
  const drawer = page.getByRole('dialog', { name: 'Changes' });
  await drawer.getByRole('button', { name: 'Publish 2 changes' }).click();
  await expect(drawer.getByText('Published 2 changes.')).toBeVisible();
  const log = github.log();
  expect(log).toHaveLength(commits + 1);
  expect(log[0]?.author).toBe('vesper[bot]');
  // The publisher first, then each draft's author, at no-reply addresses.
  expect(log[0]?.message).toBe(
    [
      'Update "Welcome to the playground, by Cal" in Blog posts, and 1 more change',
      '',
      'Vesper-Collection: blog',
      'Vesper-Editor: u_admin',
      'Vesper-Editor: u_contributor',
      'Co-authored-by: Ada Admin <u_admin@users.noreply.vesper.test>',
      'Co-authored-by: Cal Contributor <u_contributor@users.noreply.vesper.test>',
    ].join('\n'),
  );
  expect(log[0]?.changed).toEqual([`M\t${HARBOR}`, 'M\tsrc/content/blog/welcome.md']);
});

test('keeps an unfinished entry as a draft, says what’s missing on Publish, and lets it go', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/c/blog/new');
  await page.getByRole('textbox', { name: 'Title' }).fill('Half a post');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/#\/c\/blog\/e\/half-a-post$/);
  await expect(page.getByText(/^Draft saved .*, not finished$/)).toBeVisible();
  await axe(page);
  const commits = github.log().length;
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The entry isn’t finished' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Summary: / })).toBeVisible();
  await axe(page);
  expect(github.log()).toHaveLength(commits);

  // The start page says so too, beside what was published before it.
  await page.goto(`${STUDIO}/#/`);
  const waiting = page.getByRole('region', { name: 'Waiting to be published' });
  await expect(waiting.getByText(/· not finished$/)).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Recently published' })
      .getByRole('link', { name: 'Harbor at dawn, by Ada' }),
  ).toBeVisible();
  await axe(page);
  await waiting.getByRole('link', { name: 'Half a post' }).click();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Discard draft…' }).click();
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await expect(page).toHaveURL(/#\/c\/blog$/);
});

test('shows a change published elsewhere beside the draft, and keeps the draft on request', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/c/blog/e/harbor-at-dawn');
  const title = page.getByRole('textbox', { name: 'Title' });
  await title.fill('Harbor at dawn, mine');
  await expect(page.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  github.commitFiles(
    { [HARBOR]: text(HARBOR).replace(/title: .*\n/, 'title: Harbor at dawn, theirs\n') },
    'Elsewhere',
    'someone-else',
  );
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const compare = page.getByRole('region', {
    name: 'Someone published this entry since your draft began',
  });
  await expect(compare.getByLabel('Published now')).toContainText('Harbor at dawn, theirs');
  await expect(compare.getByLabel('Your draft')).toContainText('Harbor at dawn, mine');
  await axe(page);
  await compare.getByRole('button', { name: 'Keep my draft' }).click();
  await expect(page.getByText(/Your draft is kept/)).toBeVisible();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Published. The site is building now.')).toBeVisible();
  expect(text(HARBOR)).toContain('title: Harbor at dawn, mine\n');
});

/** Publishes the entry open on a page, and gives the file as it was committed. */
async function publishedAs(page: Page, path: string): Promise<string> {
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Published. The site is building now.')).toBeVisible();
  return text(path);
}

/** A studio whose live connection never opens: it finds out what others did when it saves. */
async function withoutLive(page: Page): Promise<void> {
  await page.routeWebSocket(/\/live$/, (socket) => socket.close());
}

test('two people on one entry: edits to different fields are both kept', async ({
  page: ada,
  browser,
}) => {
  await withoutLive(ada);
  await signIn(ada, 'u_admin', '#/c/blog/e/welcome');
  const cal = await (await browser.newContext()).newPage();
  await withoutLive(cal);
  await signIn(cal, 'u_contributor', '#/c/blog/e/welcome');
  const summary = cal.getByRole('textbox', { name: 'Summary' });
  await expect(summary).toBeVisible();
  await expect(cal.getByRole('textbox', { name: 'Body' })).toBeVisible();

  await ada.getByRole('textbox', { name: 'Title' }).fill('Welcome, from Ada');
  await ada.getByRole('textbox', { name: 'Body' }).click();
  await ada.keyboard.press('ControlOrMeta+Home');
  await ada.keyboard.type('Ada wrote this. ');
  await expect(ada.getByText(/^(Draft saved|Saved) /)).toBeVisible();

  // Cal opened the entry before any of that, and types in another field.
  await summary.fill('A summary from Cal, who had the old version open.');
  await expect(
    cal.getByText(/^Ada changed .*Body\. That’s in the form now, with your own changes\./),
  ).toBeVisible();
  await expect(cal.getByRole('textbox', { name: 'Title' })).toHaveValue('Welcome, from Ada');
  await expect(cal.getByRole('textbox', { name: 'Body' })).toContainText('Ada wrote this.');
  await expect(summary).toHaveValue('A summary from Cal, who had the old version open.');
  await expect(summary).toBeFocused();
  await expect(cal.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  await axe(cal);

  // Ada, still in the version before Cal's, takes Cal's change the same way.
  await ada.getByRole('textbox', { name: 'Title' }).fill('Welcome, from Ada again');
  await expect(ada.getByText(/^Cal changed Summary\./)).toBeVisible();
  await expect(ada.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  const published = await publishedAs(ada, 'src/content/blog/welcome.md');
  expect(published).toContain('Welcome, from Ada again');
  expect(published).toContain('A summary from Cal');
  expect(published).toContain('Ada wrote this.');
  await cal.context().close();
});

test('Publish never sends words the publisher hasn’t seen', async ({ page: ada, browser }) => {
  await withoutLive(ada);
  await signIn(ada, 'u_admin', '#/c/blog/e/welcome');
  await expect(ada.getByRole('textbox', { name: 'Title' })).toBeVisible();
  await ada.getByRole('textbox', { name: 'Title' }).fill('Welcome, seen by Ada');
  await expect(ada.getByText(/^(Draft saved|Saved) /)).toBeVisible();

  const cal = await (await browser.newContext()).newPage();
  await withoutLive(cal);
  await signIn(cal, 'u_contributor', '#/c/blog/e/welcome');
  await cal.getByRole('textbox', { name: 'Summary' }).fill('Cal’s late words.');
  await expect(cal.getByText(/^(Draft saved|Saved) /)).toBeVisible();

  const commits = github.log().length;
  await ada.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(ada.getByText(/changed this entry just now\. Look it over/)).toBeVisible();
  expect(github.log()).toHaveLength(commits);
  // Now Ada sees them, and the next press publishes.
  await expect(ada.getByRole('textbox', { name: 'Summary' })).toHaveValue('Cal’s late words.');
  const published = await publishedAs(ada, 'src/content/blog/welcome.md');
  expect(published).toContain('Cal’s late words.');
  await cal.context().close();
});

test('two people on one field: the second chooses, and a reload asks again', async ({
  page: ada,
  browser,
}) => {
  await withoutLive(ada);
  await signIn(ada, 'u_admin', '#/c/blog/e/welcome');
  const cal = await (await browser.newContext()).newPage();
  await withoutLive(cal);
  await signIn(cal, 'u_contributor', '#/c/blog/e/welcome');
  const title = cal.getByRole('textbox', { name: 'Title' });
  await expect(title).toBeVisible();
  await ada.getByRole('textbox', { name: 'Title' }).fill('Ada’s title');
  await ada.getByRole('textbox', { name: 'Summary' }).fill('Ada’s summary.');
  await expect(ada.getByText(/^(Draft saved|Saved) /)).toBeVisible();

  await title.fill('Cal’s title');
  const choice = cal.getByRole('region', { name: 'Ada Admin changed this too' });
  await expect(choice.getByRole('group', { name: 'Theirs: Title' })).toHaveText('Ada’s title');
  await expect(choice.getByRole('group', { name: 'Yours: Title' })).toHaveText('Cal’s title');
  await expect(cal.getByText('Not saved yet: choose which changes to keep')).toBeVisible();
  await axe(cal);

  // The question survives a reload: this used to save Cal's copy over Ada's.
  await cal.waitForTimeout(500);
  await cal.reload();
  await expect(choice).toBeVisible();
  await cal.waitForTimeout(2_000);
  await ada.reload();
  await expect(ada.getByRole('textbox', { name: 'Title' })).toHaveValue('Ada’s title');

  await choice.getByRole('button', { name: 'Use theirs: Title' }).click();
  await expect(choice).toHaveCount(0);
  await expect(title).toHaveValue('Ada’s title');
  await expect(title).toBeFocused();

  // And the other way: keeping one's own saves it over theirs, knowingly.
  await ada.getByRole('textbox', { name: 'Title' }).fill('Ada’s second title');
  await expect(ada.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  await title.fill('Cal’s second title');
  await choice.getByRole('button', { name: 'Keep yours: Title' }).click();
  await expect(cal.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  await ada.reload();
  await expect(ada.getByRole('textbox', { name: 'Title' })).toHaveValue('Cal’s second title');
  const published = await publishedAs(ada, 'src/content/blog/welcome.md');
  expect(published).toContain('Ada’s summary.');
  await cal.context().close();
});

test('says someone is in the item they opened beside an entry, and back in the entry once it closes', async ({
  page: ada,
  browser,
}) => {
  await ada.setViewportSize({ width: 1600, height: 900 });
  await signIn(ada, 'u_admin', '#/c/blog/e/harbor-at-dawn');
  await expect(ada.getByRole('textbox', { name: 'Body' })).toBeVisible();
  const cal = await (await browser.newContext()).newPage();
  await signIn(cal, 'u_contributor', '#/c/blog/e/harbor-at-dawn');
  await expect(cal.getByText('Ada is here too')).toBeVisible();

  const form = (depth: number) => ada.locator(`[data-form="${String(depth)}"]`);
  await form(0)
    .getByRole('button', { name: /^Open / })
    .first()
    .click();
  await expect(form(1).getByRole('textbox', { name: 'Name' })).toBeVisible();
  await expect(cal.getByText('Ada is here too')).toHaveCount(0);

  // The last form used counts: both are still open.
  await form(0).getByRole('textbox', { name: 'Summary' }).click();
  await expect(cal.getByText('Ada is editing this', { exact: true })).toBeVisible();
  await form(1).getByRole('textbox', { name: 'Name' }).click();
  await expect(cal.getByText('Ada is here too')).toHaveCount(0);
  await form(1)
    .getByRole('button', { name: /^Close/ })
    .click();
  await expect(cal.getByText('Ada is here too')).toBeVisible();
  await cal.context().close();
});

test('says who else is here, where they are, and brings their changes in as they save', async ({
  page: ada,
  browser,
}) => {
  await ada.setViewportSize({ width: 1600, height: 900 });
  await signIn(ada, 'u_admin', '#/c/blog/e/welcome');
  await expect(ada.getByRole('textbox', { name: 'Body' })).toBeVisible();
  await expect(ada.getByText(/here too/)).toHaveCount(0);

  const cal = await (await browser.newContext()).newPage();
  await signIn(cal, 'u_contributor', '#/c/blog/e/welcome');
  await expect(ada.getByText('Cal is here too')).toBeVisible();
  await expect(cal.getByText('Ada is here too')).toBeVisible();
  const row = ada.getByRole('row', { name: /Cal is editing/ });
  await expect(row).toContainText('Cal is editing');

  // The field Cal is in says so, and Ada's own field name doesn't change with it.
  const summary = cal.getByRole('textbox', { name: 'Summary' });
  await summary.click();
  await expect(ada.getByText('Cal is editing this', { exact: true })).toBeVisible();
  await expect(ada.getByRole('textbox', { name: 'Summary', exact: true })).toBeVisible();
  await axe(ada);
  await ada.getByRole('textbox', { name: 'Summary' }).click();
  await expect(
    ada.getByText('Cal is editing this too. You’ll choose if you both change it.'),
  ).toBeVisible();

  // Ada is in the body when Cal's summary comes in: nothing under Ada's hands moves.
  const body = ada.getByRole('textbox', { name: 'Body' });
  await body.click();
  await ada.waitForTimeout(100);
  await ada.keyboard.press('ControlOrMeta+End');
  await summary.fill('A summary from Cal, as Ada watched.');
  await expect(ada.getByRole('textbox', { name: 'Summary' })).toHaveValue(
    'A summary from Cal, as Ada watched.',
  );
  await expect(ada.getByText('Cal changed Summary. That’s in the form now.')).toBeVisible();
  await expect(body).toBeFocused();

  // Both write in the body, one after the other, and Ada's cursor keeps its place in the text.
  await expect(cal.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  await cal.getByRole('textbox', { name: 'Body' }).click();
  // The editor puts its own cursor back a moment after a click.
  await cal.waitForTimeout(100);
  await cal.keyboard.press('ControlOrMeta+Home');
  await cal.keyboard.type('Cal began it. ');
  await expect(body).toContainText('Cal began it.');
  await expect(body).toBeFocused();
  await ada.keyboard.type(' Ada ended it.');
  await expect(body).toContainText(/Ada ended it\.$/);
  await expect(cal.getByRole('textbox', { name: 'Body' })).toContainText('Ada ended it.');
  await axe(ada);

  // On a phone it's the form's first line, and says where they are.
  await ada.setViewportSize({ width: 390, height: 800 });
  await expect(ada.getByText(/^Cal is here too, in Body$/)).toBeVisible();
  await axe(ada);
  // What waits to be published has no room beside the site's menus, so it's in the Site menu.
  await expect(ada.getByRole('button', { name: /^\d+ changes?/ })).toHaveCount(0);
  await ada.getByRole('button', { name: 'Site', exact: true }).click();
  await ada.getByRole('menuitem', { name: /^\d+ changes?/ }).click();
  await expect(ada.getByRole('dialog', { name: 'Changes' })).toBeVisible();
  await ada.keyboard.press('Escape');
  await expect(ada.getByRole('button', { name: 'Site', exact: true })).toBeFocused();

  await cal.context().close();
  await expect(ada.getByText(/here too/)).toHaveCount(0);
});

test('keeps unsaved changes on this device while the cloud is down, through a reload', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/c/blog/e/harbor-at-dawn');
  const title = page.getByRole('textbox', { name: 'Title' });
  await expect(title).toHaveValue('Harbor at dawn, mine');
  await control('down', { down: true });
  await title.fill('Harbor at dawn, offline');
  await expect(page.getByText('Can’t reach Vesper. Kept on this device')).toBeVisible();

  // A reload while it's down: the studio says so, and nothing is lost.
  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Vesper couldn’t be reached' }),
  ).toBeVisible();
  await axe(page);
  await control('down', { down: false });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(title).toHaveValue('Harbor at dawn, offline');
  await expect(
    page.getByText('Your unsaved changes were kept on this device, and are back.'),
  ).toBeVisible();
  await expect(page.getByText(/^(Draft saved|Saved) /)).toBeVisible();
  const state = (await control('state')) as { drafts: { files: string[] }[] };
  expect(state.drafts.flatMap((d) => d.files)).toContain(HARBOR);
});

// Scheduled publishing in the cloud (spec §6.17, Phase 4.5's criterion 1 here):
// the fake cloud's scheduling clock is moved on, and what fell due runs.
const COMMENCEMENT = 'src/content/events/spring-commencement.md';
const BOOK_SALE = 'src/content/events/book-sale.md';
type ScheduleState = {
  holds: { at: string; state: string }[];
  rebuilds: { at: string; via: string }[];
  dispatches: { event_type: string; client_payload: { at?: string } }[];
};
/** A time to the minute, as the Schedule dialog keeps it. */
const minute = (ms: number) => new Date(Math.ceil(ms / 60_000) * 60_000);
/** That time as the dialog takes it: wall time in the site's zone. */
const siteWall = (at: Date) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(at)
    .replace(' ', 'T');

test('adds a new item with one button, which publishes it, picks it and closes its pane', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, 'u_admin', '#/c/blog/e/harbor-at-dawn');
  const form = (depth: number) => page.locator(`[data-form="${String(depth)}"]`);
  const publish = page.getByRole('button', { name: 'Publish', exact: true });
  await page.getByRole('button', { name: 'Add to People for Author' }).click();
  await form(1).getByRole('textbox', { name: 'Name' }).fill('Quinn Vale');
  await form(1).getByRole('textbox', { name: 'Email' }).fill('quinn@example.com');
  // One thing to do at a time: the post's own Publish waits until the author is there.
  await expect(publish).toHaveCount(0);
  await expect(form(1).getByRole('button', { name: 'Save draft' })).toHaveCount(0);
  await axe(page);
  const commits = github.log().length;
  await form(1).getByRole('button', { name: 'Add this author' }).click();
  await expect(form(1)).toHaveCount(0);
  await expect(form(0).getByRole('combobox', { name: /^Author/ })).toHaveValue('Quinn Vale');
  expect(github.log()).toHaveLength(commits + 1);
  expect(text('src/data/authors.json')).toContain('Quinn Vale');
  await expect(publish).toBeVisible();
  await expect(form(0).getByRole('status').first()).toHaveText(
    /^Live with unpublished edits · Saved /,
  );
});

test('publishes an entry together with the new item it uses, as one commit', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // An author who is only a draft so far.
  await signIn(page, 'u_admin', '#/c/authors/new');
  const form = (depth: number) => page.locator(`[data-form="${String(depth)}"]`);
  await form(0).getByRole('textbox', { name: 'Name' }).fill('Zed Quill');
  await form(0).getByRole('textbox', { name: 'Email' }).fill('zed@example.com');
  await form(0).getByRole('button', { name: 'Save draft' }).click();
  await expect(form(0).getByRole('status').first()).toHaveText(/Draft saved /);
  await page.goto(`${page.url().split('#')[0] ?? ''}#/c/blog/e/harbor-at-dawn`);
  const author = form(0).getByRole('combobox', { name: /^Author/ });
  // Arriving moves focus to the heading, which would close a list opened before it.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(author).toHaveValue('Quinn Vale');
  await author.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Zed');
  await expect(page.getByRole('option', { name: /^Zed Quill/ })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(author).toHaveValue('Zed Quill');
  await expect(form(0).getByRole('status').first()).toHaveText(/· Saved /);

  const commits = github.log().length;
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish what it uses too?' });
  // Authors share one file the site already has: the new one is still found.
  await expect(dialog.getByText('Zed Quill')).toBeVisible();
  // React Aria's announcement of the saving button outlives that button by some seconds.
  await expect(page.locator('[data-live-announcer] [role="img"]')).toHaveCount(0, {
    timeout: 10_000,
  });
  await axe(page);
  await dialog.getByRole('button', { name: 'Publish both' }).click();
  await expect.poll(() => github.log().length).toBe(commits + 1);
  expect(text(HARBOR)).toContain('author: zed-quill');
  expect(text('src/data/authors.json')).toContain('Zed Quill');
});

test('rebuilds at a scheduled time through the workflow’s dispatch, once', async ({ page }) => {
  await control('schedule', { trigger: 'dispatch', holdScheduledDrafts: false });
  const at = minute(Date.now() + 5 * 60_000);
  await signIn(page, 'u_admin', '#/c/events/e/spring-commencement');
  await page.getByRole('textbox', { name: 'Title' }).fill('Spring commencement, 2027');
  // Publishing waits for the draft: pressed while it saves, it does nothing (PLAN.md).
  await expect(page.getByRole('main').getByRole('status').first()).toHaveText(
    /(Draft saved|· Saved) /,
  );
  await page.getByRole('button', { name: 'More ways to publish' }).click();
  await page.getByRole('menuitem', { name: 'Schedule…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule' });
  await dialog.getByLabel('Comes down (optional)').fill(siteWall(at));
  // With a trigger, the cloud keeps the time exactly.
  await expect(dialog.getByText(/^Comes down at \w{3}, \w{3} \d+, /)).toBeVisible();
  await axe(page);
  await dialog.getByRole('button', { name: 'Schedule' }).click();
  await expect.poll(() => text(COMMENCEMENT)).toContain('unpublishAt: ');
  expect(((await control('state')) as ScheduleState).rebuilds).toEqual([]);

  await control('advance', { ms: 10 * 60_000 });
  const state = (await control('state')) as ScheduleState;
  expect(state.rebuilds).toEqual([{ at: at.toISOString(), via: 'dispatch' }]);
  expect(state.dispatches).toEqual([
    { event_type: 'vesper-rebuild', client_payload: { at: at.toISOString() } },
  ]);
});

test('holds a scheduled draft in Vesper, and publishes it as one commit at its time', async ({
  page,
}) => {
  await control('schedule', { trigger: 'dispatch', holdScheduledDrafts: true });
  // Later than the clock the last test moved on.
  const at = minute(Date.now() + 30 * 60_000);
  github.commitFiles(
    {
      [BOOK_SALE]: `---\ntitle: Book sale\nsummary: Used books.\nstartsAt: 2027-05-15T10:00:00-04:00\nlocation: main-campus\npublishAt: ${at.toISOString()}\n---\n\nBooks.\n`,
    },
    'Add “Book sale” in Events',
    'developer',
  );
  await signIn(page, 'u_admin', '#/c/events/e/book-sale');
  await expect(page.getByRole('main').getByRole('status').first()).toHaveText(/^Scheduled · /);
  await page.getByRole('textbox', { name: 'Title' }).fill('Book sale, all week');
  await expect(page.getByRole('main').getByRole('status').first()).toHaveText(
    /(Draft saved|· Saved) /,
  );
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(
    page.getByText(/^Scheduled\. Vesper keeps it as a draft until .+, then publishes it\.$/),
  ).toBeVisible();
  const commits = github.log().length;
  expect(text(BOOK_SALE)).toContain('title: Book sale\n');

  await control('advance', { ms: 40 * 60_000 });
  expect(github.log()).toHaveLength(commits + 1);
  expect(github.log()[0]?.message).toMatch(/\nVesper-Editor: u_admin\n/);
  expect(text(BOOK_SALE)).toContain('title: Book sale, all week\n');
  const state = (await control('state')) as ScheduleState;
  expect(state.holds.at(-1)).toMatchObject({ state: 'started', at: at.toISOString() });
  // Its publish starts the site's build, so no rebuild is asked for beside it.
  expect(state.dispatches).toHaveLength(1);
});
