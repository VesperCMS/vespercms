import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/*
 * What people sent, in the hosted studio against the fake cloud: a site
 * admin's Submissions tab beside the builder, the studio of someone who
 * only handles forms, the keyboard, and a phone. The tests share the fake
 * cloud's submissions, so each puts its own there first.
 */

test.describe.configure({ mode: 'serial' });

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';

const sent = (id: string, name: string, minutes: number, more: object = {}) => ({
  id,
  form: 'contact',
  values: {
    name,
    email: `${name.split(' ')[0]?.toLowerCase() ?? ''}@example.edu`,
    department: 'admissions',
    message: `Hello, this is ${name}. When does the library open on Sunday?`,
  },
  createdAt: new Date(Date.now() - minutes * 60_000).toISOString(),
  expiresAt: new Date(Date.now() + 300 * 86_400_000).toISOString(),
  ...more,
});

async function control(path: string, body: unknown): Promise<void> {
  await fetch(`${CLOUD}/__test/${path}`, { method: 'POST', body: JSON.stringify(body) });
}

async function signIn(page: Page, person: string, route: string): Promise<void> {
  await control('sign-in-as', { id: person });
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

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1720, height: 900 });
  await control('forms', {
    kill: false,
    form: 'contact',
    settings: {
      notify: ['desk@example.edu'],
      match: 'first',
      rules: [
        {
          id: 'r1',
          when: { field: 'department', op: 'is', value: 'admissions' },
          notify: ['a@example.edu'],
        },
      ],
    },
    submissions: [
      sent('sub_ann', 'Ann Archer', 5, {
        fired: ['r1'],
        deliveries: [{ kind: 'notification', to: 'a@example.edu', status: 'sent' }],
      }),
      sent('sub_ben', 'Ben Baker', 60),
      sent('sub_cat', 'Cat Cole', 3000),
      sent('sub_spam', 'Cheap Pills', 90, { status: 'spam', spam: 'spam' }),
    ],
  });
});

