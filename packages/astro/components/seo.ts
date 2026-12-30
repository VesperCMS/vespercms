import type { ImageFieldValue } from 'vespercms/images';

/** `fields.seo()`'s value, as Astro parses it: `entry.data.seo`. */
export type SeoFieldValue = {
  title?: string;
  description?: string;
  image?: ImageFieldValue;
  noindex?: boolean;
};

/** What `<Seo>` takes: the page's own words and picture, and the entry's over them. */
export type SeoProps = {
  /** The page's own title, without the site's name. */
  title?: string;
  /** The page's own summary. */
  description?: string;
  /** The page's own picture: an image field's value, or an image's address. */
  image?: ImageFieldValue | string;
  /** The entry's `fields.seo()` value. */
  seo?: SeoFieldValue;
  /** Keep the page out of search engines, whatever the entry says: a 404, a thank-you page. */
  noindex?: boolean;
  /** The site's name, where it isn't `seo.siteName` in vesper.config.ts. */
  siteName?: string;
  /** Open Graph's type: `article` for a post. */
  type?: string;
};
