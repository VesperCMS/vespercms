import { defineConfig } from 'vespercms/config';
export default defineConfig({
  timeZone: 'America/New_York',
  images: { ratios: { wide: 16 / 9, square: 1 } },
  seo: { siteName: 'Larkspur Arts Center', separator: ' · ' },
  collections: {
    pages: { label: 'Pages', url: '/:path', tree: true, icon: 'file-text' },
    events: {
      label: 'Classes and events',
      icon: 'calendar-days',
      url: '/events/:id',
      schedule: true,
      listFields: ['title', 'startsAt'],
      placement: { startsAt: 'main', endsAt: 'main' },
    },
    news: {
      label: 'News',
      icon: 'newspaper',
      url: '/news/:id',
      listFields: ['title', 'publishedAt'],
    },
    people: { label: 'People', icon: 'users', group: 'Lists' },
    settings: { label: 'Site settings', singleton: true, icon: 'settings' },
  },
});
