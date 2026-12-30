/*
 * Where the crop step goes (spec §6.6.5): around Astro's own Sharp service
 * and the one Cloudflare's adapter builds with, and nowhere else. A site that chose another service (a host's, or its own)
 * keeps it, and `<Img>` falls back to Astro's server crop there.
 */

/** The crop step's entrypoint, as Astro's `image.service.entrypoint`. */
export const VESPER_IMAGE_SERVICE = 'vespercms/image-service';

/** Astro's default service. */
export const SHARP_IMAGE_SERVICE = 'astro/assets/services/sharp';

/** What Cloudflare's adapter makes a build's images with. Its runtime half can't cut a rectangle. */
export const CLOUDFLARE_IMAGE_SERVICE = '@astrojs/cloudflare/image-service-binding';
export const VESPER_CLOUDFLARE_SERVICE = 'vespercms/image-service-cloudflare';

/** Each service the crop step goes around, and the entrypoint that does it. */
const WRAPPED: Record<string, string> = {
  [SHARP_IMAGE_SERVICE]: VESPER_IMAGE_SERVICE,
  [CLOUDFLARE_IMAGE_SERVICE]: VESPER_CLOUDFLARE_SERVICE,
};

type ServiceConfig = { entrypoint: string; config?: Record<string, unknown> };
type ImageServices = ServiceConfig | { build: ServiceConfig; runtime: ServiceConfig };

function wrap(service: ServiceConfig): ServiceConfig | null {
  const entrypoint = WRAPPED[service.entrypoint];
  return entrypoint ? { entrypoint, config: service.config ?? {} } : null;
}

/**
 * Astro's `image.service` with the crop step in place of each use of
 * a service it goes around (the one service, or Astro 7.4's `build` and
 * `runtime` targets), keeping its `config`. Null when the site uses no
 * such service, so nothing changes.
 */
export function withCropStep(service: ImageServices): ImageServices | null {
  if ('build' in service) {
    const build = wrap(service.build);
    const runtime = wrap(service.runtime);
    if (!build && !runtime) return null;
    return { build: build ?? service.build, runtime: runtime ?? service.runtime };
  }
  return wrap(service);
}

/** What `<Img>` can rely on, from the entrypoint `astro:assets` reports for this page. */
export type ServiceKind = 'vesper' | 'sharp' | 'other';

export function serviceKind(entrypoint: unknown): ServiceKind {
  return entrypoint === VESPER_IMAGE_SERVICE || entrypoint === VESPER_CLOUDFLARE_SERVICE
    ? 'vesper'
    : entrypoint === SHARP_IMAGE_SERVICE
      ? 'sharp'
      : 'other';
}
