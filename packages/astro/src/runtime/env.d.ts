// Types for the runtime files: Astro's virtual modules, and the integration's own.
/// <reference types="astro/client" />

declare module 'virtual:vesper/page' {
  export const siteName: string;
  /** The studio's URL, with Astro's base: `/admin/` or `/sub/admin/`. */
  export const adminUrl: string;
  /** The hosted studio's origin, in the cloud's copy of a site; null in local mode. */
  export const studioOrigin: string | null;
  /** The preview's script (runtime/preview-overlay), as the dev server serves it. */
  export const overlayUrl: string;
}
