import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MiddlewareHandler } from 'astro';
import { marking, preview, type PreviewStore } from './preview-marks.ts';

/*
 * The preview's store where pages are drawn away from the dev server, as
 * Cloudflare's adapter does in workerd: the middleware opens it itself.
 */

vi.mock('astro:middleware', () => ({ defineMiddleware: (handler: unknown) => handler }));
vi.mock('virtual:vesper/page', () => ({ overlayUrl: '/overlay.js', studioOrigin: null }));

/** Draws a page, and says which store its entries would be marked in. */
async function draw(headers: Record<string, string>) {
  vi.resetModules();
  const { onRequest } = (await import('./page-entries.ts')) as { onRequest: MiddlewareHandler };
  let store: PreviewStore | null = null;
  const response = await onRequest(
    { request: new Request('http://localhost/', { headers }) } as never,
    () => {
      store = marking();
      return Promise.resolve(
        new Response('<html><body><h1>Hi</h1></body></html>', {
          headers: { 'content-type': 'text/html' },
        }),
      );
    },
  );
  return { store, html: await (response as Response).text() };
}

const frame = { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'same-origin' };

describe('a page drawn in a runtime of its own', () => {
  beforeEach(() => {
    preview.opened = false;
    preview.active = false;
  });

  it('is marked in the studio’s frame, and entries are ready for it', async () => {
    const { store, html } = await draw(frame);
    expect(store).not.toBeNull();
    expect(preview.active).toBe(true);
    expect(html).toContain('vesper-preview-fields');
  });

  it('isn’t marked on a plain visit, or in another site’s frame', async () => {
    for (const headers of [{}, { ...frame, 'sec-fetch-site': 'cross-site' }]) {
      const { store, html } = await draw(headers);
      expect(store).toBeNull();
      expect(html).not.toContain('vesper-preview-fields');
    }
  });

  it('leaves it to the dev server where that opens the store', async () => {
    preview.opened = true;
    const { store } = await draw(frame);
    expect(store).toBeNull();
    expect(preview.active).toBe(false);
  });
});
