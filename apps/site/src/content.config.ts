import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { fields } from 'vespercms/fields';

/*
 * vespercms.com's content, edited in Vesper's own studio. The only union is
 * a page's blocks, told apart by `type`, so every field gets a real control
 * rather than raw YAML.
 */

const link = z.object({
  label: z.string(),
  href: z.string().meta({ description: 'A path on this site, like /docs/, or a full address.' }),
});

// Lucide's names (lucide.dev), chosen from a short list so the page stays one
// family of pictures. Add a name here to offer it in the studio, which shows
// each beside its picture.
const icon = fields.icon({
  accessibility: 'Accessibility',
  blocks: 'Blocks',
  bot: 'Bot',
  'calendar-clock': 'Calendar with a clock',
  'clipboard-list': 'Clipboard',
  'code-xml': 'Code',
  crop: 'Crop',
  database: 'Database',
  'file-check': 'File with a check',
  'file-diff': 'File with changes',
  'file-text': 'Document',
  'folder-lock': 'Locked folder',
  globe: 'Globe',
  hammer: 'Hammer',
  history: 'History',
  images: 'Images',
  keyboard: 'Keyboard',
  laptop: 'Laptop',
  'layout-template': 'Layout',
  'list-tree': 'Outline',
  mail: 'Mail',
  monitor: 'Screen',
  palette: 'Palette',
  puzzle: 'Puzzle piece',
  rocket: 'Rocket',
  search: 'Search',
  server: 'Server',
  'shield-check': 'Shield',
  signpost: 'Signpost',
  'sliders-horizontal': 'Settings',
  smartphone: 'Phone',
  'sun-moon': 'Sun and moon',
  table: 'Table',
  'text-cursor-input': 'Text field',
  users: 'People',
});

// A screenshot pair: the studio looks different in each theme, so the dark
// picture replaces the light one for visitors who use the dark theme.
const pictures = <Src extends z.ZodType>(image: () => Src) => ({
  image: fields
    .image(image)
    .optional()
    .meta({ description: 'A screenshot or picture, shown in the light theme.' }),
  imageDark: image().optional().meta({
    label: 'Image, dark theme',
    description: 'The same picture in the dark theme. It shares the alt text above.',
  }),
});

// A second, smaller picture laid over the corner of the first.
const composite = <Src extends z.ZodType>(image: () => Src) => ({
  ...pictures(image),
  inset: fields
    .image(image)
    .optional()
    .meta({ description: 'A small picture, laid over the corner of the first.' }),
  insetDark: image().optional().meta({
    label: 'Inset, dark theme',
    description: 'The same small picture in the dark theme. It shares its alt text.',
  }),
});

const panel = z.object({
  kind: fields
    .select({ code: 'Code', diff: 'What changed (+ and −)', prompt: 'A message to an AI agent' })
    .default('code'),
  title: z.string().optional().meta({ description: 'Shown above it, such as a file’s name.' }),
  text: z.string().meta({ widget: 'textarea' }),
});

const heading = { heading: z.string(), intro: fields.markdown({ inline: true }).optional() };

