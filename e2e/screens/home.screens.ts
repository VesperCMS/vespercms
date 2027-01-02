import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  expect,
  test,
  type Browser,
  type FrameLocator,
  type Locator,
  type Page,
} from '@playwright/test';
import type { StudioBranding } from '@vespercms/core';
import { codeToHtml } from 'shiki';

/*
 * The studio's pictures on vespercms.com's home page, taken from the
 * playground's hosted studio, signed in to the fake cloud, as a site's
 * editors see it: `npm run screens` (playwright.screens.config.ts).
 * Each shot is taken in the light and the dark theme, since the studio
 * follows the system's, and written to apps/site/src/assets/home/ as
 * <name>-light.png and <name>-dark.png.
 *
 * Every picture is 1800 × 1200 pixels (3:2), or 1200 wide in a shape of its
 * own for the small ones laid over another. A shot names its frame, the
 * part of the screen it shows, in CSS pixels, and is taken at the scale
 * that makes the frame that wide: a close-up of one field comes out
 * larger than the whole studio, so it reads at the size the home page
 * shows it. Close-ups are cut from a window tall enough that their pane
 * doesn't scroll, so nothing sits under the panes' glass headers.
 *
 * Every picture shows a screen at rest: no pointer over anything, no focus,
 * fonts and images loaded. The one of a click on the preview keeps both, since
 * they're what it shows. A shot that needs a draft leaves it in the fake
 * cloud, so those come last and make the same one in each theme.
 */

const CLOUD = 'http://127.0.0.1:4406';
const STUDIO = 'http://studio.localhost:4407';

const OUT = fileURLToPath(new URL('../../apps/site/src/assets/home/', import.meta.url));
const PICTURE_WIDTH = 1800;
const INSET_WIDTH = 1200;
const THEMES = ['light', 'dark'] as const;
/** Tall enough that a whole entry lays out without its pane scrolling. */
const TALL = { width: 1200, height: 4200 };

type Point = { x: number; y: number };

type Shot = {
  name: string;
  /** The frame's width in CSS pixels; its height is two thirds of that. */
  frame: number;
  /** A small picture laid over another: the frame's own height, and 1200 pixels wide. */
  inset?: number;
  /** An organization's brand on the studio, and its site's name. */
  brand?: StudioBranding & { siteName: string };
  /** The window; the frame by default. */
  viewport?: { width: number; height: number };
  /** Panes folded into strips, as a viewer leaves them (kept in localStorage). */
  folded?: ('structure' | 'list')[];
  /** The site has hosted previews, so its entries have a Preview button. */
  preview?: true;
  /** Keep the pointer and the focus where `prepare` left them. */
  inUse?: true;
  url: string;
  /**
   * Brings the screen to rest, and says where the frame's top left goes
   * when it isn't 0, 0. Shots choose edges that fall between lines of text.
   */
  prepare: (
    page: Page,
    frame: number,
    context: { browser: Browser; theme: (typeof THEMES)[number] },
  ) => Promise<Point | undefined>;
};

const control = (path: string, body: unknown) =>
  fetch(`${CLOUD}/__test/${path}`, { method: 'POST', body: JSON.stringify(body) });

async function signIn(page: Page, person: string): Promise<void> {
  await control('sign-in-as', { id: person });
  await page.goto(`${STUDIO}/`);
  await page.getByRole('button', { name: 'Sign in with Vesper' }).click();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeAttached({
    timeout: 30_000,
  });
}

/** What someone sent with the contact form, `minutes` ago. */
const sent = (name: string, minutes: number, message: string, more: object = {}) => ({
  form: 'contact',
  values: {
    name,
    email: `${name.split(' ')[0]?.toLowerCase() ?? ''}@mail.example`,
    department: 'admissions',
    message,
  },
  createdAt: new Date(Date.now() - minutes * 60_000).toISOString(),
  expiresAt: new Date(Date.now() + 300 * 86_400_000).toISOString(),
  ...more,
});

/** The schema beside its field, for the developers' picture: the playground's own lines. */
const SCHEMA = `const events = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/events',
  }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    startsAt: fields.datetime(),
    endsAt: fields.datetime().optional(),
    location: reference('locations'),
  }),
});`;

/** Opens the preview of the entry on screen, and returns its page once it can be clicked. */
async function openPreview(page: Page) {
  await control('preview', { state: 'ready' });
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const frame = page.frameLocator('iframe[title^="Preview of"]');
  await expect(frame.getByRole('button', { name: /^Edit Title/ }).first()).toBeAttached({
    timeout: 30_000,
  });
  return frame;
}

