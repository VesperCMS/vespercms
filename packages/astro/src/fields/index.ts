import type { InlineLink } from '@vespercms/core';
import type { UploadLimits } from '@vespercms/core/forms';
import { z } from 'astro/zod';

/*
 * Field helpers (spec §6.3.2). Each one returns plain Zod with `.meta()`
 * attached: Astro validates it like any other schema, and the content file
 * holds a plain value. A site can drop the import and paste the Zod shown
 * next to each helper to get identical behavior.
 *
 * Everything comes from `astro/zod`, the copy Astro validates with, so the
 * meta hints are visible to Vesper (spec §6.3).
 */

/**
 * A hex colour, `"#1a73e8"` (8 digits with `alpha`).
 *
 * Raw equivalent: `z.string().regex(/^#[0-9a-f]{6}$/i).meta({ widget: 'color' })`.
 *
 * @param options.palette Named swatches, `{ Indigo: '#28335f' }`. The editor
 *   then shows a radio group of names instead of a full picker.
 * @param options.contrast What the colour is used for, so the studio can check
 *   it against the site's `a11y.backgrounds` (spec §6.18): `'text'` needs
 *   4.5:1, `'large-text'` and `'graphic'` 3:1. Without it, no check.
 */
export function color(
  options: {
    palette?: Record<string, string>;
    alpha?: boolean;
    contrast?: 'text' | 'large-text' | 'graphic';
  } = {},
) {
  const pattern = options.alpha ? /^#[0-9a-f]{8}$/i : /^#[0-9a-f]{6}$/i;
  return z
    .string()
    .regex(pattern)
    .meta(
      withOptions('color', {
        palette: options.palette,
        alpha: options.alpha,
        contrast: options.contrast,
      }),
    );
}

/**
 * A map position, `{ lat: 36.69, lng: -81.97 }`. The lat/lng number fields are
 * the real controls; the map is an enhancement.
 *
 * Raw equivalent: `z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).meta({ widget: 'geo' })`.
 */
export function geo(options: { defaultCenter?: { lat: number; lng: number }; zoom?: number } = {}) {
  return z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .meta(withOptions('geo', { defaultCenter: options.defaultCenter, zoom: options.zoom }));
}

/**
 * A URL slug, `"my-post"`, which follows another field until edited by hand.
 *
 * Raw equivalent: `z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).meta({ widget: 'slug', widgetOptions: { from: 'title' } })`.
 */
export function slug(options: { from?: string } = {}) {
  return z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .meta(withOptions('slug', { from: options.from }));
}

/** A web address. Raw equivalent: `z.url().meta({ widget: 'url' })`. */
export function url() {
  return z.url().meta({ widget: 'url' });
}

/** An email address. Raw equivalent: `z.email().meta({ widget: 'email', autocomplete: 'email' })`. */
export function email() {
  return z.email().meta({ widget: 'email', autocomplete: 'email' });
}

/**
 * A date and time, stored as ISO 8601. The editor shows the site's time zone in text.
 *
 * Raw equivalent: `z.coerce.date().meta({ widget: 'datetime' })`.
 */
export function datetime() {
  return z.coerce.date().meta({ widget: 'datetime' });
}

/**
 * A time of day, with no date: a schedule row's start, opening hours. The
 * studio shows the browser's time picker (6:00 PM in the US); the file
 * stores 24-hour `"18:00"`, which sorts as text and means the same anywhere.
 *
 * Raw equivalent: `z.iso.time({ precision: -1 }).meta({ widget: 'time' })`.
 */
export function time() {
  return z.iso.time({ precision: -1 }).meta({ widget: 'time' });
}

type SelectOptions =
  | readonly [string, ...string[]]
  | Readonly<Record<string, string>>
  | readonly { value: string; label: string }[];

/**
 * One of a fixed set of values. The editor shows the labels and stores the
 * values (a radio group for 4 or fewer options, otherwise a select).
 *
 * Raw equivalent: `z.enum(['a', 'b']).meta({ widgetOptions: { labels: { a: 'Alpha' } } })`.
 *
 * @param options Values (`['news', 'events']`), `{ value: label }`, or `[{ value, label }]`.
 */
export function select<const Options extends SelectOptions>(options: Options) {
  const pairs = optionPairs(options);
  // Typed by the names given, so `data.kind` is `'news' | 'events'`, not `string`.
  const [first, ...rest] = pairs.map(([value]) => value as NamesOf<Options>);
  if (first === undefined) throw new Error('fields.select() needs at least one option.');
  return z.enum([first, ...rest]).meta({ widgetOptions: { labels: Object.fromEntries(pairs) } });
}

