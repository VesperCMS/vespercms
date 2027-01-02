import type { StoredFile } from '@vespercms/core';
import { formParts, readSubmission } from '@vespercms/core/forms';
import { mountForms } from '../../../packages/astro/components/form/ui.ts';
import { drawPage, type Picture } from './render.ts';
import type { Demo } from './store.ts';
import { SITE, onTheSite } from './window.ts';

/*
 * One page of the made-up site, at its own address under /site/: in the
 * studio's Preview, with its drafts and Vesper's overlay, or in the demo's
 * own window, as a visitor sees it. The host answers every address with this
 * page: with a copy of it for each the site starts with, and as its 404 page
 * for those someone makes later.
 */

const around = window.parent === window ? undefined : window.parent.vesperDemo;
const demo = around?.demo();

/** Each picture's address in this page and its size, once per version. */
const loaded = new Map<string, Picture>();

async function pictureOf(file: StoredFile): Promise<Picture | null> {
  const known = loaded.get(file.version);
  if (known) return known;
  const type = file.path.endsWith('.svg') ? { type: 'image/svg+xml' } : {};
  const src = URL.createObjectURL(new Blob([new Uint8Array(file.bytes)], type));
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(src);
    return null;
  }
  const picture = { src, width: image.naturalWidth || 1600, height: image.naturalHeight || 900 };
  loaded.set(file.version, picture);
  return picture;
}

async function draw(site: Demo, preview: boolean): Promise<void> {
  const storage = site.storage(preview ? 'drafts' : 'published');
  const pictures = new Map<string, Picture>();
  await Promise.all(
    (await storage.list()).map(async ({ path }) => {
      if (!/\.(jpe?g|png|webp|avif|gif|svg)$/i.test(path)) return;
      const file = await storage.read(path);
      const picture = file ? await pictureOf(file) : null;
      if (picture) pictures.set(path, picture);
    }),
  );
  const { manifest } = site;
  const now = new Date();
  const drawn = await drawPage(
    { storage, manifest, preview, pictures, now },
    window.location.pathname,
  );
  document.title = drawn.title;
  const page = document.createElement('div');
  page.innerHTML = drawn.html;
  for (const link of page.querySelectorAll('a')) {
    if (link.getAttribute('href')?.startsWith('#') || onTheSite(new URL(link.href))) continue;
    link.target = '_blank';
    link.rel = 'noopener';
  }
  const fields = document.createElement('script');
  fields.type = 'application/json';
  fields.id = 'vesper-preview-fields';
  fields.textContent = JSON.stringify({ fields: drawn.fields, unmarked: false });
  const { scrollY } = window;
  document.body.replaceChildren(...page.childNodes, ...(preview ? [fields] : []));
  window.scrollTo(0, scrollY);
  mountForms();
}

/**
 * The forms' own script posts with `fetch`, and this is where its post ends:
 * the answers go to the studio's Forms in this browser, and nowhere else.
 * Nothing else on the site's pages fetches.
 */
function answerForms(site: Demo): void {
  window.fetch = (input, init) => {
    const { pathname } = new URL(
      input instanceof Request ? input.url : input,
      window.location.href,
    );
    const form = site.manifest.forms.find((one) => pathname === `/forms/${one.name}`);
    const body = init?.body;
    if (!form || !(body instanceof FormData || body instanceof URLSearchParams))
      return Promise.reject(new TypeError('The demo sends nothing.'));
    const { answers, files } =
      body instanceof FormData ? formParts(body) : { answers: body, files: {} };
    const { values, issues } = readSubmission(form, answers, { files });
    if (issues.length > 0)
      return Promise.resolve(Response.json({ ok: false, error: 'invalid', message: '', issues }));
    site.receive(form.name, values);
    return Promise.resolve(Response.json({ ok: true }));
  };
}

async function start(site: Demo, preview: boolean): Promise<void> {
  answerForms(site);
  await draw(site, preview);
  // The page was empty when the browser looked for the part its address names.
  const part = document.getElementById(window.location.hash.slice(1));
  (part?.closest('section') ?? part)?.scrollIntoView();
  if (!preview) return;
  await import('../../../packages/astro/src/runtime/preview-overlay.ts');
  let drawing = Promise.resolve();
  const again = () => {
    // Not under someone who is trying the form.
    if (document.activeElement?.closest('form') ?? document.querySelector('[data-sent]')) return;
    drawing = drawing
      .then(() => draw(site, preview))
      .then(() => {
        // The overlay looks for its places again.
        document.dispatchEvent(new Event('astro:page-load'));
      });
  };
  window.addEventListener('pagehide', site.subscribe(again));
}

if (around && demo) void start(demo, around.shows === 'drafts');
// Opened in a tab of its own, where there's no demo around it: back to the one that has it.
else if (window.parent === window)
  window.location.replace(
    onTheSite(new URL(window.location.href))
      ? `/?page=${encodeURIComponent(`/${window.location.pathname.slice(SITE.length)}`)}`
      : '/',
  );
