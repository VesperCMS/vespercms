import { defineConfig } from 'vespercms/config';
import { fields } from 'vespercms/fields';
import { z } from 'astro/zod';

// Presentation, URLs, scheduling and custom widgets; field definitions live in
// src/content.config.ts (spec D2).
export default defineConfig({
  // UI hints for the tags in markdoc.config.mjs (spec §6.5.1). The tags
  // themselves, their attributes and their rules stay in that file.
  markdoc: {
    tags: {
      callout: {
        label: 'Callout',
        description: 'A box for a note, a warning or a tip.',
        summary: 'type',
        attributes: {
          type: { labels: { note: 'Note', warning: 'Warning', tip: 'Tip' } },
          title: { description: 'Shown above the callout. Leave it empty to use the type.' },
        },
      },
      youtube: {
        label: 'YouTube video',
        description: 'A video that plays on the page.',
        group: 'Pictures and video',
        summary: 'title',
        attributes: {
          id: { label: 'Video ID', description: 'The part after “v=” in the video’s address.' },
          title: { description: 'Describes the video for screen reader users.' },
          captions: { label: 'The video has captions' },
        },
      },
      // Captioned pictures: the studio adds several at once, and asks for each one's words.
      pictures: {
        label: 'Picture gallery',
        description: 'Several pictures, each with a caption.',
        group: 'Pictures and video',
        attributes: {
          items: {
            label: 'Pictures',
            schema: z.array(z.object({ image: fields.image(), caption: z.string().optional() })),
          },
        },
      },
      abbr: {
        label: 'Abbreviation',
        description: 'Says what the letters stand for.',
        summary: 'title',
        attributes: {
          title: { label: 'Full form', description: 'What the abbreviation stands for.' },
        },
      },
      // A text attribute that holds another entry's ID: the studio searches the authors.
      person: {
        label: 'Person',
        description: 'An author’s name and role, kept up to date.',
        inside: 'callout',
        summary: 'id',
        attributes: {
          id: { label: 'Who', schema: fields.reference('authors') },
        },
      },
    },
  },
  // MDX components the body editor may show as blocks (spec §6.5.2). Gallery,
  // used in campus-life.mdx, is deliberately left out: it stays a source chip.
  mdx: {
    components: {
      Callout: {
        label: 'Callout',
        summary: 'type',
        children: true,
        props: z.object({
          type: fields.select({ note: 'Note', warning: 'Warning', tip: 'Tip' }).default('note'),
          title: z.string().optional(),
        }),
      },
    },
  },
  // A custom widget (spec §6.3.3): it claims any list field called `hours`.
  widgets: {
    'store-hours': {
      component: () => import('./src/cms/StoreHours.tsx'),
      accepts: (field) => field.kind === 'array',
      match: (field) => field.path.at(-1) === 'hours',
    },
  },
  // The fictional college is on the US East Coast; event times are entered in Eastern time.
  timeZone: 'America/New_York',
  // Crops the site renders (spec §6.6.3). The studio previews these, and
  // <Img ratio="…"> uses them; `og` (1.91:1) is built in.
  images: {
    ratios: { wide: 16 / 9, square: 1, portrait: 4 / 5 },
  },
  // Ends every page's title (<Seo>), and the SEO tab's preview says so.
  seo: { siteName: 'Vesper playground', separator: ' · ' },
  // The page backgrounds in src/styles/site.css (light and dark), so the
  // studio can check text colours from fields.color({ contrast: 'text' })
  // against both (spec §6.18). No blockPublishOn: every note only warns.
  a11y: {
    backgrounds: { 'Page, light': '#ffffff', 'Page, dark': '#12151f' },
  },
  // Icons are Lucide's names (lucide.dev/icons), resolved at build; the studio
  // shows each beside its collection's name.
  collections: {
    blog: {
      label: 'Blog posts',
      icon: 'newspaper',
      url: '/blog/:id',
      listFields: ['title', 'publishedAt'],
      newEntryPath: ':slug',
    },
    // What's edited now and then sits under a heading of its own, below the everyday collections.
    authors: { label: 'People', icon: 'users', group: 'Lists' },
    pages: { label: 'Pages', url: '/:path', tree: true },
    // In a set order, by a number field: the list drags to reorder (two share 3, on purpose).
    docs: { label: 'Docs', url: '/docs/:id', icon: 'book-open', orderBy: 'order' },
    settings: { label: 'Site settings', singleton: true, icon: 'settings' },
    locations: { label: 'Locations', icon: 'map-pin', group: 'Lists' },
    events: {
      label: 'Events',
      icon: 'calendar-days',
      url: '/events/:id',
      schedule: true,
      // Dates go to Details by default; an event's own times belong up front.
      placement: { startsAt: 'main', endsAt: 'main' },
    },
    // The URL lets the build's accessibility report trace the page to its entry.
    fixtures: {
      label: 'Accessibility fixtures',
      url: '/fixtures/:id',
      search: false,
      icon: 'flask-conical',
      group: 'Lists',
    },
  },
});
