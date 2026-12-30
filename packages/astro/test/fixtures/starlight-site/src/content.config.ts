import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
// Not installed here: Vesper stands in for this module, so the package is never read.
// @ts-expect-error -- as above
import { docsLoader, i18nLoader } from '@astrojs/starlight/loaders';

const schema = z.object({ title: z.string() });

export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema }),
  renamed: defineCollection({ loader: docsLoader({ generateId: () => 'x' }), schema }),
  i18n: defineCollection({ loader: i18nLoader(), schema: z.object({}) }),
};
