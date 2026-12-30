/*
 * `@vespercms/core/seo`: how a page is named in search results and shared
 * links. `<Seo>` writes a page's tags with it and the studio's SEO tab
 * previews them, so the preview says what the page will.
 */

/** The site's part in every page's title, from vesper.config.ts's `seo`. */
export type SeoSettings = {
  /** Added after each page's title: "Hours | Washington County Public Library". */
  siteName?: string;
  /** Between the two. `" | "` when absent. */
  separator?: string;
};

export const DEFAULT_SEPARATOR = ' | ';

/** Roughly what fits in a search result before it's cut. Engines publish no limit, so nothing enforces these. */
export const SEARCH_TITLE_LENGTH = 60;
export const SEARCH_DESCRIPTION_LENGTH = 155;

/** What people put between a page's title and the site's name. */
const JOIN_AFTER = /^\s*[,|·•:–—-]/;
const JOIN_BEFORE = /[|·•:–—-]\s*$/;

/** Whether a title is the site's name, or has it at one end: "City Library: home", "Hours - City Library". */
function namesSite(title: string, site: string): boolean {
  const [own, name] = [title.toLowerCase(), site.toLowerCase()];
  if (own === name) return true;
  // Only beside a join: "Install Vesper" is a title of its own on a site called Vesper.
  return (
    (own.startsWith(name) && JOIN_AFTER.test(own.slice(name.length))) ||
    (own.endsWith(name) && JOIN_BEFORE.test(own.slice(0, -name.length)))
  );
}

/**
 * A page's `<title>`: its own title, then the site's name. A title that
 * already has the site's name at one end (the home page's, or one brought
 * over from another CMS) stands alone rather than saying it twice.
 */
export function pageTitle(title: string | undefined, settings: SeoSettings = {}): string {
  const own = title?.trim() ?? '';
  const site = settings.siteName?.trim() ?? '';
  if (!own) return site;
  if (!site || namesSite(own, site)) return own;
  return `${own}${settings.separator ?? DEFAULT_SEPARATOR}${site}`;
}

/** The first of these with something in it, as text on one line: an entry's search words, then the page's own. */
export function firstText(...candidates: unknown[]): string | undefined {
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const text = candidate.replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return undefined;
}

/** Text cut at a word to about `max` characters, with "…", as a search result cuts it. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—|-]+$/, '')}…`;
}
