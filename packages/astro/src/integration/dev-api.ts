import { execFile } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ContentService,
  FormService,
  MEDIA_TYPES,
  MediaService,
  PageService,
  extensionOf,
  normalizePath,
  type MoveRequest,
  type ReorderEntryRequest,
  type ReorderRequest,
  type RestoreEntryRequest,
  type SaveFormRequest,
  type SaveRedirectsRequest,
  type SaveRequest,
  type StaticRoutes,
  type TreeHooks,
} from '@vespercms/core';
import { bodyValidator, schemaValidator, type SiteModel } from '../node/manifest.ts';
import { gitHistory } from '../node/git-history.ts';
import { LocalStorage } from '../node/storage-local.ts';

/*
 * Local mode's back end (spec §6.7): the studio's API, served by the dev
 * server at `<base>_vesper/api/*`, reading and writing files on disk. Astro's
 * content layer sees the writes and hot-reloads the site.
 *
 * There is no sign-in, so it refuses anything that didn't come from the
 * studio itself, on this machine:
 * - the Host header must be localhost (this also defeats DNS rebinding);
 * - `Sec-Fetch-Site`, when the browser sends it, must be same-origin, and
 *   an `Origin` header must match the host, so another site open in the
 *   same browser (even another dev server on localhost) can't use it;
 * - every request but file reads (`<img src>` can't send headers) must carry
 *   `X-Vesper: 1`, which forces a CORS preflight on cross-origin requests.
 */

export type DevApiOptions = {
  root: string;
  /** Where the API is mounted, with a trailing slash, e.g. `/_vesper/api/`. */
  base: string;
  model: () => Promise<SiteModel>;
  /** The model for the Forms screen, which needn't know the forms made there (`SiteModelCache`). */
  formsModel?: () => Promise<SiteModel>;
  /** The site's static routes, for refusing pages at addresses src/pages already owns. */
  routes?: () => StaticRoutes;
};

