// Typed here, because the adapter is a site's own choice and isn't installed in this workspace.
declare module '@astrojs/cloudflare/image-service-binding' {
  const service: import('astro').LocalImageService;
  export default service;
}
