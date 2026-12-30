import { describe, expect, it } from 'vitest';
import { A11Y_RULE_IDS, entryUrlKey } from '@vespercms/core';
import { checkConfig, defineConfig } from './index.ts';

describe('defineConfig', () => {
  it('returns the config unchanged (it exists for types)', () => {
    const config = { collections: { blog: { label: 'Blog' } } };
    expect(defineConfig(config)).toBe(config);
  });

  it('types a url function’s entry, so the README’s example passes a strict typecheck', () => {
    const config = defineConfig({
      collections: { people: { url: (entry) => `/people/${entry.id}` } },
    });
    const url = config.collections?.people?.url;
    expect(entryUrlKey(url, { id: 'ada', collection: 'people', data: {} })).toBe('/people/ada');
  });

  it('lets a url function give an entry no page', () => {
    const config = defineConfig({
      collections: {
        events: {
          url: (entry) => {
            const data = entry.data as { noPage?: boolean };
            return data.noPage ? undefined : `/events/${entry.id}`;
          },
        },
      },
    });
    const url = config.collections?.events?.url;
    expect(
      entryUrlKey(url, { id: 'gates', collection: 'events', data: { noPage: true } }),
    ).toBeNull();
    expect(entryUrlKey(url, { id: 'fair', collection: 'events', data: {} })).toBe('/events/fair');
  });
});

describe('checkConfig', () => {
  it('accepts a valid config without problems', () => {
    expect(
      checkConfig({
        collections: {
          pages: { url: '/:path', tree: true },
          events: { schedule: { unpublish: false } },
        },
        widgets: { hours: { component: () => Promise.resolve({}) } },
      }),
    ).toEqual([]);
  });

  it('warns about unknown keys instead of failing', () => {
    expect(checkConfig({ colections: {}, collections: { blog: { lable: 'x' } } })).toEqual([
      { level: 'warning', message: 'Unknown setting "colections" in vesper.config.ts is ignored.' },
      { level: 'warning', message: 'Unknown setting "collections.blog.lable" is ignored.' },
    ]);
  });

  it('reports wrong types in plain language', () => {
    expect(
      checkConfig({ collections: { blog: { url: 5 } }, widgets: { x: {} } }).map((p) => p.level),
    ).toEqual(['error', 'error']);
    expect(checkConfig(null)[0]?.message).toContain('defineConfig');
  });
});

describe('rebuildEvery', () => {
  it('takes whole minutes, at least 5, and explains anything else', () => {
    expect(checkConfig({ rebuildEvery: 60 })).toEqual([]);
    for (const value of [2, 7.5, '60'])
      expect(checkConfig({ rebuildEvery: value })).toEqual([
        {
          level: 'error',
          message: `rebuildEvery is how often the scheduled rebuild runs, in whole minutes, at least 5 (GitHub Actions' shortest schedule), not ${JSON.stringify(value)}.`,
        },
      ]);
  });
});

describe('timeZone', () => {
  it('accepts IANA names and explains anything else', () => {
    expect(checkConfig({ timeZone: 'America/New_York' })).toEqual([]);
    expect(checkConfig({ timeZone: 'Eastern' })).toEqual([
      {
        level: 'error',
        message:
          'timeZone must be an IANA time zone name such as "America/New_York", not "Eastern".',
      },
    ]);
  });
});

