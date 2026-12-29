import { AsyncLocalStorage } from 'node:async_hooks';
import { defineMiddleware } from 'astro:middleware';
import { overlayUrl, studioOrigin } from 'virtual:vesper/page';
import { dropMarks, marksToComments } from './preview-html.ts';
import { preview, type PreviewStore } from './preview-marks.ts';

/*
 * Dev only: which entries does this page read? (spec §6.10.) The
 * `vesper:content` helpers record each entry a page loads into the store
 * this middleware opens for the request, and the list is added to the page
 * for the dev toolbar's "Edit this page". Production builds never include
 * this middleware, and `vesper:content` is plain `astro:content` there.
 *
 * A page rendered for the studio's preview also gets its marks turned into
 * comments, and the script that makes them clickable (spec §6.12).
 */

/** `shown`: rendered or fetched by ID. `listed`: part of a collection the page reads. */
export type PageEntry = {
  collection: string;
  id: string;
  kind: 'shown' | 'listed';
  title?: string;
  /** A scheduled entry's status words now ("Scheduled · Sat, Oct 31, 8:00 AM"). */
  status?: string;
  /** Visitors wouldn't see it in a build now: before its time, or after it came down. */
  outside?: true;
};

/**
 * The note on a page whose own entry is outside its window (spec §6.17):
 * fixed at the top, dev only, so an editor looking at the page knows what
 * visitors won't see.
 */
function scheduleNote(entries: PageEntry[]): string {
  const entry = entries.find((e) => e.kind === 'shown' && e.outside && e.status);
  if (!entry?.status) return '';
  const after = entry.status.startsWith('Unpublished')
    ? 'Visitors no longer see this page.'
    : 'Visitors won’t see this page until then.';
  const text = `${entry.status}. ${after}`.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
  return `<div id="vesper-schedule-note" role="note" style="position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483646;max-width:calc(100% - 32px);padding:8px 16px;border-radius:8px;background:#181b28;color:#fff;font:15px/1.5 system-ui,sans-serif">${text}</div>`;
}

const KEY = Symbol.for('vesper.pageEntries');
const registry = globalThis as typeof globalThis & {
  [KEY]?: AsyncLocalStorage<Map<string, PageEntry>>;
};
const storage = (registry[KEY] ??= new AsyncLocalStorage<Map<string, PageEntry>>());

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.request.method !== 'GET') return next();
  const forPreview = preview.storage.getStore();
  const entries = new Map<string, PageEntry>();
  // Rendering streams, so the page is read inside the store's context too.
  const draw = () =>
    storage.run(entries, async () => {
      const response = await next();
      const type = response.headers.get('content-type') ?? '';
      if (!type.includes('text/html')) return { response, html: null };
      return { response, html: await response.text() };
    });
  let result;
  try {
    result = await draw();
  } catch (error) {
    // A page whose own code can't take marked text (a string field it parses)
    // is drawn again without marks: it can't be clicked, but it's shown.
    if (!forPreview || forPreview.fields.length === 0) throw error;
    forPreview.paused = true;
    forPreview.fields = [];
    entries.clear();
    result = await draw();
  }
  if (result.html === null) return result.response;

  const list = JSON.stringify([...entries.values()]).replaceAll('<', '\\u003c');
  const tag = `${scheduleNote([...entries.values()])}<script type="application/json" id="vesper-page-entries">${list}</script>`;
  // Outside a preview there are none, but for text getStaticPaths took out of an entry during one.
  const page = forPreview ? marksToComments(result.html) : dropMarks(result.html);
  const end = forPreview ? tag + previewScript(forPreview) : tag;
  // A function, so `$` in the page's data isn't read as a replacement pattern.
  const html = page.includes('</body>')
    ? page.replace('</body>', () => `${end}</body>`)
    : page + end;
  const headers = new Headers(result.response.headers);
  headers.delete('content-length');
  return new Response(html, { status: result.response.status, headers });
});

function previewScript(store: PreviewStore): string {
  const data = JSON.stringify({
    fields: store.fields,
    unmarked: store.paused,
    studio: studioOrigin,
  });
  return `<script type="application/json" id="vesper-preview-fields">${data.replaceAll('<', '\\u003c')}</script><script type="module" src="${overlayUrl}"></script>`;
}
