// Types for the components: Astro's virtual modules, and the integration's own.
/// <reference types="astro/client" />

declare module 'virtual:vesper/images' {
  /** The site's aspect ratios: `images.ratios` from vesper.config.ts, then the built-in `og`. */
  export const ratios: Record<string, number>;
  /** Whether the site has Astro's `security.csp`, which refuses inline styles. */
  export const csp: boolean;
}

declare module 'virtual:vesper/seo' {
  /** `seo` from vesper.config.ts: the site's name, and what goes before it in a title. */
  export const seo: import('@vespercms/core/seo').SeoSettings;
}

declare module 'virtual:vesper/search' {
  /** What <Search> needs from the integration's `search` options. */
  export const search: {
    /** Pagefind's bundle: `<base>_vesper/search/`. */
    bundle: string;
    /** The /search page's URL. */
    page: string;
    /** The site's home page. */
    home: string;
    siteName: string;
    /** `opensearch.xml`'s URL, or null without Astro's `site`. */
    openSearch: string | null;
    /** The site's host, for DuckDuckGo's `sites=`, or null without `site`. */
    host: string | null;
    sitemap: string | null;
    noJsLink: string | null;
    noJsFallback: 'duckduckgo' | null;
    strings: Record<string, Record<string, string>>;
    sort: Record<string, { key: string; label: string; kind: 'date' | 'number' | 'string' }[]>;
  };
}

declare module 'virtual:vesper/forms' {
  /** What <Form> needs: the site's forms from the manifest, and where they post. */
  export const forms: {
    /** `<api>/forms/<project>` at build, the dev server's in `astro dev`, or null without a cloud project. */
    endpoint: string | null;
    /** The manifest's hash, posted so the cloud can tell its copy is older. */
    manifest: string;
    definitions: Record<string, import('@vespercms/core').FormManifest>;
  };
}

// Plain tsc (this package's typecheck) doesn't read .astro files; Astro's own
// tooling types them properly in a site.
declare module '*.astro' {
  const Component: (props: Record<string, unknown>) => unknown;
  export default Component;
}