/** `[value, label]` for each option, in order, from any of select's three forms. */
function optionPairs(options: SelectOptions): [string, string][] {
  return Array.isArray(options)
    ? (options as readonly (string | { value: string; label: string })[]).map((option) =>
        typeof option === 'string' ? [option, option] : [option.value, option.label],
      )
    : Object.entries(options as Record<string, string>);
}

/** The names in any of select's three forms, so a site's data is typed by them. */
type NamesOf<Options> = Options extends readonly (infer Name extends string)[]
  ? Name
  : Options extends readonly { value: infer Name extends string }[]
    ? Name
    : Extract<keyof Options, string>;

/**
 * A Lucide icon, chosen from the names offered, as lucide.dev/icons lists
 * them (`'calendar-days'`). The editor shows a searchable list with each
 * icon beside its name, and the file stores the name, for the site to draw.
 * The manifest takes the offered icons' drawings from the site's own
 * `lucide` (install it), and only those, so the studio never carries all
 * of Lucide.
 *
 * Raw equivalent: `z.enum(['leaf', 'layers']).meta({ widget: 'icon' })`, with
 * `widgetOptions: { labels: { leaf: 'Growth', layers: 'Layers' } }` when
 * they're given labels.
 *
 * @param names Lucide names (`['leaf', 'layers']`), `{ name: label }`, or `[{ value, label }]`.
 */
export function icon<const Options extends SelectOptions>(names: Options) {
  const pairs = optionPairs(names);
  const [first, ...rest] = pairs.map(([value]) => value as NamesOf<Options>);
  if (first === undefined) throw new Error('fields.icon() needs at least one icon name.');
  // Without labels, each icon is listed by its own name.
  const labelled = pairs.some(([value, label]) => label !== value);
  return z
    .enum([first, ...rest])
    .meta(
      labelled
        ? { widget: 'icon', widgetOptions: { labels: Object.fromEntries(pairs) } }
        : { widget: 'icon' },
    );
}

/**
 * Short rich text in frontmatter, stored as a Markdown string.
 *
 * Raw equivalent: `z.string().meta({ widget: 'markdown', widgetOptions: { inline: true } })`.
 *
 * @param options.inline One line: no paragraphs or lists. A list of these is edited as one
 *   text, a row per line, with Enter for the next.
 * @param options.links Links to another collection's entries, written the way the site's own
 *   code reads them. Editors type @ to find an entry and see its name; the file holds `saveAs`:
 *
 *   ```ts
 *   fields.markdown({
 *     inline: true,
 *     links: [{ collection: 'affiliates', saveAs: '[[affiliate:{id}|{text}]]' }],
 *   })
 *   ```
 *
 *   `{text}` is for other words than the entry's own, and goes with what's before it when
 *   there are none. `label` names the link in the studio, and `text` is the entry's field
 *   with the words it shows, where that isn't its title. The site renders the links.
 */
export function markdown(options: { inline?: boolean; links?: InlineLink[] } = {}) {
  return z.string().meta(withOptions('markdown', { inline: options.inline, links: options.links }));
}

/**
 * A non-image file (a PDF, say), stored as a relative path.
 *
 * Raw equivalent: `z.string().meta({ widget: 'file', widgetOptions: { accept: 'application/pdf' } })`.
 */
export function file(options: { accept?: string | string[] } = {}) {
  return z.string().meta(withOptions('file', { accept: options.accept }));
}

/** A share of the image, 0 to 1 from the top left (spec §6.6.2). */
const fraction = () => z.number().min(0).max(1);

/** A crop: a normalized rectangle that lies inside the image. */
const cropRect = () =>
  z
    .object({
      x: fraction(),
      y: fraction(),
      w: z.number().gt(0).max(1),
      h: z.number().gt(0).max(1),
    })
    .refine((rect) => rect.x + rect.w <= 1 + 1e-9 && rect.y + rect.h <= 1 + 1e-9, {
      message: 'The crop must lie inside the image.',
    });

