import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { fields } from 'vespercms/fields';

const pages = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/pages' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string().optional().meta({ widget: 'textarea', label: 'Introduction' }),
      picture: fields.image(image, { ratios: ['wide', 'square'] }).optional(),
      sections: z
        .array(
          z.discriminatedUnion('type', [
            z
              .object({
                type: z.literal('text'),
                heading: z.string().optional(),
                body: fields.markdown(),
              })
              .meta({ label: 'Text', description: 'A heading and a few paragraphs.' }),
            z
              .object({
                type: z.literal('picture'),
                image: fields.image(image),
                caption: z.string().optional(),
              })
              .meta({ label: 'Picture', description: 'One picture, with a caption.' }),
            z
              .object({ type: z.literal('events'), heading: z.string() })
              .meta({ label: 'Coming up', description: 'The next events, kept up to date.' }),
            z
              .object({
                type: z.literal('questions'),
                heading: z.string(),
                items: z.array(
                  z.object({
                    question: z.string(),
                    answer: z.string().meta({ widget: 'textarea' }),
                  }),
                ),
              })
              .meta({ label: 'Questions', description: 'Questions and their answers.' }),
            z
              .object({
                type: z.literal('form'),
                heading: z.string().optional(),
                form: fields.form(),
              })
              .meta({ label: 'Form', description: 'One of the site’s forms.' }),
          ]),
        )
        .optional(),
    }),
});
const events = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/events' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string().meta({ widget: 'textarea' }),
      startsAt: fields.datetime(),
      endsAt: fields.datetime().optional(),
      picture: fields.image(image, { ratios: ['wide', 'square'] }).optional(),
      host: reference('people').optional(),
      price: fields.select({ free: 'Free', members: 'Free for members', paid: 'Ticketed' }),
      publishAt: fields.datetime().optional(),
      unpublishAt: fields.datetime().optional(),
    }),
});
const news = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/news' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string().meta({ widget: 'textarea' }),
      publishedAt: z.coerce.date(),
      author: reference('people').optional(),
      picture: fields.image(image, { ratios: ['wide', 'square'] }).optional(),
      draft: z.boolean().default(false),
    }),
});
const people = defineCollection({
  loader: file('src/data/people.yaml'),
  schema: z.object({ name: z.string(), role: z.string(), email: fields.email().optional() }),
});
const settings = defineCollection({
  loader: glob({ pattern: 'site.yaml', base: './src/content/settings' }),
  schema: z.object({
    siteName: z.string(),
    notice: z
      .string()
      .optional()
      .meta({ description: 'A line across the top of every page. Leave it empty for none.' }),
    address: z.string(),
    hours: z.string(),
  }),
});
export const collections = { pages, events, news, people, settings };