/** Waits for the page's own picture, in the crop it has at this width: the check on the studio's doesn't see it. */
async function pictureIn(frame: FrameLocator, crop: 'wide' | 'square') {
  await expect
    .poll(() =>
      frame.locator('img.hero').evaluate((image: HTMLImageElement) => {
        if (!image.complete || image.naturalWidth === 0) return 'loading';
        return image.naturalWidth > image.naturalHeight * 1.2 ? 'wide' : 'square';
      }),
    )
    .toBe(crop);
}

async function box(target: Locator) {
  const found = await target.boundingBox();
  if (!found) throw new Error('not on screen');
  return found;
}

/**
 * The top left of a frame `width` wide, centred across `column`, with its
 * top edge at `edge.top` or its bottom edge at `edge.bottom`, in whole
 * pixels so text stays crisp.
 */
async function place(
  width: number,
  column: Locator,
  edge: { top: number } | { bottom: number },
): Promise<Point> {
  const across = await box(column);
  const top = 'top' in edge ? edge.top : edge.bottom - (width * 2) / 3;
  return { x: Math.round(across.x + across.width / 2 - width / 2), y: Math.round(top) };
}

const topOf = async (target: Locator) => (await box(target)).y;
const bottomOf = async (target: Locator) => {
  const found = await box(target);
  return found.y + found.height;
};

/**
 * Puts the caret in `text` and leaves the body. When it loads, a body's
 * selection is its last block, which is drawn outlined; a click moves it
 * into the text, as an editor's first click does.
 */
async function settleBody(page: Page, text: Locator) {
  await text.click({ position: { x: 2, y: 2 } });
  await expect(page.getByRole('textbox', { name: 'Body' })).toBeFocused();
}

