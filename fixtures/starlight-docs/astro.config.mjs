import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import vesper from 'vespercms';

export default defineConfig({
  devToolbar: { enabled: false },
  integrations: [
    starlight({
      title: 'Lantern Docs',
      sidebar: [
        { label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
        { label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] },
      ],
    }),
    vesper(),
  ],
});
