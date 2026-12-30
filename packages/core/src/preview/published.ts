/*
 * The site's published pages, shown in the preview's frame while the running
 * copy starts (spec §6.12). Whoever serves them, the cloud or the fake one,
 * serves them on the copy's own origin with this script added, so the studio
 * knows which page someone has gone to, and the copy opens where they were.
 */

/** Where the script is served, on the preview's origin. */
export const PUBLISHED_SCRIPT_PATH = '/_vesper/published.js';

/** The tag that adds it to a page. `studio` is the one origin it speaks to. */
export function publishedScriptTag(studio: string): string {
  const origin = studio.replace(/[&"<>]/g, (c) => `&#${String(c.charCodeAt(0))};`);
  return `<script src="${PUBLISHED_SCRIPT_PATH}" data-studio="${origin}"></script>`;
}

/**
 * The frames are side by side on one origin, so this page can scroll the
 * copy itself: a site on an older Vesper needs nothing new for it.
 */
export const PUBLISHED_SCRIPT = `(() => {
  const studio = document.currentScript?.dataset.studio;
  const around = window.parent;
  if (!studio || around === window) return;
  const plain = (path) => path.replace(/(\\/index)?(\\.html)?\\/*$/, '');
  const say = () =>
    around.postMessage({ vesper: 'preview-published', path: location.pathname + location.search }, studio);
  addEventListener('message', (event) => {
    if (event.source !== around || event.origin !== studio) return;
    if (event.data?.vesper !== 'preview-handover') return;
    for (let i = 0; i < around.length; i++) {
      try {
        const other = around[i];
        if (other !== window && plain(other.location.pathname) === plain(location.pathname))
          other.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
      } catch {
        // Another origin's frame: not the copy.
      }
    }
    say();
  });
  say();
})();
`;

/** Said in the frame for a page the published site doesn't have, such as a new entry's. */
export const NOT_PUBLISHED =
  'This page isn’t on your site yet. It will show here once the preview is ready.';