describe('markdoc and mdx', () => {
  it('accepts tag hints and declared components', () => {
    const props = { safeParse: () => ({ success: true }) };
    expect(
      checkConfig({
        markdoc: {
          tags: {
            callout: {
              label: 'Callout',
              summary: 'type',
              attributes: { type: { labels: { tip: 'Tip' }, widget: 'radio' } },
            },
          },
        },
        mdx: { components: { Callout: { label: 'Callout', children: true, props } } },
      }),
    ).toEqual([]);
  });

  it('checks which setting a block previews', () => {
    expect(
      checkConfig({
        markdoc: { tags: { picture: { preview: 'image' }, video: { preview: false } } },
        mdx: { components: { Card: { preview: 'cover' } } },
      }),
    ).toEqual([]);
    expect(
      checkConfig({
        markdoc: { tags: { picture: { preview: true } } },
        mdx: { components: { Card: { preview: '' } } },
      }).map((problem) => problem.message),
    ).toEqual([
      'markdoc.tags.picture.preview must be the name of a setting that holds a picture, or false to show none.',
      'mdx.components.Card.preview must be the name of a setting that holds a picture, or false to show none.',
    ]);
  });

  it('checks where a tag goes in the Insert menu', () => {
    expect(
      checkConfig({
        markdoc: {
          tags: {
            columns: { group: 'Text and layout' },
            column: { inside: 'columns' },
            tab: { inside: ['tabs'], group: '' },
            loop: { inside: 'loop' },
            part: { inside: 3 },
          },
        },
      }),
    ).toEqual([
      {
        level: 'error',
        message: 'markdoc.tags.tab.group must be a heading, such as "Pictures and video".',
      },
      {
        level: 'warning',
        message:
          'markdoc.tags.tab.inside names "tabs", which vesper.config.ts doesn\'t list beside it. If that\'s a typo, the Insert menu never offers it.',
      },
      {
        level: 'warning',
        message: 'markdoc.tags.loop.inside names itself, so the Insert menu would never offer it.',
      },
      {
        level: 'error',
        message: 'markdoc.tags.part.inside must name what it goes in, such as "columns".',
      },
    ]);
  });

  it('explains what is wrong with them', () => {
    expect(
      checkConfig({
        markdoc: { tags: { callout: { lable: 'x', attributes: { type: 'tip' } } } },
        mdx: { components: { Callout: { props: {}, children: 'yes' } } },
      }),
    ).toEqual([
      { level: 'warning', message: 'Unknown setting "markdoc.tags.callout.lable" is ignored.' },
      { level: 'error', message: 'markdoc.tags.callout.attributes.type must be an object.' },
      {
        level: 'error',
        message:
          'mdx.components.Callout.props must be a Zod schema, such as z.object({ … }) from astro/zod.',
      },
      { level: 'error', message: 'mdx.components.Callout.children must be true or false.' },
    ]);
  });
});

describe('URLs, trees and redirects', () => {
  it('takes a group for a collection, and refuses an empty one', () => {
    expect(checkConfig({ collections: { venues: { group: 'Event lists' } } })).toEqual([]);
    expect(checkConfig({ collections: { venues: { group: '' } } })).toEqual([
      {
        level: 'error',
        message: 'collections.venues.group must be a heading, such as "Event lists".',
      },
    ]);
  });

  it('accepts maxDepth and native redirect hosts', () => {
    expect(
      checkConfig({
        collections: { pages: { url: '/:path', tree: true, maxDepth: 4 } },
        redirects: { native: ['apache', 'netlify'] },
      }),
    ).toEqual([]);
  });

  it('explains a bad maxDepth or an unknown host', () => {
    expect(
      checkConfig({
        collections: { pages: { tree: true, maxDepth: 0 } },
        redirects: { native: ['iis'], nativ: true },
      }),
    ).toEqual([
      {
        level: 'error',
        message: 'collections.pages.maxDepth must be a whole number of levels, 1 or more.',
      },
      { level: 'warning', message: 'Unknown setting "redirects.nativ" is ignored.' },
      {
        level: 'error',
        message:
          'redirects.native: "iis" isn\'t a host Vesper writes rules for. Use netlify, cloudflare, vercel, apache, nginx.',
      },
    ]);
  });
});

describe('collection icons', () => {
  it('accepts a Lucide icon name', () => {
    expect(checkConfig({ collections: { events: { icon: 'calendar-days' } } })).toEqual([]);
  });

  it('explains a name that isn’t written as Lucide lists them', () => {
    const problem = (name: string) => ({
      level: 'error',
      message: `collections.${name}.icon must be a Lucide icon name as lucide.dev/icons lists it, such as "newspaper" or "calendar-days".`,
    });
    expect(
      checkConfig({
        collections: {
          blog: { icon: 'CalendarDays' },
          docs: { icon: 'book open' },
          faq: { icon: 3 },
        },
      }),
    ).toEqual([problem('blog'), problem('docs'), problem('faq')]);
  });
});

