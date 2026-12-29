import type { PreviewField, PreviewPageMessage, PreviewStudioMessage } from '@vespercms/core';
import { markedPart, markEdges } from './mark-edges.ts';

/*
 * What makes a page in the studio's preview clickable (spec §6.12): dev
 * only, and only in the studio's frame. It finds the comments around each
 * field's text (preview-html.ts), outlines the one under the pointer, and
 * tells the studio which was chosen. Its own elements live in a shadow root,
 * so the site's styles and its own never meet.
 *
 * With a keyboard, each place has a real button ("Edit Title"), after the
 * page's own content in the Tab order, shown over its place when focused.
 */

type Place = {
  field: PreviewField;
  /** The text's range, or the picture. */
  range: Range | null;
  element: Element;
  button: HTMLButtonElement;
  /** What the page shows for this place in place of `saved`, once the studio has sent text. */
  live?: string;
};

const HOST = 'vesper-preview-overlay';
const STYLE = `
  :host { all: initial; }
  .box { position: fixed; pointer-events: none; z-index: 2147483646; box-sizing: border-box; border: 2px solid #226b63; border-radius: 4px; outline: 1px solid #fff; }
  .name, button { position: fixed; z-index: 2147483647; font: 600 13px/20px system-ui, sans-serif; background: #226b63; color: #fff; border: 0; border-radius: 4px; padding: 2px 8px; margin: 0; white-space: nowrap; }
  .name { pointer-events: none; }
  button:not(:focus) { width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); }
  button:focus { outline: 2px solid #fff; outline-offset: -4px; box-shadow: 0 0 0 2px #226b63; }
  [hidden] { display: none; }
`;

let places: Place[] = [];
let editing = true;
/** The last text the studio sent, to put back after the page draws itself again. */
let latest: Extract<PreviewStudioMessage, { vesper: 'preview-text' }> | null = null;

const host = document.createElement(HOST);
const root = host.attachShadow({ mode: 'open' });
const style = document.createElement('style');
style.textContent = STYLE;
const box = document.createElement('div');
box.className = 'box';
const nameTag = document.createElement('div');
nameTag.className = 'name';
const buttons = document.createElement('div');
buttons.setAttribute('role', 'group');
buttons.setAttribute('aria-label', 'Edit this page');
root.append(style, box, nameTag, buttons);
hide();

type PageData = { fields: PreviewField[]; unmarked: boolean; studio?: string | null };

function pageData(): PageData {
  try {
    const text = document.getElementById('vesper-preview-fields')?.textContent;
    if (text) return JSON.parse(text) as PageData;
  } catch {
    // Shown, but not clickable.
  }
  return { fields: [], unmarked: true };
}

/** The studio's origin: this page's own in local mode, another when the preview is hosted. */
const studio = pageData().studio ?? window.location.origin;

function send(message: PreviewPageMessage): void {
  window.parent.postMessage(message, studio);
}

/** Finds every marked place, in the order the page shows them. */
function scan(): void {
  const { fields, unmarked } = pageData();
  places = [];
  buttons.replaceChildren();
  const add = (index: number, range: Range | null, element: Element) => {
    const field = fields[index];
    if (!field) return;
    const button = document.createElement('button');
    button.type = 'button';
    // Several places can be a "Title": what each says tells them apart.
    const words = (range ? range.toString() : (element.getAttribute('alt') ?? '')).trim();
    button.textContent = `Edit ${field.label}${words ? `: ${words.length > 40 ? `${words.slice(0, 40)}…` : words}` : ''}`;
    const place: Place = { field, range, element, button };
    button.addEventListener('focus', () => {
      element.scrollIntoView({ block: 'nearest' });
      show(place, false);
    });
    button.addEventListener('blur', hide);
    button.addEventListener('click', () => {
      choose(place);
    });
    places.push(place);
    buttons.append(button);
  };
  const open = new Map<number, Comment>();
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_ELEMENT,
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Element) {
      const index = node.getAttribute('data-vesper-field');
      if (index !== null) add(Number(index), null, node);
      continue;
    }
    const found = /^(\/?)vesper:(\d+)$/.exec((node as Comment).data);
    if (!found) continue;
    const index = Number(found[2]);
    if (!found[1]) {
      open.set(index, node as Comment);
      continue;
    }
    const start = open.get(index);
    if (!start) continue;
    open.delete(index);
    const range = document.createRange();
    range.setStartAfter(start);
    range.setEndBefore(node);
    const around = range.commonAncestorContainer;
    const element = around instanceof Element ? around : around.parentElement;
    if (element) add(index, range, element);
  }
  buttons.hidden = !editing;
  send({
    vesper: 'preview-ready',
    path: window.location.pathname + window.location.search,
    fields: places.length,
    unmarked,
  });
}

