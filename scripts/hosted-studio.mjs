// A stand-in for the cloud's studio hosts (Phase 4.6), for the end-to-end
// tests: one server for a built site and its hosted studio, told apart by
// host, as the cloud tells a studio host from its API.
//
// - `studio.localhost:<port>`: the studio's page, drawn by core's
//   hostedStudioPage as the cloud draws it; the studio's hosted build
//   (@vespercms/admin's dist/hosted, built here first) under /_studio/; and
//   the site's published files under /_vesper/, only those core's
//   HOSTED_SITE_FILE names.
// - any other host: the built site, on the plain static server.
//
// Chromium sends `*.localhost` to the loopback address itself; the tests'
// launch options map it to 127.0.0.1, where this listens.
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOSTED_ASSETS, HOSTED_SITE_FILE, hostedStudioPage } from '@vespercms/core';
import { createStaticServer } from './static-server.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const admin = join(root, 'packages', 'admin');

/** The studio's hosted build, made from source so the tests see this checkout's studio. */
export function buildHostedStudio() {
  const vite = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const built = spawnSync(
    process.execPath,
    [
      '--conditions=@vesper/source',
      vite,
      'build',
      '-c',
      'vite.hosted.config.ts',
      '--logLevel',
      'warn',
    ],
    { cwd: admin, stdio: 'inherit' },
  );
  if (built.status !== 0) throw new Error('hosted-studio: the studio’s hosted build failed');
  return join(admin, 'dist', 'hosted');
}

/**
 * What a test or a picture changes about the studio, each in a cookie, so
 * signing in and out keeps it: its brand as JSON, its site's name, and
 * whether its site has hosted previews.
 */
function changed(settings, cookie = '') {
  const read = (name) => {
    const value = new RegExp(`(?:^|; )${name}=([^;]*)`).exec(cookie)?.[1];
    return value ? decodeURIComponent(value) : undefined;
  };
  const branding = read('test-branding');
  const siteName = read('test-site-name');
  const preview = read('test-preview');
  return {
    ...settings,
    ...(branding ? { branding: JSON.parse(branding) } : {}),
    ...(siteName ? { siteName } : {}),
    ...(preview && settings.cloud ? { cloud: { ...settings.cloud, preview: true } } : {}),
  };
}

/**
 * @param {{ dist: string, settings: import('@vespercms/core').HostedStudioSettings, studioHost?: string }} options
 * @returns {import('node:http').Server}
 */
export function createSiteWithStudio({ dist, settings, studioHost = 'studio.localhost' }) {
  const site = createStaticServer({ root: dist });
  const assets = createStaticServer({ root: buildHostedStudio(), base: HOSTED_ASSETS });
  const files = createStaticServer({ root: dist });
  return createServer((req, res) => {
    const host = (req.headers.host ?? '').replace(/:\d+$/, '');
    if (host !== studioHost) return void site.emit('request', req, res);
    const pathname = new URL(req.url ?? '/', 'http://x').pathname;
    if (pathname === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "frame-ancestors 'none'",
      });
      return void res.end(hostedStudioPage(changed(settings, req.headers.cookie)));
    }
    if (pathname.startsWith(HOSTED_ASSETS)) return void assets.emit('request', req, res);
    if (HOSTED_SITE_FILE.test(pathname)) return void files.emit('request', req, res);
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found.');
  });
}
