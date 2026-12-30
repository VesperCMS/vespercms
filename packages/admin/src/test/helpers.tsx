import type {
  CollectionSummary,
  EntryDocument,
  EntrySummary,
  FormDocument,
  FormSummary,
  Manifest,
  MediaItem,
  PageLink,
  PageTree,
  RedirectsDocument,
  SaveFormRequest,
  ScheduledChange,
} from '@vespercms/core';
import { act, render, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { expect, vi, type Mock } from 'vitest';
import snapshot from '../../../astro/test/__snapshots__/playground.manifest.json' with { type: 'json' };
import type { HistoryApi, StudioApi } from '../app/api.ts';
import { App } from '../app/App.tsx';
import type { StudioOptions } from '../types.ts';

/**
 * The playground's real manifest (the Phase 1 snapshot), so studio tests
 * exercise the field models a site actually produces.
 */
export const playgroundManifest = {
  ...snapshot,
  // JSON's types read each drawing as an array, not IconNode's [tag, attributes] pairs.
  icons: snapshot.icons as unknown as Manifest['icons'],
  generator: { name: 'vespercms', version: '0.0.0' },
  hash: 'test',
} as Manifest;

/** axe without colour contrast: jsdom computes no layout (scripts/a11y-contrast.mjs checks the tokens). */
export async function expectNoViolations(container: Element = document.body) {
  const { violations } = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
}

export type FakeData = {
  summary?: CollectionSummary[];
  entries?: Record<string, EntrySummary[]>;
  documents?: Record<string, EntryDocument>;
  media?: MediaItem[];
  partials?: string[];
  pages?: PageLink[];
  scheduled?: ScheduledChange[];
  trees?: Record<string, PageTree>;
  redirects?: RedirectsDocument;
  forms?: FormSummary[];
  formDocuments?: Record<string, FormDocument>;
  /** Local mode's git user, for the user menu. */
  person?: string;
};

/** Earlier versions, none unless a test says so. */
export const fakeHistory = (some: Partial<HistoryApi> = {}): HistoryApi => ({
  available: () => Promise.resolve(true),
  versions: () => Promise.resolve({ versions: [] }),
  removed: () => Promise.resolve({ entries: [] }),
  restore: () => Promise.reject(new Error('Not set up in this test.')),
  formVersions: () => Promise.resolve({ versions: [] }),
  removedForms: () => Promise.resolve({ forms: [] }),
  restoreForm: () => Promise.reject(new Error('Not set up in this test.')),
  fileUrl: (path, commit) => Promise.resolve(`/past/${commit}/${path}`),
  ...some,
});

/** An in-memory StudioApi. Every method is a `vi.fn`, so tests can assert on calls. */
export function fakeApi(data: FakeData = {}): {
  [K in Exclude<keyof StudioApi, 'history'>]-?: Mock<NonNullable<StudioApi[K]>>;
} & Pick<StudioApi, 'history'> {
  const notFound = (what: string) => Promise.reject(new Error(`${what} not found`));
  return {
    summary: vi.fn(() => Promise.resolve(data.summary ?? [])),
    listEntries: vi.fn((collection: string) => Promise.resolve(data.entries?.[collection] ?? [])),
    readEntry: vi.fn((collection: string, id: string) => {
      const doc = data.documents?.[`${collection}/${id}`];
      return doc ? Promise.resolve(structuredClone(doc)) : notFound(`${collection}/${id}`);
    }),
    saveEntry: vi.fn((request: { id: string }) =>
      Promise.resolve({
        ok: true,
        id: request.id || 'new-entry',
        path: 'x',
        version: 'v2',
        reformatted: false,
      }),
    ),
    deleteEntry: vi.fn(() =>
      Promise.resolve({ ok: true, id: 'x', path: 'x', version: '', reformatted: false }),
    ),
    listMedia: vi.fn(() => Promise.resolve(data.media ?? [])),
    upload: vi.fn((_file: Blob, name: string, folder: string) =>
      Promise.resolve({ ok: true, path: `${folder}/${name}`, reused: false }),
    ),
    deleteMedia: vi.fn(() =>
      Promise.resolve({ ok: true, id: '', path: '', version: '', reformatted: false }),
    ),
    listPartials: vi.fn(() => Promise.resolve(data.partials ?? [])),
    fileUrl: vi.fn((path: string) =>
      Promise.resolve(`/_vesper/api/file?path=${encodeURIComponent(path)}`),
    ),
    listPages: vi.fn(() => Promise.resolve(data.pages ?? [])),
    listScheduled: vi.fn(() => Promise.resolve(data.scheduled ?? [])),
    pageTree: vi.fn((collection: string) =>
      Promise.resolve(data.trees?.[collection] ?? { collection, nodes: [] }),
    ),
    movePage: vi.fn(() =>
      Promise.resolve({ ok: false, reason: 'error', message: 'Not set up in this test.' }),
    ),
    reorderPage: vi.fn(() => Promise.resolve({ ok: true, position: { index: 1, of: 1 } })),
    reorderEntry: vi.fn(() =>
      Promise.resolve({ ok: true, position: { index: 1, of: 1 }, changed: [] }),
    ),
    createSection: vi.fn(() =>
      Promise.resolve({ ok: true, id: 'x', path: 'x', version: 'v1', reformatted: false }),
    ),
    readRedirects: vi.fn(() =>
      Promise.resolve(data.redirects ?? { version: null, redirects: [], warnings: [] }),
    ),
    saveRedirects: vi.fn((request: { redirects: unknown[] }) =>
      Promise.resolve({ ok: true, version: 'v2', redirects: request.redirects, warnings: [] }),
    ),
    listForms: vi.fn(() => Promise.resolve(data.forms ?? [])),
    readForm: vi.fn((name: string) => {
      const doc = data.formDocuments?.[name];
      return doc ? Promise.resolve(structuredClone(doc)) : notFound(name);
    }),
    saveForm: vi.fn((request: SaveFormRequest) =>
      Promise.resolve({
        ok: true,
        name: request.name ?? 'new-form',
        path: `src/forms/${request.name ?? 'new-form'}.yaml`,
        version: 'v2',
      }),
    ),
    deleteForm: vi.fn(() => Promise.resolve({ ok: true })),
    publishesOnSave: vi.fn(() => false),
    person: vi.fn(() => Promise.resolve({ name: data.person ?? null })),
  } as never;
}

/** Renders the whole studio at `hash`. */
export function renderStudio(hash: string, options: Partial<StudioOptions> = {}) {
  window.location.hash = hash;
  const api = options.api === undefined ? fakeApi() : options.api;
  const result = render(
    <App manifest={playgroundManifest} siteName="Playground" {...options} api={api} />,
  );
  return { ...result, api };
}

/**
 * Opens every closed list item, nested ones too, as an editor would one by
 * one: items start closed, and their fields are hidden until they open.
 */
export async function openItems(): Promise<void> {
  await waitFor(() => {
    expect(document.querySelector('[id*="-row-"]')).not.toBeNull();
  });
  for (;;) {
    const closed = [
      ...document.querySelectorAll<HTMLElement>('[id*="-row-"][aria-expanded="false"]'),
    ];
    if (closed.length === 0) return;
    for (const row of closed) {
      await act(async () => {
        row.click();
        await Promise.resolve();
      });
    }
  }
}