/**
 * Everything the element says is this one field, so all of it, padding
 * included, is the place. Its last full stop is outside the marks.
 */
function fills(place: Place): boolean {
  return (
    place.range === null ||
    markedPart(place.range.toString()) === markedPart(place.element.textContent)
  );
}

/** What holds words of its own, so a click in it means those words. */
const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, dt, dd, tr, pre, figure, summary';

/**
 * The part of a body under the pointer: the closest paragraph, heading or
 * list item, not the whole text. What has none, such as a tag's button, is
 * the outermost element inside whatever wraps the body: Markdoc draws it in
 * an <article>, and a template may add its own.
 */
function blockAt(place: Place, target: Element): Element | null {
  const { range } = place;
  if (!range || target === place.element || !range.intersectsNode(target)) return null;
  const closest = target.closest(BLOCKS);
  if (closest && closest !== place.element && place.element.contains(closest)) return closest;
  const words = range.toString().trim();
  let block = target;
  for (
    let up = target.parentElement;
    up && up !== place.element && up.textContent.trim() !== words;
    up = up.parentElement
  )
    block = up;
  // The wrapper itself: a click between two blocks.
  return block.childElementCount > 1 && block.textContent.trim() === words ? null : block;
}

type Hit = { place: Place; rect: DOMRect; block?: Element };

const inside = (rect: DOMRect, x: number, y: number) =>
  x >= rect.left - 2 && x <= rect.right + 2 && y >= rect.top - 2 && y <= rect.bottom + 2;

/** The smallest place under the pointer. */
function placeAt(target: EventTarget | null, x: number, y: number): Hit | null {
  if (!(target instanceof Element) || target === host) return null;
  let best: Hit | null = null;
  const consider = (hit: Hit) => {
    const size = (r: DOMRect) => r.width * r.height;
    if (!best || size(hit.rect) < size(best.rect)) best = hit;
  };
  for (const place of places) {
    if (!place.element.contains(target)) continue;
    if (place.field.path.length === 0) {
      const block = blockAt(place, target);
      if (block) consider({ place, rect: block.getBoundingClientRect(), block });
    } else if (fills(place)) {
      consider({ place, rect: place.element.getBoundingClientRect() });
    } else if (place.range && [...place.range.getClientRects()].some((r) => inside(r, x, y))) {
      consider({ place, rect: place.range.getBoundingClientRect() });
    }
  }
  return best;
}

function rectOf(place: Place): DOMRect {
  return place.range && !fills(place)
    ? place.range.getBoundingClientRect()
    : place.element.getBoundingClientRect();
}

function show(place: Place, named = true, rect = rectOf(place)): void {
  Object.assign(box.style, {
    left: `${String(rect.left - 4)}px`,
    top: `${String(rect.top - 4)}px`,
    width: `${String(rect.width + 8)}px`,
    height: `${String(rect.height + 8)}px`,
  });
  // Above the place, or just inside it where there's no room above.
  const top = rect.top >= 32 ? rect.top - 30 : rect.top + 2;
  const spot = { left: `${String(Math.max(4, rect.left - 4))}px`, top: `${String(top)}px` };
  Object.assign(nameTag.style, spot);
  Object.assign(place.button.style, spot);
  nameTag.textContent = `Edit ${place.field.label}`;
  box.hidden = false;
  nameTag.hidden = !named;
}

function hide(): void {
  box.hidden = true;
  nameTag.hidden = true;
}

