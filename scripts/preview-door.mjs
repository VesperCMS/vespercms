// A stand-in for the preview's own origin in the cloud, for the end-to-end
// tests (spec §6.12): while the fake cloud says the site's copy is starting,
// it answers with the site's published pages, as the cloud does, and after
// that with the copy itself, its WebSockets included.
import { createServer, request as ask } from 'node:http';
import { connect } from 'node:net';
import {
  NOT_PUBLISHED,
  PUBLISHED_SCRIPT,
  PUBLISHED_SCRIPT_PATH,
  publishedScriptTag,
} from '@vespercms/core';

/**
 * @param {{ copy: number, published: string, studio: string, starting: () => boolean }} options
 * `copy` is the port `astro dev` is on, `published` the built site's origin.
 * @returns {import('node:http').Server}
 */
export function createPreviewDoor({ copy, published, studio, starting }) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === PUBLISHED_SCRIPT_PATH) {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      return void res.end(PUBLISHED_SCRIPT);
    }
    if (url.pathname === '/_vesper/enter') {
      res.writeHead(303, { Location: url.searchParams.get('to') ?? '/' });
      return void res.end();
    }
    if (!starting()) {
      const { method, headers } = req;
      const inside = ask(
        { host: '127.0.0.1', port: copy, path: req.url, method, headers },
        (answer) => {
          res.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(res);
        },
      );
      inside.on('error', () => res.writeHead(502).end());
      return void req.pipe(inside);
    }
    const answer = await fetch(published + req.url, { redirect: 'manual' });
    const type = answer.headers.get('content-type') ?? 'text/plain';
    const location = answer.headers.get('location');
    const page = req.headers['sec-fetch-dest'] === 'iframe';
    res.writeHead(answer.status, {
      'Content-Type': page ? 'text/html; charset=utf-8' : type,
      ...(location ? { Location: location.replace(published, '') } : {}),
    });
    if (page && answer.status === 404)
      return void res.end(`<!doctype html><p>${NOT_PUBLISHED}</p>`);
    if (!type.startsWith('text/html')) return void res.end(Buffer.from(await answer.arrayBuffer()));
    const html = await answer.text();
    res.end(html.replace('</head>', `${publishedScriptTag(studio)}</head>`));
  });
  server.on('upgrade', (req, socket, head) => {
    const inside = connect(copy, '127.0.0.1', () => {
      const lines = req.rawHeaders.flatMap((name, i, all) =>
        i % 2 === 0 ? [`${name}: ${all[i + 1] ?? ''}`] : [],
      );
      inside.write(
        `${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`,
      );
      inside.write(head);
      inside.pipe(socket).pipe(inside);
    });
    inside.on('error', () => socket.destroy());
    socket.on('error', () => inside.destroy());
  });
  return server;
}