type Handler = (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => void;

const MAX_BODY = 25 * 1024 * 1024;

export function createDevApi(options: DevApiOptions): Handler {
  const storage = new LocalStorage(options.root);
  // Asked of git once: a site moved into a repository meanwhile has it after a restart.
  let past: Promise<unknown> | undefined;
  const withHistory = () =>
    (past ??= gitHistory(options.root).then((history) => Object.assign(storage, history)));
  const base = options.base.endsWith('/') ? options.base : `${options.base}/`;

  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith(base)) {
      next();
      return;
    }
    const route = url.pathname.slice(base.length);
    const refused = refusal(req, route);
    if (refused) {
      send(res, 403, { message: refused });
      return;
    }
    handle(req, res, route, url.searchParams).catch((error: unknown) => {
      send(res, 500, { message: error instanceof Error ? error.message : String(error) });
    });
  };

  async function handle(
    req: IncomingMessage,
    res: ServerResponse,
    route: string,
    query: URLSearchParams,
  ): Promise<void> {
    const method = req.method ?? 'GET';
    if (route === 'file' && (method === 'GET' || method === 'HEAD')) {
      const commit = query.get('commit');
      if (commit !== null) await withHistory();
      await serveFile(res, query.get('path') ?? '', method === 'HEAD', commit);
      return;
    }

    if (route === 'person' && method === 'GET') {
      send(res, 200, { name: await gitUserName(options.root) });
      return;
    }

    await withHistory();
    const model = await (
      route === 'forms' || route === 'form' ? (options.formsModel ?? options.model) : options.model
    )();
    const service: ContentService = new ContentService(storage, model.manifest, {
      validate: schemaValidator(model.schemas),
      validateBody: bodyValidator(model, () => service.listPartials()),
      // Pages and moves (spec §6.15): created on the line below, called only once both exist.
      tree: (): TreeHooks => pages.hooks(),
    });
    const pages: PageService = new PageService(storage, model.manifest, service, {
      routes: options.routes ?? (() => new Map()),
      ...(model.urlFunctions ? { urlFunctions: model.urlFunctions } : {}),
    });
    // Media lives in <srcDir>/assets and public/ (spec §6.6.1).
    const media = () =>
      new MediaService(storage, service, {
        roots: [`${model.manifest.site.srcDir}/assets`, 'public'],
      });
    const forms = () => new FormService(storage, model.manifest, service);
    const collection = query.get('collection') ?? '';
    const known = model.manifest.collections.some((c) => c.name === collection);

    if (route === 'summary' && method === 'GET') {
      send(res, 200, await service.summary());
    } else if (route === 'entries' && method === 'GET') {
      if (!known) send(res, 404, { message: `There's no collection called "${collection}".` });
      else send(res, 200, await service.listEntries(collection));
    } else if (route === 'entry' && method === 'GET') {
      const id = query.get('id') ?? '';
      const doc = known ? await service.readEntry(collection, id) : null;
      if (doc) send(res, 200, doc);
      else send(res, 404, { message: `"${id}" wasn't found in ${collection || 'this site'}.` });
    } else if (route === 'entry' && method === 'PUT') {
      const request = (await readJson(req)) as SaveRequest;
      const result = await service.saveEntry(request);
      send(res, statusOf(result), result);
    } else if (route === 'history' && method === 'GET') {
      send(res, 200, { available: service.keepsHistory });
    } else if (route === 'history/entry' && method === 'GET') {
      const id = query.get('id') ?? '';
      const found = known
        ? await service.history(collection, id, query.get('cursor') ?? undefined)
        : null;
      if (found) send(res, 200, found);
      else send(res, 404, { message: `"${id}" wasn't found in ${collection || 'this site'}.` });
    } else if (route === 'history/removed' && method === 'GET') {
      if (!known) send(res, 404, { message: `There's no collection called "${collection}".` });
      else
        send(res, 200, await service.removedEntries(collection, query.get('cursor') ?? undefined));
    } else if (route === 'history/form' && method === 'GET') {
      const name = query.get('name') ?? '';
      const found = await forms().history(name, query.get('cursor') ?? undefined);
      if (found) send(res, 200, found);
      else send(res, 404, { message: `There's no form called "${name}".` });
    } else if (route === 'history/removed-forms' && method === 'GET') {
      send(res, 200, await forms().removed(query.get('cursor') ?? undefined));
    } else if (route === 'history/restore-form' && method === 'POST') {
      const result = await forms().restore(
        (await readJson(req)) as { name: string; commit: string },
      );
      send(res, statusOf(result), result);
    } else if (route === 'history/restore' && method === 'POST') {
      const result = await service.restoreEntry((await readJson(req)) as RestoreEntryRequest);
      send(res, statusOf(result), result);
    } else if (route === 'partials' && method === 'GET') {
      send(res, 200, await service.listPartials());
    } else if (route === 'pages' && method === 'GET') {
      send(res, 200, await pages.pages());
    } else if (route === 'scheduled' && method === 'GET') {
      send(res, 200, await service.scheduledChanges(new Date()));
    } else if (route === 'tree' && method === 'GET') {
      if (!known) send(res, 404, { message: `There's no collection called "${collection}".` });
      else send(res, 200, await pages.tree(collection));
    } else if (route === 'move' && method === 'POST') {
      const request = (await readJson(req)) as MoveRequest;
      const result =
        query.get('dryRun') === '1' ? await pages.planMove(request) : await pages.move(request);
      send(res, statusOf(result), result);
    } else if (route === 'reorder' && method === 'POST') {
      const result = await pages.reorder((await readJson(req)) as ReorderRequest);
      send(res, statusOf(result), result);
    } else if (route === 'reorder-entry' && method === 'POST') {
      const result = await service.reorderEntry((await readJson(req)) as ReorderEntryRequest);
      send(res, statusOf(result), result);
    } else if (route === 'section' && method === 'POST') {
      const request = (await readJson(req)) as { collection?: string; path?: string };
      const result = await pages.createSection(request.collection ?? '', request.path ?? '');
      send(res, statusOf(result), result);
    } else if (route === 'redirects' && method === 'GET') {
      send(res, 200, await pages.redirects());
    } else if (route === 'redirects' && method === 'PUT') {
      const result = await pages.saveRedirects((await readJson(req)) as SaveRedirectsRequest);
      send(res, statusOf(result), result);
    } else if (route === 'forms' && method === 'GET') {
      send(res, 200, await forms().list());
    } else if (route === 'form' && method === 'GET') {
      const doc = await forms().read(query.get('name') ?? '');
      if (doc) send(res, 200, doc);
      else send(res, 404, { message: 'That form wasn’t found.' });
    } else if (route === 'form' && method === 'PUT') {
      const result = await forms().save((await readJson(req)) as SaveFormRequest);
      send(res, statusOf(result), result);
    } else if (route === 'form' && method === 'DELETE') {
      const result = await forms().remove(query.get('name') ?? '', query.get('version') ?? '');
      send(res, statusOf(result), result);
    } else if (route === 'media' && method === 'GET') {
      send(res, 200, await media().list());
    } else if (route === 'media' && method === 'POST') {
      const bytes = new Uint8Array(await readBody(req));
      const result = await media().upload(
        bytes,
        query.get('name') ?? '',
        query.get('folder') ?? '',
      );
      send(res, result.ok ? 200 : 400, result);
    } else if (route === 'media' && method === 'DELETE') {
      const result = await media().remove(query.get('path') ?? '');
      send(res, statusOf(result), result);
    } else if (route === 'entry' && method === 'DELETE') {
      const result = await service.deleteEntry(
        collection,
        query.get('id') ?? '',
        query.get('version') ?? '',
      );
      send(res, statusOf(result), result);
    } else {
      send(res, 404, { message: `Unknown studio request: ${method} ${route}` });
    }
  }

  async function serveFile(
    res: ServerResponse,
    path: string,
    head: boolean,
    commit: string | null,
  ): Promise<void> {
    let normalized: string;
    try {
      normalized = normalizePath(path);
    } catch {
      send(res, 400, { message: 'That isn’t a file path in this site.' });
      return;
    }
    // Only media types, never source files, config or secrets.
    const type = MEDIA_TYPES[extensionOf(normalized)];
    // A picture an earlier version used, and that's gone since, is shown as it was then.
    const file = type
      ? ((await storage.read(normalized)) ??
        (commit === null ? null : await storage.readAt?.(normalized, commit)))
      : null;
    if (!type || !file) {
      send(res, 404, { message: `${normalized} wasn't found.` });
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Length', String(file.bytes.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // An SVG opened directly must not run its scripts on this origin.
    if (type === 'image/svg+xml') res.setHeader('Content-Security-Policy', "script-src 'none'");
    res.end(head ? undefined : file.bytes);
  }
}