function choose(place: Place, block?: Element): void {
  const text = place.field.path.length === 0 ? (block?.textContent ?? '').trim() : '';
  send({
    vesper: 'preview-edit',
    field: place.field,
    ...(text ? { text: text.slice(0, 500) } : {}),
  });
}

/** The comments at a place's ends. */
function marksOf(range: Range): { open: Node | null; close: Node | null } {
  return {
    open: range.startContainer.childNodes[range.startOffset - 1] ?? null,
    close: range.endContainer.childNodes[range.endOffset] ?? null,
  };
}

/**
 * Takes away what a text has outside its marks ("Book Club!" is marked up to
 * its "b"), so the whole text can be written between them. False where the
 * page doesn't show it, since a template then changed the text.
 */
function takeEdges(range: Range, text: string): boolean {
  const edges = markEdges(text);
  if (!edges) return false;
  const before = text.slice(0, edges.start);
  const after = text.slice(edges.end);
  const { open, close } = marksOf(range);
  const left = open?.previousSibling;
  const right = close?.nextSibling;
  if (before && !(left instanceof Text && left.data.endsWith(before))) return false;
  if (after && !(right instanceof Text && right.data.startsWith(after))) return false;
  if (before && left instanceof Text) left.data = left.data.slice(0, -before.length);
  if (after && right instanceof Text) right.data = right.data.slice(after.length);
  return true;
}

/**
 * Shows an entry's text as it's typed. Only where the page shows the saved
 * text just as it is: text a template cut short or formatted waits for the
 * save, when the page is drawn again.
 */
function applyText(message: typeof latest): void {
  if (!message) return;
  for (const place of places) {
    const { field, range } = place;
    if (!range || field.collection !== message.collection || field.id !== message.id) continue;
    const key = field.path.join('.');
    const next = message.text[key];
    const saved = message.saved[key];
    if (field.path.length === 0 || next === undefined || saved === undefined) continue;
    // Nearly every place, on every key: decided before the page is read.
    if (next === (place.live ?? saved)) continue;
    // Until its first change a place holds the text without its edges, and then all of it.
    if (range.toString().trim() !== (place.live ?? markedPart(saved)).trim()) continue;
    // One run of plain text, with no markup inside it.
    if (range.cloneContents().childElementCount > 0) continue;
    if (place.live === undefined && !takeEdges(range, saved.trim())) continue;
    // Never emptied: a place with no text couldn't be found again.
    const value = next === '' ? '\u200b' : next;
    range.deleteContents();
    range.insertNode(document.createTextNode(value));
    place.live = value;
  }
}

function onPointer(event: PointerEvent): void {
  if (!editing) return;
  const hit = placeAt(event.target, event.clientX, event.clientY);
  if (hit) show(hit.place, true, hit.rect);
  else hide();
}

window.addEventListener('pointermove', onPointer, { passive: true });
document.documentElement.addEventListener('pointerleave', hide);
window.addEventListener('scroll', hide, { passive: true, capture: true });
window.addEventListener(
  'click',
  (event) => {
    // Ctrl or ⌘ with a click follows the link, as a visitor would.
    if (!editing || event.ctrlKey || event.metaKey || event.button !== 0) return;
    const hit = placeAt(event.target, event.clientX, event.clientY);
    if (!hit) return;
    event.preventDefault();
    event.stopPropagation();
    choose(hit.place, hit.block);
  },
  { capture: true },
);
window.addEventListener('message', (event: MessageEvent<PreviewStudioMessage | null>) => {
  if (event.source !== window.parent || event.origin !== studio) return;
  const message = event.data;
  if (message?.vesper === 'preview-mode') {
    editing = message.edit;
    buttons.hidden = !editing;
    hide();
  } else if (message?.vesper === 'preview-text') {
    latest = message;
    applyText(message);
  }
});

/** Astro's dev toolbar has nothing to add beside the studio, and covers the page's foot. */
function start(): void {
  document.querySelector('astro-dev-toolbar')?.remove();
  document.body.append(host);
  scan();
  applyText(latest);
}

if (window.parent !== window) {
  start();
  // Astro's view transitions swap the body without a new page.
  document.addEventListener('astro:page-load', () => {
    if (!host.isConnected) start();
  });
}
