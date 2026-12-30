import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authorizeUrl, createPkce } from '@vespercms/core';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, vi, type MockInstance } from 'vitest';
import { createCloudFake, type CloudFake } from '../../../../scripts/cloud-fake.mjs';
import { createGitHubFake } from '../../../../scripts/github-fake.mjs';
import { keyValueStore } from '../app/idb.ts';
import { CloudGate } from '../cloud/CloudGate.tsx';
import type { StoredSession } from '../cloud/session.ts';
import { playgroundManifest } from './helpers.tsx';

/*
 * The studio over the fake cloud, for Admin's tests, with a stand-in for the
 * windows it opens. Each test starts with a site and three people on it.
 */

const ORIGIN = window.location.origin;
let dir: string;
export let cloud: CloudFake;
let stores = 0;
export let opener: MockInstance<typeof window.open>;
export let opened: {
  location: { href: string };
  close: () => void;
  closed: boolean;
  document: Document;
}[];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vesper-admin-'));
  const github = createGitHubFake({ dir: join(dir, 'repo.git'), login: 'vesper[bot]' });
  mkdirSync(join(dir, 'site', 'src', 'content', 'pages', 'admissions'), { recursive: true });
  writeFileSync(join(dir, 'site', 'src', 'content', 'pages', 'admissions', 'index.md'), 'Hi.\n');
  github.seedFolder(join(dir, 'site'));
  cloud = createCloudFake({
    github,
    manifest: playgroundManifest,
    site: { id: 'site_playground', name: 'Playground', origins: [ORIGIN] },
    people: [
      { id: 'u_admin', name: 'Ada Admin', email: 'ada@example.edu', role: 'admin' },
      { id: 'u_eve', name: 'Eve Editor', email: 'eve@example.edu', role: 'editor' },
      { id: 'u_desk', name: 'Dee Desk', email: 'dee@example.edu', forms: ['contact'] },
    ],
  });
  opened = [];
  opener = vi.spyOn(window, 'open').mockImplementation(() => {
    const one = {
      location: { href: '' },
      closed: false,
      document: document.implementation.createHTMLDocument(''),
      close() {
        one.closed = true;
      },
    };
    opened.push(one);
    return one as unknown as Window;
  });
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

export async function open(person: string, route: string): Promise<void> {
  const settings = { ...cloud.settings, schemas: '/_vesper/schemas.js' };
  cloud.state.signedIn = person;
  const { verifier, challenge } = await createPkce();
  localStorage.setItem(
    'vesper.cloud.pending.st_test',
    JSON.stringify({ state: 'st_test', verifier, route, started: Date.now() }),
  );
  const answer = await cloud.fetch(
    authorizeUrl(settings, { redirectUri: `${ORIGIN}/admin/`, state: 'st_test', challenge }),
  );
  const location = answer.headers.get('location') ?? '';
  window.history.replaceState(null, '', location.slice(location.indexOf('/admin/')));
  render(
    <CloudGate
      settings={settings}
      options={{ manifest: playgroundManifest, siteName: 'Playground', siteUrl: '/' }}
      fetcher={cloud.fetch}
      store={keyValueStore<StoredSession>(`vesper-admin-${String(++stores)}`, 'sessions')}
    />,
  );
}
/** Presses a button of Vesper's window. */
export async function press(action: 'confirm' | 'cancel'): Promise<void> {
  await cloud.fetch(opened.at(-1)?.location.href ?? '', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `action=${action}`,
  });
  window.dispatchEvent(new Event('focus'));
}
