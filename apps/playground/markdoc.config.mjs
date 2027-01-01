import { component, defineMarkdocConfig } from '@astrojs/markdoc/config';
import { form, links } from 'vespercms/markdoc';

// The studio reads this file to build each tag's editing interface, the same
// way it reads content.config.ts (spec §6.5.1). Nothing Vesper-specific goes
// here; UI hints live in vesper.config.ts.
export default defineMarkdocConfig({
  // Links to other sites open in a new tab, and say so to screen readers.
  nodes: { link: links() },
  variables: {
    product: { name: 'Vesper', beta: true, tier: 'free' },
  },
  tags: {
    callout: {
      render: component('./src/components/Callout.astro'),
      children: ['paragraph', 'list'],
      attributes: {
        type: { type: String, default: 'note', matches: ['note', 'warning', 'tip'] },
        title: { type: String },
      },
    },
    youtube: {
      render: component('./src/components/YouTube.astro'),
      selfClosing: true,
      attributes: {
        id: { type: String, required: true },
        title: { type: String, required: true },
        // Declared so the studio can ask "Confirm this video has captions" (spec §6.18).
        captions: { type: Boolean },
      },
    },
    pictures: {
      render: component('./src/components/Pictures.astro'),
      selfClosing: true,
      attributes: {
        items: { type: Array, required: true },
      },
    },
    // One of src/forms.config.ts's forms, from the Insert menu.
    form: form(),
    abbr: {
      render: component('./src/components/Abbr.astro'),
      inline: true,
      attributes: {
        title: { type: String, required: true },
      },
    },
    // An author's ID, chosen from the authors in the studio (vesper.config.ts).
    person: {
      render: component('./src/components/Person.astro'),
      selfClosing: true,
      inline: true,
      attributes: {
        id: { type: String, required: true },
      },
    },
  },
});