/**
 * An image with alt text written for this page, an optional focal point and
 * optional crops per aspect ratio (spec §6.6.2). Pass `image` from the
 * schema function, so `src` is Astro's own `image()` and resolves to
 * `ImageMetadata`:
 *
 * ```ts
 * schema: ({ image }) => z.object({ hero: fields.image(image, { ratios: ['wide', 'square'] }) })
 * ```
 *
 * Stored as `{ src, alt, decorative?, focus?: { x, y }, crops?: { [ratio]: { x, y, w, h } } }`,
 * every number 0–1 from the top left. `alt` is required unless the image is
 * decorative, which stores `alt: ""` and `decorative: true`.
 *
 * Raw equivalent:
 * ```ts
 * z.object({
 *   src: image(),
 *   alt: z.string(),
 *   decorative: z.boolean().optional(),
 *   focus: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).meta({ label: 'Focal point' }).optional(),
 *   crops: z.record(z.string(), z.object({
 *     x: z.number().min(0).max(1), y: z.number().min(0).max(1),
 *     w: z.number().gt(0).max(1), h: z.number().gt(0).max(1),
 *   }).refine((r) => r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9, { message: 'The crop must lie inside the image.' })).optional(),
 * }).refine((v) => (v.decorative === true ? v.alt === '' : v.alt.trim() !== ''), {
 *   message: 'Describe this image, or mark it decorative.', path: ['alt'],
 * }).meta({ widget: 'image', widgetOptions: { ratios: ['wide', 'square'] } })
 * ```
 *
 * @param image Astro's `image` helper, from the collection's schema function.
 * @param options.ratios The ratio names (from `images.ratios` in vesper.config.ts)
 *   the editor previews and crops. Defaults to every ratio the site declares.
 */
export function image<Src extends z.ZodType>(
  image: () => Src,
  options?: { ratios?: string[] },
): ReturnType<typeof imageObject<Src>>;
/**
 * The same image, for a Markdoc tag's or MDX component's `schema` hint in
 * vesper.config.ts, where there's no `image` helper. The studio stores a
 * path from the site's root, `/src/assets/barn.jpg`, and `<Img>` resolves
 * it at build (DECISIONS.md, "A tag's image is a path from the site's root").
 *
 * Raw equivalent: as above, with `src: z.string().meta({ vesper: { kind: 'image' } })`
 * and `widgetOptions: { path: 'root' }`.
 */
export function image(options?: { ratios?: string[] }): ReturnType<typeof imageObject<z.ZodString>>;
export function image<Src extends z.ZodType>(
  first?: (() => Src) | { ratios?: string[] },
  second?: { ratios?: string[] },
) {
  if (typeof first === 'function') return imageObject(first(), second ?? {}, false);
  return imageObject(z.string().meta({ vesper: { kind: 'image' } }), first ?? {}, true);
}

function imageObject<Src extends z.ZodType>(
  src: Src,
  options: { ratios?: string[] },
  fromRoot: boolean,
) {
  return z
    .object({
      src,
      alt: z.string(),
      decorative: z.boolean().optional(),
      focus: z.object({ x: fraction(), y: fraction() }).meta({ label: 'Focal point' }).optional(),
      crops: z.record(z.string(), cropRect()).optional(),
    })
    .refine((value) => (value.decorative === true ? value.alt === '' : value.alt.trim() !== ''), {
      message: 'Describe this image, or mark it decorative.',
      path: ['alt'],
    })
    .meta(
      withOptions('image', {
        ratios: options.ratios ? [...options.ratios] : undefined,
        path: fromRoot ? 'root' : undefined,
      }),
    );
}

/**
 * An entry of another collection, by its ID, for a Markdoc tag's or MDX
 * component's `schema` hint in vesper.config.ts, which can't import
 * `astro:content`. The studio offers the collection's entries; the
 * component reads the one chosen with `getEntry(collection, id)`. In
 * content.config.ts, use Astro's own `reference()`, which Astro checks.
 *
 * Raw equivalent: `z.string().meta({ vesper: { kind: 'reference', collection } })`.
 */
export function reference(collection: string) {
  return z.string().meta({ vesper: { kind: 'reference', collection } });
}

/**
 * One of the site's forms (src/forms.config.ts), by its name: a page section
 * that shows a form, or an MDX component's prop. The editor chooses from the
 * forms' titles, and the page draws the one chosen with
 * `<Form name={section.form} />`. In a Markdoc body, use `form()` from
 * `vespercms/markdoc`.
 *
 * Raw equivalent: `z.string().meta({ widget: 'form' })`.
 */
export function form() {
  return z.string().meta({ widget: 'form' });
}

/**
 * Files someone sends with a form (`src/forms.config.ts` only, not content):
 * safe kinds, each checked by what it holds, kept privately in Vesper's cloud.
 * Required unless `.optional()`.
 *
 * Raw equivalent: `z.array(z.string()).min(1).meta({ widget: 'upload', widgetOptions: { kinds: ['images', 'pdf'], files: 1, megabytes: 10 } })`.
 *
 * @param options.kinds `images`, `pdf`, `office` and `text`. Pictures and PDFs by default.
 * @param options.files The most files, up to 10. One by default.
 * @param options.megabytes The largest file, up to 25. 10 by default.
 */