/** What a page is built from, each one a block in the studio's Add menu. */
const blocks = <Src extends z.ZodType>(image: () => Src) =>
  z.discriminatedUnion('type', [
    z
      .object({
        type: z.literal('features'),
        ...heading,
        // With a picture or a panel, the section is a row: its words on one side, that
        // on the other. Points with pictures are cards with them on top.
        ...pictures(image),
        panel: panel.optional().meta({ description: 'Code or a message, in place of a picture.' }),
        points: z
          .array(
            z.object({
              title: z.string(),
              body: fields.markdown({ inline: true }),
              icon: icon.optional(),
              ...pictures(image),
            }),
          )
          .default([]),
      })
      .meta({ label: 'Features', description: 'Points with icons, or a row beside a picture.' }),
    z
      .object({
        type: z.literal('answers'),
        ...heading,
        items: z.array(
          z.object({
            problem: z.string().meta({ description: 'As someone would say it.' }),
            answer: fields.markdown({ inline: true }),
            icon: icon.optional(),
          }),
        ),
      })
      .meta({ label: 'Problems and answers', description: 'What’s hard, and what Vesper does.' }),
    z
      .object({
        type: z.literal('cards'),
        ...heading,
        items: z.array(
          z.object({
            title: z.string(),
            body: fields.markdown({ inline: true }),
            link,
            ...composite(image),
          }),
        ),
      })
      .meta({ label: 'Cards with links', description: 'Large pictures that lead to other pages.' }),
    z
      .object({
        type: z.literal('journey'),
        ...heading,
        lanes: z.array(
          z.object({
            title: z.string(),
            summary: z.string().optional(),
            highlight: z.boolean().default(false).meta({ description: 'Drawn in green.' }),
            steps: z.array(z.object({ title: z.string(), detail: z.string(), icon })),
            note: fields.markdown({ inline: true }).optional(),
          }),
        ),
      })
      .meta({ label: 'Journey', description: 'A diagram: steps from left to right, in lanes.' }),
    z
      .object({
        type: z.literal('figures'),
        ...heading,
        items: z.array(
          z.object({
            figure: z.string(),
            label: z.string().meta({ widget: 'textarea' }),
            source: link.meta({ description: 'Where the number comes from.' }),
          }),
        ),
      })
      .meta({ label: 'Figures', description: 'Numbers, each with its source.' }),
    z
      .object({
        type: z.literal('comparison'),
        ...heading,
        them: z.string().meta({ label: 'First column' }),
        us: z.string().meta({ label: 'Second column' }),
        rows: z.array(z.object({ topic: z.string(), them: z.string(), us: z.string() })),
      })
      .meta({ label: 'Comparison', description: 'A table with two columns.' }),
    z
      .object({
        type: z.literal('steps'),
        ...heading,
        steps: z.array(
          z.object({
            title: z.string(),
            body: fields.markdown({ inline: true }),
            panel: panel.optional(),
            ...pictures(image),
          }),
        ),
      })
      .meta({ label: 'Steps', description: 'Numbered steps, each with code or a picture.' }),
    z
      .object({ type: z.literal('form'), ...heading, form: fields.form() })
      .meta({ label: 'Form', description: 'One of the site’s forms, under a heading.' }),
  ]);

const pages = defineCollection({
  // The folder is the hierarchy (spec §6.15): index.md is the home page.
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/pages' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string().meta({
        widget: 'textarea',
        description: 'One or two sentences for search results and link previews.',
      }),
      hero: z
        .object({
          heading: z.string(),
          lead: z.string().meta({ widget: 'textarea' }),
          actions: z
            .array(link)
            .max(2)
            .default([])
            .meta({ description: 'The first is the main button; the second sits beside it.' }),
          // Without a picture, the home page's hero has the drawn mark.
          ...composite(image),
        })
        .meta({
          description:
            'The large statement at the top. Without one, the page starts with its title.',
        })
        .optional(),
      sections: z.array(blocks(image)).default([]),
      closing: z
        .object({
          heading: z.string(),
          lead: fields.markdown({ inline: true }).optional(),
          command: z.string().optional().meta({
            description: 'A shell command shown with a Copy button, like the install command.',
          }),
          actions: z.array(link).max(2).default([]),
        })
        .meta({ description: 'The last word, after the sections.' })
        .optional(),
      seo: fields.seo(image),
      hideFromSearch: fields.hideFromSearch(),
    }),
});

const docs = defineCollection({
  // Markdoc, for callouts (markdoc.config.mjs). Each folder is a section of
  // the docs menu, with its own index page and _order.yaml.
  loader: glob({ pattern: '**/[^_]*.mdoc', base: './src/content/docs' }),
  schema: z.object({
    title: z.string(),
    summary: z.string().meta({
      widget: 'textarea',
      description: 'One sentence. It sits under the title, in search results and in llms.txt.',
    }),
    menuLabel: z
      .string()
      .optional()
      .meta({ description: 'A shorter title for the docs menu.', placement: 'details' }),
    hideFromSearch: fields.hideFromSearch(),
  }),
});

const settings = defineCollection({
  loader: glob({ pattern: 'site.yaml', base: './src/content/settings' }),
  schema: z.object({
    tagline: z.string().meta({ widget: 'textarea', description: 'Shown in the footer.' }),
    nav: z.array(link).default([]).meta({ label: 'Header links' }),
    footer: z
      .array(z.object({ heading: z.string(), links: z.array(link) }))
      .default([])
      .meta({ label: 'Footer links' }),
    repository: fields
      .url()
      .optional()
      .meta({ description: 'The source on GitHub, linked from the footer when set.' }),
  }),
});

export const collections = { pages, docs, settings };
