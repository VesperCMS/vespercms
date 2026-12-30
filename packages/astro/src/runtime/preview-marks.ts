import { AsyncLocalStorage } from 'node:async_hooks';
import type { PreviewField } from '@vespercms/core';
import type { MarkPlan } from '../integration/mark-plan.ts';
import { markEdges } from './mark-edges.ts';

/*
 * Knowing which text on a page came from which field, for the studio's
 * preview (spec §6.12), with no change to the site's templates. In `astro
 * dev`, while a page renders for the preview, `vesper:content` hands it each
 * plain-text field with invisible characters around it, which carry the
 * field's number. Once the page is HTML, preview-html.ts turns them into
 * comments, so none reach the browser. Every other request, and every build,
 * gets the text as it is.
 *
 * Only text people read is marked: dates, choices, addresses, slugs and
 * colours are left alone, since code depends on them (mark-plan.ts).
 */

export type PreviewStore = {
  /** The page's marked places, numbered by their order here. */
  fields: PreviewField[];
  index: Map<string, number>;
  /** Hand out plain text for now: working out an address, or a page marks broke. */
  paused: boolean;
};

type Shared = {
  /** A preview has been asked for since the server started. Until then, entries pass through untouched. */
  active: boolean;
  /** This process's dev server opens the store for each preview (vite-plugin.ts). False in a runtime of its own. */
  opened: boolean;
  storage: AsyncLocalStorage<PreviewStore>;
};

// On the global, because the dev server's own code and the site's modules load this file separately.
const KEY = Symbol.for('vesper.preview');
const registry = globalThis as typeof globalThis & { [KEY]?: Shared };
export const preview: Shared = (registry[KEY] ??= {
  active: false,
  opened: false,
  storage: new AsyncLocalStorage<PreviewStore>(),
});

export function newPreviewStore(): PreviewStore {
  return { fields: [], index: new Map(), paused: false };
}

/** The store of the preview being rendered, unless marking is paused. */
export function marking(): PreviewStore | null {
  const store = preview.storage.getStore();
  return store && !store.paused ? store : null;
}

/** Runs something that needs plain text (an address), even in a preview. */
export function withoutMarks<T>(run: () => T): T {
  const store = preview.storage.getStore();
  if (!store || store.paused) return run();
  store.paused = true;
  try {
    return run();
  } finally {
    store.paused = false;
  }
}

// Invisible, never whitespace (so `trim()` keeps them), and ignored in sorting.
const EDGE = '\u2063';
const END = '\u2064';
const ZERO = '\u2061';
const ONE = '\u2062';

/** A mark in a page's text: group 1 is its number, group 2 says which end it is. */
export const MARK = /\u2063([\u2061\u2062]+)([\u2063\u2064])/g;

const code = (index: number) => index.toString(2).replaceAll('1', ONE).replaceAll('0', ZERO);

export function markIndex(bits: string): number {
  return Number.parseInt(bits.replaceAll(ONE, '1').replaceAll(ZERO, '0'), 2);
}

/** Text that code is likely to read rather than people: an address, a path, a time zone, an HTML entity's end. */
const FOR_CODE = /^(?:[a-z][\w+.-]*:|[/#?.]|[\w+-]+(?:\/[\w+-]+)+$)|&#?\w+;$/i;

/** Marks a text, just outside its first and last letter or digit (mark-edges.ts). */
export function markText(text: string, index: number): string {
  if (FOR_CODE.test(text.trim()) || text.includes(EDGE)) return text;
  const edges = markEdges(text);
  if (!edges) return text;
  const { start, end } = edges;
  const id = code(index);
  return `${text.slice(0, start)}${EDGE}${id}${EDGE}${text.slice(start, end)}${EDGE}${id}${END}${text.slice(end)}`;
}

/** The number of a place on this page, giving it one the first time. */
export function fieldNumber(store: PreviewStore, field: PreviewField): number {
  const key = JSON.stringify([field.collection, field.id, field.path]);
  const known = store.index.get(key);
  if (known !== undefined) return known;
  store.index.set(key, store.fields.length);
  store.fields.push(field);
  return store.fields.length - 1;
}

type Entry = { collection: string; id: string; data?: unknown };
type Where = { collection: string; id: string; path: (string | number)[] };

/**
 * An entry whose text is marked as it's read, when it's read for a preview.
 * As it's read, not once: Astro keeps what `getStaticPaths` returned from
 * one request to the next, for previews and plain visits alike.
 */
export function markEntry<E extends Entry>(entry: E, plans: Record<string, MarkPlan>): E {
  const plan = preview.active ? plans[entry.collection] : undefined;
  if (!plan || typeof entry.data !== 'object' || entry.data === null) return entry;
  return {
    ...entry,
    data: wrap(entry.data, plan, { collection: entry.collection, id: entry.id, path: [] }),
  };
}

function childPlan(plan: MarkPlan, value: object, key: string): MarkPlan | undefined {
  switch (plan.kind) {
    case 'object':
      return Object.hasOwn(plan.fields, key) ? plan.fields[key] : undefined;
    case 'list':
      return /^\d+$/.test(key) ? plan.item : undefined;
    case 'union': {
      const kind = (value as Record<string, unknown>)[plan.discriminator];
      const fields = typeof kind === 'string' ? plan.variants[kind] : undefined;
      return fields && Object.hasOwn(fields, key) ? fields[key] : undefined;
    }
    case 'text':
      return undefined;
  }
}

function wrap(value: object, plan: MarkPlan, where: Where): object {
  const list = Array.isArray(value);
  // A copy: a proxy has to repeat a frozen object's values exactly, and Astro may freeze entries.
  const target: object = list ? [...(value as unknown[])] : { ...value };
  const inner = new Map<string, object>();
  return new Proxy(target, {
    get(from, key, receiver) {
      const held: unknown = Reflect.get(from, key, receiver);
      if (typeof key !== 'string') return held;
      const child = childPlan(plan, from, key);
      if (!child) return held;
      const path = [...where.path, list ? Number(key) : key];
      if (typeof held === 'string') {
        const store = child.kind === 'text' ? marking() : null;
        if (!store || child.kind !== 'text') return held;
        return markText(
          held,
          fieldNumber(store, {
            collection: where.collection,
            id: where.id,
            path,
            label: child.label,
          }),
        );
      }
      if (typeof held !== 'object' || held === null || child.kind === 'text') return held;
      let wrapped = inner.get(key);
      if (!wrapped) inner.set(key, (wrapped = wrap(held, child, { ...where, path })));
      return wrapped;
    },
  });
}