const shots: Shot[] = [
  {
    // Fields from the schema: title, the entry's tabs, a summary, and an
    // image field with its alt text, beside the collection's list.
    name: 'editor',
    frame: 1272,
    folded: ['structure'],
    url: '#/c/blog/e/harbor-at-dawn',
    prepare: async (page) => {
      await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Harbor at dawn');
      const hero = page.getByRole('group', { name: 'Hero (optional)' });
      await expect(hero.getByRole('textbox', { name: 'Alt text' })).toBeVisible();
      // Its picture comes from the repository, after the rest.
      await expect(hero.locator('img').first()).toBeVisible();
      return undefined;
    },
  },
  {
    // The site's page beside the form, its title clicked: outlined on the
    // page, and focused in the form.
    name: 'preview',
    frame: 1200,
    preview: true,
    inUse: true,
    url: '#/c/blog/e/harbor-at-dawn',
    prepare: async (page) => {
      const frame = await openPreview(page);
      await pictureIn(frame, 'wide');
      await frame.getByRole('heading', { level: 1 }).click();
      await expect(page.getByRole('textbox', { name: 'Title' })).toBeFocused();
      await expect(frame.locator('vesper-preview-overlay .box')).toBeVisible();
      return undefined;
    },
  },
  {
    // The same page as wide as a phone.
    name: 'preview-phone',
    frame: 1200,
    preview: true,
    url: '#/c/blog/e/harbor-at-dawn',
    prepare: async (page) => {
      const frame = await openPreview(page);
      await page.getByRole('button', { name: 'Phone size' }).click();
      await expect
        .poll(() => frame.locator('body').evaluate(() => window.innerWidth))
        .toBeLessThan(500);
      // A phone gets the square crop, fetched as the page narrows.
      await pictureIn(frame, 'square');
      return undefined;
    },
  },
  {
    // Markdoc tags as blocks: two callouts, a video and a partial. 870
    // wide, the frame holds the whole body, from under the summary to just
    // above the keyboard hint.
    name: 'blocks',
    frame: 870,
    viewport: TALL,
    folded: ['structure', 'list'],
    url: '#/c/docs/e/guides%2Fwriting-callouts',
    prepare: async (page, frame) => {
      const body = page.getByRole('textbox', { name: 'Body' });
      await expect(body.getByText('Callout · Warning')).toBeVisible();
      await settleBody(page, body.getByText('Callouts hold a short paragraph'));
      const hint = page.getByText('Type / to insert a block', { exact: false });
      return place(frame, body, { bottom: (await topOf(hint)) - 4 });
    },
  },
  {
    // A page tree: the open page's ancestors unfold to show it. 945 wide,
    // the frame ends between two rows of the outline; the page beside it
    // scrolls a little, within its top margin, so the frame ends below a
    // switch rather than through it.
    name: 'outline',
    frame: 945,
    folded: ['structure'],
    url: '#/c/pages/e/academics%2Fnursing%2Fclinical-placements',
    prepare: async (page) => {
      const grid = page.getByRole('treegrid', { name: 'Pages' });
      await expect(grid.getByRole('row', { name: 'Clinical placements' })).toBeVisible();
      const title = page.getByRole('textbox', { name: 'Title' });
      await expect(title).toHaveValue('Clinical placements');
      await title.evaluate((field) => {
        let pane = field.parentElement;
        while (pane && !['auto', 'scroll'].includes(getComputedStyle(pane).overflowY)) {
          pane = pane.parentElement;
        }
        if (!pane) throw new Error('the editor has no scrolling pane');
        pane.scrollTop = 20;
      });
      return undefined;
    },
  },
  {
    // The focal point and the crops it makes, under the image field.
    name: 'focal',
    frame: 900,
    viewport: TALL,
    folded: ['structure', 'list'],
    url: '#/c/blog/e/harbor-at-dawn',
    prepare: async (page, frame) => {
      const hero = page.getByRole('group', { name: 'Hero (optional)' });
      const disclosure = hero.getByRole('button', { name: 'Focal point & crops' });
      await disclosure.click();
      await expect(hero.getByText('Wide · 16:9')).toBeVisible();
      return place(frame, hero, { top: (await topOf(disclosure)) - 24 });
    },
  },
  {
    // The body's accessibility notes under the end of the body: alt text,
    // headings and a vague link. 1029 wide, the frame ends after the link's
    // note and starts between the Video heading and the first video. Not
    // "a11y": the site's e2e keeps any file so named out of dist, for the report.
    name: 'notes',
    frame: 1029,
    viewport: TALL,
    folded: ['structure', 'list'],
    url: '#/c/fixtures/e/accessibility-mistakes',
    prepare: async (page, frame) => {
      await expect(page.getByRole('button', { name: '17 accessibility notes' })).toBeVisible({
        timeout: 30_000,
      });
      const body = page.getByRole('textbox', { name: 'Body' });
      await settleBody(page, body.getByRole('heading', { name: 'Video' }));
      const notes = page.getByRole('list', { name: 'Accessibility notes in the body' });
      const link = notes.getByRole('listitem').filter({ hasText: 'Link “click here”' });
      return place(frame, notes, { bottom: (await bottomOf(link)) + 6 });
    },
  },
  {
    // Site → Media: every image and file, with the pages that use it.
    name: 'media',
    frame: 1200,
    url: '#/media',
    prepare: async (page) => {
      await expect(
        page.getByRole('heading', { level: 2, name: 'harbor-at-dawn.jpg' }),
      ).toBeVisible();
      return undefined;
    },
  },
  {
    // The same event, open by two people: one is in its Summary.
    name: 'together',
    frame: 1110,
    folded: ['structure'],
    url: '#/c/events/e/spring-commencement',
    prepare: async (page, _frame, { browser }) => {
      const other = await (await browser.newContext()).newPage();
      await signIn(other, 'u_contributor');
      await other.goto(`${STUDIO}/#/c/events/e/spring-commencement`);
      await other.getByRole('textbox', { name: 'Summary' }).click();
      await expect(page.getByText('Cal is editing this', { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      return undefined;
    },
  },
  {
    // The form builder and the form it makes, side by side.
    name: 'forms',
    frame: 1230,
    folded: ['structure', 'list'],
    url: '#/forms/f/room-booking',
    prepare: async (page) => {
      await page.getByRole('tab', { name: 'Questions' }).click();
      await page
        .getByRole('button', { name: /Which room would you like/ })
        .first()
        .waitFor();
      return undefined;
    },
  },
  {
    // What people sent, beside the message one of them wrote.
    name: 'submissions',
    frame: 630,
    viewport: { width: 1240, height: 827 },
    folded: ['structure', 'list'],
    url: '#/forms/f/contact',
    prepare: async (page) => {
      await expect(page.getByRole('link', { name: /^Maya Ellis/ })).toBeVisible();
      return { x: 72, y: Math.round((await topOf(page.getByRole('tablist'))) - 12) };
    },
  },
  {
    // Two of those messages close up, for the content teams' picture.
    name: 'messages',
    frame: 420,
    inset: 262,
    viewport: { width: 900, height: 900 },
    folded: ['structure', 'list'],
    url: '#/forms/f/contact',
    prepare: async (page) => {
      const at = await box(page.getByRole('link', { name: /^Maya Ellis/ }));
      return { x: Math.round(at.x - 48), y: Math.round(at.y - 14) };
    },
  },
  {
    // Where a client's studio gets its look.
    name: 'branding',
    frame: 960,
    // Tall enough that the top bar's choice is on screen to be made.
    viewport: { width: 960, height: 1400 },
    folded: ['structure'],
    url: '#/admin/branding',
    prepare: async (page) => {
      await expect(page.getByRole('heading', { level: 1, name: 'Branding' })).toBeVisible();
      // The studio wears it as it's chosen; nothing is saved.
      await page.getByRole('textbox', { name: 'Brand color', exact: true }).fill('#701471');
      await page.getByRole('radio', { name: 'Your brand color' }).check({ force: true });
      return undefined;
    },
  },
  {
    // Two clients' studios, each in its own colors.
    name: 'client-one',
    frame: 660,
    viewport: { width: 1100, height: 733 },
    brand: { siteName: 'Highlands College', brand: '#701471', backgrounds: 'plain', bar: 'brand' },
    url: '#/c/blog/e/harbor-at-dawn',
    prepare: async (page) => {
      await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Harbor at dawn');
      return { x: 0, y: 0 };
    },
  },
  {
    name: 'client-two',
    frame: 420,
    inset: 262,
    viewport: { width: 1100, height: 733 },
    brand: { siteName: 'Larkfield Library', brand: '#1d4f91', backgrounds: 'plain', bar: 'brand' },
    url: '#/c/events',
    prepare: async (page) => {
      await expect(page.getByRole('row', { name: /Spring commencement/ })).toBeVisible();
      return { x: 0, y: 0 };
    },
  },
  {
    // The schema a developer writes. Not the studio, so its page is drawn here.
    name: 'schema',
    frame: 480,
    url: '',
    prepare: async (page, _frame, { theme }) => {
      const code = await codeToHtml(SCHEMA, {
        lang: 'ts',
        theme: theme === 'dark' ? 'github-dark-default' : 'github-light-high-contrast',
      });
      const [ink, bar, line, paper] =
        theme === 'dark'
          ? ['#bdb5ae', '#26211d', '#3f3833', '#1a1613']
          : ['#5f564f', '#faf6f1', '#e6ded6', '#ffffff'];
      await page.setContent(`<style>
        body { margin: 0; background: ${paper}; }
        header { padding: 12px 20px; font: 13px ui-monospace, 'DejaVu Sans Mono', monospace;
          color: ${ink}; background: ${bar}; border-bottom: 1px solid ${line}; }
        pre { margin: 0; padding: 18px 20px; background: none !important;
          font: 13px/1.6 ui-monospace, 'DejaVu Sans Mono', monospace; }
      </style><header>src/content.config.ts</header>${code}`);
      return undefined;
    },
  },
  {
    // The fields those lines make.
    name: 'fields',
    frame: 420,
    inset: 262,
    viewport: TALL,
    folded: ['structure', 'list'],
    url: '#/c/events/e/spring-commencement',
    prepare: async (page) => {
      const starts = page.getByText('Starts at', { exact: true }).first();
      const at = await box(starts);
      return { x: Math.round(at.x - 20), y: Math.round(at.y - 20) };
    },
  },
  {
    // An event with a time to go live and a time to come down.
    name: 'schedule',
    frame: 960,
    viewport: { width: 1200, height: 800 },
    url: '#/c/events/e/guest-lecture',
    prepare: async (page) => {
      await page.getByRole('tab', { name: 'Details' }).click();
      await page.getByRole('button', { name: 'Change schedule…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Change schedule' });
      await expect(dialog.getByLabel('Goes live (optional)')).toHaveValue(/-02-04T09:00$/);
      // The dialog fades in, over a page that fades out.
      await page.waitForTimeout(600);
      const at = await box(dialog);
      return {
        x: Math.round(at.x + at.width / 2 - 480),
        y: Math.round(at.y + at.height / 2 - 320),
      };
    },
  },
  {
    // The start page: what's waiting, for the content teams' picture.
    name: 'start',
    frame: 600,
    viewport: { width: 1000, height: 700 },
    folded: ['structure'],
    url: '#/',
    prepare: async (page) => {
      // A draft, saved as it's typed; in the second theme it's there already.
      await page.goto(`${STUDIO}/#/c/events/e/spring-commencement`);
      const words = 'Graduation for the class of 2027, outdoors on the green.';
      const summary = page.getByRole('textbox', { name: 'Summary' });
      await expect(summary).toHaveValue(/^Graduation/);
      if ((await summary.inputValue()) !== words) await summary.fill(words);
      await expect(page.getByRole('button', { name: '1 change' })).toBeVisible();
      await page.goto(`${STUDIO}/#/`);
      await expect(page.getByText('Waiting to be published')).toBeVisible();
      return { x: 40, y: 56 };
    },
  },
];

/** A PNG's width and height, from its header. */
function pngSize(path: string) {
  const bytes = readFileSync(path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

mkdirSync(OUT, { recursive: true });

test.beforeAll(async () => {
  await control('schedule', { trigger: 'dispatch', holdScheduledDrafts: true });
  await control('forms', {
    submissions: [
      sent('Maya Ellis', 6, 'Could I sit in on a nursing class before I apply?'),
      sent('Theo Grant', 48, 'What time does the spring open house start?'),
      sent('Priya Nair', 95, 'Is there parking near the main campus?'),
      sent('Jonah Reyes', 170, 'Do you take transfer credits from out of state?'),
    ].map((one, i) => ({ id: `sub_${String(i)}`, ...one })),
  });
});

for (const shot of shots) {
  for (const theme of THEMES) {
    test(`${shot.name}, ${theme}`, async ({ browser }) => {
      const width = shot.inset ? INSET_WIDTH : PICTURE_WIDTH;
      const frame = { width: shot.frame, height: shot.inset ?? (shot.frame * 2) / 3 };
      const context = await browser.newContext({
        viewport: shot.viewport ?? frame,
        deviceScaleFactor: width / frame.width,
        colorScheme: theme,
        reducedMotion: 'reduce',
      });
      // Hermetic, as in the e2e tests: nothing loads from off this computer.
      await context.route('**/*', (route) =>
        /^(127\.0\.0\.1|([a-z]+\.)*localhost)$/.test(new URL(route.request().url()).hostname) ||
        /^(data|blob):/.test(route.request().url())
          ? route.continue()
          : route.abort(),
      );
      if (shot.brand) {
        // The stand-in reads the brand from here (scripts/hosted-studio.mjs).
        const { siteName, ...branding } = shot.brand;
        await context.addCookies(
          Object.entries({
            'test-branding': JSON.stringify(branding),
            'test-site-name': siteName,
          }).map(([name, value]) => ({ name, value: encodeURIComponent(value), url: STUDIO })),
        );
      }
      if (shot.preview)
        await context.addCookies([{ name: 'test-preview', value: '1', url: STUDIO }]);
      await context.addInitScript(
        (folded) => {
          localStorage.setItem('vesper:collapsed-panes', folded);
        },
        (shot.folded ?? []).join(','),
      );
      const page = await context.newPage();
      if (shot.url) {
        await signIn(page, 'u_admin');
        await page.goto(`${STUDIO}/${shot.url}`);
        await expect(page.getByRole('banner')).toBeVisible({ timeout: 60_000 });
      }

      const at = (await shot.prepare(page, frame.width, { browser, theme })) ?? { x: 0, y: 0 };
      const clip = { ...at, ...frame };

      // At rest: no pointer over anything, nothing focused, fonts and images in.
      if (!shot.inUse) {
        await page.mouse.move(0, 0);
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        });
      }
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(
        ({ x, y, width, height }) =>
          [...document.images].every((image) => {
            const at = image.getBoundingClientRect();
            const shown =
              at.width > 0 &&
              at.right > x &&
              at.left < x + width &&
              at.bottom > y &&
              at.top < y + height;
            return !shown || (image.complete && image.naturalWidth > 0);
          }),
        clip,
      );

      const path = `${OUT}${shot.name}-${theme}.png`;
      await page.screenshot({ path, clip, animations: 'disabled', caret: 'hide', scale: 'device' });
      expect(pngSize(path)).toEqual({
        width,
        height: Math.round((width * frame.height) / frame.width),
      });
      await context.close();
    });
  }
}