describe('images', () => {
  it('accepts ratios and an upload limit', () => {
    expect(
      checkConfig({ images: { ratios: { wide: 16 / 9, square: 1, og: 2 }, maxUploadEdge: 2400 } }),
    ).toEqual([]);
  });

  it('explains bad names, ratios and limits', () => {
    expect(
      checkConfig({
        images: { ratios: { '16x9': 16 / 9, flat: 0, tall: '9/16' }, maxUploadEdge: 1.5, max: 1 },
      }),
    ).toEqual([
      { level: 'warning', message: 'Unknown setting "images.max" is ignored.' },
      {
        level: 'error',
        message:
          'images.ratios: "16x9" can\'t be a ratio\'s name. Use a word, such as wide or square.',
      },
      {
        level: 'error',
        message: 'images.ratios.flat must be a number above zero, width / height, such as 16 / 9.',
      },
      {
        level: 'error',
        message: 'images.ratios.tall must be a number above zero, width / height, such as 16 / 9.',
      },
      {
        level: 'error',
        message: 'images.maxUploadEdge must be a whole number of pixels, such as 3000.',
      },
    ]);
    expect(checkConfig({ images: { ratios: [1] } })).toEqual([
      {
        level: 'error',
        message: 'images.ratios must be an object of names and ratios, such as { wide: 16 / 9 }.',
      },
    ]);
  });
});

describe('listSort', () => {
  it('accepts a field and a direction, and explains a wrong shape', () => {
    expect(
      checkConfig({
        collections: { events: { listSort: { field: 'startsAt', direction: 'ascending' } } },
      }),
    ).toEqual([]);
    expect(
      checkConfig({ collections: { events: { listSort: 'startsAt' } } }).map((p) => p.message),
    ).toEqual([
      'collections.events.listSort must name a field and, if you like, a direction: { field: "startsAt", direction: "ascending" }.',
    ]);
  });
});

describe('accessibility', () => {
  it('accepts the publish gate, backgrounds and a heading start', () => {
    expect(
      checkConfig({
        a11y: {
          blockPublishOn: ['missing-alt', 'alt-file-name'],
          backgrounds: { Page: '#ffffff', Footer: '#1d2433' },
        },
        collections: { docs: { headingStart: 1 } },
      }),
    ).toEqual([]);
  });

  it('explains what it can’t use', () => {
    expect(
      checkConfig({
        a11y: { blockPublishOn: ['missing-alts'], backgrounds: { Page: 'white' }, strict: true },
        collections: { docs: { headingStart: 0 } },
      }),
    ).toEqual([
      {
        level: 'error',
        message:
          "collections.docs.headingStart must be a heading level from 1 to 6: usually 2, when the page's title is its h1.",
      },
      { level: 'warning', message: 'Unknown setting "a11y.strict" is ignored.' },
      {
        level: 'warning',
        message: `a11y.blockPublishOn: "missing-alts" isn't a rule, so it blocks nothing. The rules are ${A11Y_RULE_IDS.join(', ')}.`,
      },
      {
        level: 'error',
        message: 'a11y.backgrounds.Page must be a hex colour such as \'#ffffff\', not "white".',
      },
    ]);
    expect(checkConfig({ a11y: { blockPublishOn: 'missing-alt' } })).toEqual([
      {
        level: 'error',
        message: "a11y.blockPublishOn must be a list of rule names, such as ['missing-alt'].",
      },
    ]);
  });

  it('points a leftover roles key to the dashboard, where grants are set', () => {
    expect(checkConfig({ roles: { admissions: {} } })).toEqual([
      {
        level: 'warning',
        message:
          '"roles" in vesper.config.ts is ignored. Site admins give each person a role and what they can edit in the dashboard.',
      },
    ]);
  });
});