export function upload(options: Partial<UploadLimits> = {}) {
  return z
    .array(z.string())
    .min(1)
    .meta(
      withOptions('upload', {
        kinds: options.kinds,
        files: options.files,
        megabytes: options.megabytes,
      }),
    );
}

/**
 * Keeps the entry's page out of the site's own search (spec §6.19). The page
 * stays on the site; the studio shows a "Hide from site search" switch in
 * Details. The site's layout can read the same value for
 * `<meta name="robots">` if it wants search engines to skip the page too.
 *
 * Raw equivalent: `z.boolean().default(false).meta({ label: 'Hide from site search', description: 'The page stays on the site. It just won’t show up in the site’s own search.', placement: 'details', search: 'hide' })`.
 */
export function hideFromSearch() {
  return z.boolean().default(false).meta({
    label: 'Hide from site search',
    description: 'The page stays on the site. It just won’t show up in the site’s own search.',
    placement: 'details',
    search: 'hide',
  });
}

/** The words and picture search engines and shared links show, without the picture. */
const seoText = () => ({
  title: z.string().optional().meta({
    label: 'Search title',
    description:
      'Shown in search results and shared links. Without one, the page’s own title is used.',
  }),
  description: z.string().optional().meta({
    label: 'Search description',
    widget: 'textarea',
    description:
      'One or two sentences saying what the page is for. Without one, its summary is used, if it has one.',
  }),
});

const seoNoindex = () =>
  z.boolean().default(false).meta({
    label: 'Hide from search engines',
    description:
      'Asks Google and others to leave this page out, and leaves it out of the site’s own search. Anyone with its address can still open it.',
  });

/**
 * What search engines and shared links say about a page: a search title, a
 * description, a share image and "Hide from search engines". Everything is
 * optional, and the page's own title, summary and picture stand in. The
 * studio puts it on an SEO tab of its own with a preview of the result, and
 * `<Seo>` from `vespercms/components` writes it into the page's `<head>`.
 *
 * Pass `image` from the schema function to offer the share image:
 *
 * ```ts
 * schema: ({ image }) => z.object({ title: z.string(), seo: fields.seo(image) })
 * ```
 *
 * Raw equivalent: a `z.object({ title, description, image, noindex })` with
 * `.meta({ label: 'Search and sharing', widget: 'seo', placement: 'seo' }).prefault({})`.
 *
 * @param image Astro's `image` helper. Leave it out for no share image.
 * @param options.description The field whose words stand in for an empty
 *   description, for the preview. Without it: `summary`, `description` or `excerpt`.
 */
export function seo<Src extends z.ZodType>(
  image: () => Src,
  options?: { description?: string },
): ReturnType<typeof seoWithImage<Src>>;
export function seo(options?: { description?: string }): ReturnType<typeof seoWithoutImage>;
export function seo<Src extends z.ZodType>(
  first?: (() => Src) | { description?: string },
  second?: { description?: string },
) {
  return typeof first === 'function'
    ? seoWithImage(first, second ?? {})
    : seoWithoutImage(first ?? {});
}

const seoMeta = (options: { description?: string }) => ({
  ...withOptions('seo', { description: options.description }),
  label: 'Search and sharing',
  placement: 'seo',
});

function seoWithImage<Src extends z.ZodType>(src: () => Src, options: { description?: string }) {
  return z
    .object({
      ...seoText(),
      image: image(src, { ratios: ['og'] })
        .optional()
        .meta({
          label: 'Share image',
          description:
            'Shown when someone shares a link to this page. Without one, the page’s own picture is used, if it has one.',
        }),
      noindex: seoNoindex(),
    })
    .meta(seoMeta(options))
    .prefault({});
}

function seoWithoutImage(options: { description?: string }) {
  return z
    .object({ ...seoText(), noindex: seoNoindex() })
    .meta(seoMeta(options))
    .prefault({});
}

/** `{ widget }`, plus `widgetOptions` only when an option was given, matching the documented raw Zod. */
function withOptions(widget: string, options: Record<string, unknown>): Record<string, unknown> {
  const defined = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined),
  );
  return Object.keys(defined).length > 0 ? { widget, widgetOptions: defined } : { widget };
}

export const fields = {
  color,
  geo,
  slug,
  url,
  email,
  datetime,
  time,
  select,
  icon,
  markdown,
  file,
  image,
  reference,
  form,
  hideFromSearch,
  seo,
};
