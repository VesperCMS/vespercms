import { defineConfig } from 'vespercms/config';
import { fields } from 'vespercms/fields';

// Presentation and URLs; the fields live in src/content.config.ts (spec D2).
export default defineConfig({
  markdoc: {
    tags: {
      callout: {
        label: 'Callout',
        summary: 'type',
        attributes: {
          type: { labels: { note: 'Note', tip: 'Tip', warning: 'Warning' } },
          title: { description: 'Shown above the callout. Leave it empty to use the type.' },
        },
      },
      screenshot: {
        label: 'Screenshot',
        description: 'A picture of the studio, in the light and the dark theme.',
        attributes: {
          image: {
            schema: fields.image(),
            description: 'A screenshot or picture, shown in the light theme.',
          },
          dark: {
            label: 'Image, dark theme',
            description:
              'The same picture in the dark theme, as a path from the site’s root. It shares the alt text above.',
          },
        },
      },
    },
  },
  // Every page's title ends with it, and the SEO tab's preview says so.
  seo: { siteName: 'Vesper', separator: ' · ' },
  collections: {
    pages: { label: 'Pages', url: '/:path', tree: true, icon: 'panels-top-left' },
    // Two levels, sections and their pages, so the docs menu never nests deeper.
    docs: { label: 'Docs', url: '/docs/:path', tree: true, maxDepth: 2, icon: 'book-open' },
    settings: { label: 'Site settings', singleton: true, icon: 'settings' },
  },
});