/** Why a request is refused, or `null` to serve it. */
export function refusal(req: IncomingMessage, route: string): string | null {
  const host = req.headers.host ?? '';
  const hostname = host
    .replace(/:\d+$/, '')
    .replace(/^\[(.*)\]$/, '$1')
    .toLowerCase();
  const local =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '127.0.0.1' ||
    hostname === '::1';
  if (!local) return 'The Vesper studio API only answers on localhost.';

  const site = header(req, 'sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') {
    return 'Requests from other sites are refused.';
  }
  const origin = header(req, 'origin');
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      // An unparseable Origin is refused below.
    }
    if (originHost.toLowerCase() !== host.toLowerCase()) {
      return 'Requests from other origins are refused.';
    }
  }
  if (route !== 'file' && header(req, 'x-vesper') !== '1') {
    return 'Studio requests must carry the X-Vesper header.';
  }
  return null;
}

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function statusOf(result: { ok: boolean; reason?: string }): number {
  if (result.ok) return 200;
  if (result.reason === 'conflict') return 409;
  if (result.reason === 'invalid') return 422;
  return 400;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(text);
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('That request is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const text = (await readBody(req)).toString('utf8');
  return text ? (JSON.parse(text) as unknown) : {};
}

/**
 * Who is editing on this computer, for the user menu: git's `user.name`, as
 * git puts it on the commits made here. No shell; null without git or a name.
 */
export function gitUserName(root: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['config', '--get', 'user.name'],
      { cwd: root, timeout: 3000, windowsHide: true },
      (error, stdout) => {
        const name = error ? '' : stdout.trim();
        resolve(name || null);
      },
    );
  });
}