test('an admin reads and handles what people sent, beside the form', async ({ page }) => {
  await signIn(page, 'u_admin', '#/forms');
  const form = page.getByRole('link', { name: /^Contact us/ });
  await expect(form).toContainText('3 new · 4 in all');
  await form.click();
  await expect(page.getByRole('tab', { name: 'Submissions' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('Choose a submission to read it.')).toBeVisible();
  await axe(page);

  await page.getByRole('link', { name: /^Ann Archer/ }).click();
  const reading = page.getByRole('main', { name: 'Ann Archer' });
  await expect(reading.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(reading.getByText('Department is Admissions', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Ann Archer/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await axe(page);
  // One primary button on the screen (spec §10.4): the submission's.
  await reading.getByRole('button', { name: 'Mark handled' }).click();
  await expect(reading.getByText(/^Handled by you/)).toBeVisible();
  await expect(form).toContainText('2 new · 4 in all');

  // Every one, with its state in words.
  await page.getByRole('button', { name: 'Show: New' }).click();
  await page.getByRole('menuitemradio', { name: 'All (4)' }).click();
  await expect(page.getByRole('link', { name: /^Cheap Pills/ })).toContainText('Spam');
  await expect(page.getByRole('link', { name: /^Ann Archer/ })).toContainText('Handled');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'More actions for Contact us' }).click();
  await page.getByRole('menuitem', { name: 'Export what’s shown' }).click();
  expect((await download).suggestedFilename()).toBe('Contact us.csv');
});

test('unsaved questions survive reading a submission, and the tabs keep their place', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/forms/f/room-booking');
  await expect(page.getByText('Submissions show here as people send them.')).toBeVisible();
  await control('forms', {
    submissions: [
      {
        id: 'sub_room',
        form: 'room-booking',
        values: { 'your-name': 'Rae Room', email: 'rae@example.edu' },
      },
    ],
  });
  await page.reload();
  await expect(page.getByRole('link', { name: /^Rae Room/ })).toBeVisible();
  // Nothing saves while the cloud is away, so what's typed is only on this page.
  await page.getByRole('tab', { name: 'Questions' }).click();
  await expect(page.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await page.route(`${CLOUD}/api/**`, (route) => route.abort());
  await page.locator('[data-question] h3 button').first().click();
  const question = page.getByRole('textbox', { name: 'Question', exact: true });
  await question.fill('Who is asking?');
  await expect(page.getByText(/kept on this device/).first()).toBeVisible();
  await page.unroute(`${CLOUD}/api/**`);
  await page.getByRole('tab', { name: 'Submissions' }).click();
  await page.getByRole('link', { name: /^Rae Room/ }).click();
  await expect(page.getByRole('main', { name: 'Rae Room' })).toBeVisible();

  const questions = page.getByRole('tab', { name: 'Questions' });
  await questions.click();
  await expect(question).toHaveValue('Who is asking?');
  await expect(page.getByRole('heading', { name: 'Rae Room' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await expect(questions).toBeFocused();
  await questions.press('ArrowLeft');
  await expect(page.getByRole('main', { name: 'Rae Room' })).toBeVisible();

  // The draft it leaves is this test's own.
  await questions.click();
  await page.getByRole('button', { name: /^More actions for/ }).click();
  await page.getByRole('menuitem', { name: 'Discard draft…' }).click();
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await expect(page.getByRole('main')).toBeVisible();
});

test('someone who only handles forms does it all from the keyboard', async ({ page }) => {
  await signIn(page, 'u_desk', '#/');
  await expect(page.getByRole('link', { name: /^Contact us/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Book a study room/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Media' })).toHaveCount(0);
  await axe(page);

  /** Tabs on until something with this name has focus, checking each stop draws a focus ring. */
  const tabTo = async (name: RegExp) => {
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      const { text, ring } = await page.evaluate(() => {
        const on = document.activeElement as HTMLElement;
        const label = on.closest('label') ?? on;
        const drawn = [on, label, ...label.querySelectorAll('*')].some(
          (one) => getComputedStyle(one).outlineStyle === 'solid',
        );
        return {
          text: on.getAttribute('aria-label') ?? label.textContent.trim(),
          ring: drawn || on === document.body,
        };
      });
      expect(ring, `a focus ring on “${text}”`).toBe(true);
      if (name.test(text)) return;
    }
    throw new Error(`Tab never reached ${String(name)}`);
  };
  await tabTo(/^Contact us/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeFocused();
  await tabTo(/^More actions for Contact us/);
  await tabTo(/^Show: New/);
  await tabTo(/^Choose Ann Archer/);
  await tabTo(/^Ann Archer/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Ann Archer' })).toBeFocused();
  await tabTo(/^Mark handled/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Mark new' })).toBeFocused();
  await tabTo(/^More actions for Ann Archer/);
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Delete…' }).press('Enter');
  const dialog = page.getByRole('alertdialog', { name: 'Delete this submission?' });
  await expect(dialog).toBeVisible();
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'More actions for Ann Archer' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Delete…' }).press('Enter');
  await dialog.getByRole('button', { name: 'Delete for good' }).press('Enter');
  // The form leads again, and what was deleted is gone.
  await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeFocused();
  await expect(page.getByRole('link', { name: /^Ann Archer/ })).toHaveCount(0);

  await page.getByRole('checkbox', { name: 'Choose Ben Baker' }).press('Space');
  await expect(page.getByText('1 chosen').first()).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Spam' }).press('Enter');
  await expect(page.getByRole('searchbox', { name: 'Search answers' })).toBeFocused();
  await expect(
    page.getByRole('status').filter({ hasText: '1 submission marked as spam.' }),
  ).toHaveCount(1);
});

test('on a phone, one screen at a time, each with a way back', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signIn(page, 'u_desk', '#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Forms' })).toBeVisible();
  await axe(page);
  await page.getByRole('link', { name: /^Contact us/ }).click();
  await page.getByRole('link', { name: /^Ben Baker/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ben Baker' })).toBeVisible();
  await axe(page);
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(wide).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: 'Submissions' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contact us' })).toBeVisible();
  await axe(page);
  await page.getByRole('link', { name: 'Forms', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Forms' })).toBeVisible();
});

test('a form’s Emails tab saves at once, and passes axe beside its preview and on a phone', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/forms/f/contact');
  await page.getByRole('tab', { name: 'Emails' }).click();
  const notify = page.getByRole('textbox', { name: /^Email each submission to/ });
  await expect(notify).toHaveValue('desk@example.edu');
  await page.getByRole('button', { name: /Confirmation email/ }).press('Enter');
  await page.keyboard.type('Send');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('We have your answers');
  await expect(page.getByRole('region', { name: 'Preview' })).toContainText('Hello Dana');
  await axe(page);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText(/^Saved/)).toBeVisible();
  await page.reload();
  await page.getByRole('tab', { name: 'Emails' }).click();
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue('We have your answers');

  await page.setViewportSize({ width: 320, height: 720 });
  await expect(page.getByRole('button', { name: 'To staff' })).toBeVisible();
  await axe(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test('a form is paused, its storage set and a longer rule written, by keyboard, each passing axe', async ({
  page,
}) => {
  await signIn(page, 'u_admin', '#/forms/f/contact');
  const more = page.getByRole('button', { name: 'More actions for Contact us' });
  const choose = async (name: string) => {
    await more.press('Enter');
    const item = page.getByRole('menuitem', { name });
    await expect(item).toBeVisible();
    await item.press('Enter');
  };
  await choose('Storage and spam…');
  const storage = page.getByRole('dialog', { name: 'Storage and spam' });
  const keep = storage.getByRole('button', { name: /Keep submissions for/ });
  await expect(keep).toBeVisible();
  await axe(page);
  await keep.press('Enter');
  await page.keyboard.type('1 year');
  await page.keyboard.press('Enter');
  await expect(keep).toContainText('1 year');
  await storage.getByRole('button', { name: 'Save' }).press('Enter');
  await expect(storage).toBeHidden();
  await expect(more).toBeFocused();

  await choose('Pause this form…');
  const pause = page.getByRole('alertdialog', { name: 'Pause “Contact us”?' });
  await axe(page);
  await pause.getByRole('button', { name: 'Pause the form' }).press('Enter');
  await expect(page.getByText('Paused. The form says')).toBeVisible();
  await expect(more).toBeFocused();
  await axe(page);
  await page.getByRole('button', { name: 'Take submissions again' }).press('Enter');
  await expect(page.getByText('The form is taking submissions again.')).toBeFocused();

  await page.getByRole('tab', { name: 'Emails' }).click();
  await page.getByRole('button', { name: 'Send some answers elsewhere' }).press('Enter');
  const rule = page.getByRole('group', { name: 'Rule 1' });
  await rule.getByRole('button', { name: /Compare/ }).press('Enter');
  await page.keyboard.type('is one of');
  await page.keyboard.press('Enter');
  await expect(rule.getByRole('checkbox', { name: 'Admissions' })).toBeChecked();
  await axe(page);
  const test = page.getByRole('button', { name: 'Test the rules…' });
  await test.press('Enter');
  const trying = page.getByRole('dialog', { name: 'Test the rules' });
  await trying.getByRole('button', { name: /Department/ }).press('Enter');
  await page.keyboard.type('Admissions');
  await page.keyboard.press('Enter');
  await trying.getByRole('button', { name: 'See what would happen' }).press('Enter');
  await expect(trying.getByRole('status')).toContainText('Rule 1 applies.');
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(test).toBeFocused();
  await page.setViewportSize({ width: 320, height: 720 });
  await axe(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
  await page.getByRole('button', { name: 'Remove rule 1' }).press('Enter');
});
