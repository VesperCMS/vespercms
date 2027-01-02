// A fake Vesper cloud for the studio's tests (spec §6.9, §7.2 to §7.5): the
// API the studio speaks (`@vespercms/core`'s cloud protocol), with sign-in,
// DPoP-bound tokens, drafts, reviews, publishing and deploy status. It
// publishes through `GitHubStorage` to a fake GitHub over real git, as the
// real cloud publishes to GitHub with an installation token, so a publish in
// these tests is a real commit.
//
// The real cloud lives in its own private repository and runs
// `runCloudContract` against itself; this fake runs it too, so both answer
// the studio alike (DECISIONS.md, "The split").
//
// - In process: `createCloudFake({ github, manifest, site, people })` gives
//   `handle(request)` and `fetch`.
// - As a server: `serveCloudFake(fake, port)`. The app's pages are under
//   `/app` and the API under `/api`, on one port.
//
// The fake app signs in whoever `state.signedIn` names, at once, so tests
// never see a sign-in page.
//
// Scheduled publishing (spec §6.17) keeps a clock of its own, which tests
// move with `advance(ms)`; tokens and DPoP proofs keep the real time. Moving
// it runs what fell due, as the real cloud's alarm would.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import {
  RECENT_RESULTS,
  UPDATE_STEPS,
  isVersion,
  ContentService,
  FORM_EMAILS_CONFLICT,
  GitHubStorage,
  LIVE_PING,
  LIVE_PONG,
  LIVE_PROTOCOL,
  FILE_LINK_MS,
  LIVE_TICKET_MS,
  MAX_SUBMISSIONS,
  SUBMISSIONS_PAGE,
  CONFIRM_MS,
  changeAccess,
  clearDrafts,
  draftsAfter,
  reviewsAfter,
  collectionOf,
  decodeChange,
  describeAccess,
  readAddresses,
  readColor,
  discardDraft,
  draftForWire,
  emptyDraftState,
  givesMore,
  grantChoices,
  lastPublished,
  unfinishedReason,
  peopleFor,
  changedSince,
  mayRead,
  readHistory,
  readRemoved,
  readVersion,
  readAccess,
  readOverlay,
  settingsRefusal,
  publishChangeSet,
  readLiveRequest,
  readsForm,
  rebaseDraft,
  saveDraft,
  toBase64,
  verifyDpopProof,
} from '@vespercms/core';
import {
  CONFIRMATIONS_PER_ADDRESS,
  DEFAULT_FORM_SETTINGS,
  DEFAULT_RETENTION_DAYS,
  FORM_REFUSALS,
  FORM_STATUS,
  MAX_FORM_BODY,
  SPAM_RETENTION_DAYS,
  SUBMISSION_STATUS_WORDS,
  UploadError,
  attachment,
  backAddress,
  checkFormSettings,
  confirmationEmail,
  confirmationRecipient,
  filesIn,
  formEmails,
  formStorage,
  withStorage,
  formPage,
  formTitle,
  hasUploads,
  isMultipart,
  joinedBytes,
  notificationEmail,
  pageOrigin,
  readSubmission,
  receiveForm,
  routeSubmission,
  ruleSentence,
  searchText,
  searchWords,
  sentAddress,
  removedForm,
  submissionsCsv,
  submitterAddress,
  wantsJson,
  withEmails,
} from '@vespercms/core/forms';

const ACCESS_TTL = 600;
const REFRESH_IDLE = 12 * 3600;
const REFRESH_MAX = 7 * 24 * 3600;

/**
 * @param {{
 *   github: import('./github-fake.mjs').GitHubFake,
 *   manifest: import('@vespercms/core').Manifest,
 *   site: { id: string, name: string, origins: string[], root?: string, studio?: string },
 *   people: { id: string, name: string, email: string, role?: import('@vespercms/core').SiteRole, grants?: import('@vespercms/core').Grant[] | null, forms?: string[] | null, picture?: boolean }[],
 *   base?: string,
 *   preview?: string,
 * }} options
 */
export function createCloudFake(options) {
  const { github, manifest, site } = options;
  const people = options.people.map((person) => ({ ...person }));
  const base = (options.base ?? 'http://cloud.test').replace(/\/+$/, '');
  const state = {
    /** Who the fake app signs in. */
    signedIn: people[0]?.id ?? null,
    /** The API stops answering, as if the cloud were unreachable. */
    down: false,
    /** Seconds added to the clock, to expire tokens. */
    skew: 0,
    codes: new Map(),
    access: new Map(),
    refresh: new Map(),
    jtis: new Set(),
    drafts: emptyDraftState(),
    /** Each publish through the cloud, newest first: when, who and which files. */
    publishes: [],
    reviews: [],
    /** Commit SHA to what the host reported. */
    deploys: new Map(),
    /** Who's here: tickets not used yet, and each open connection by ID. */
    tickets: new Map(),
    live: new Map(),
    /** How far the site's preview is, and how many looks it takes to be ready. */
    preview: { state: 'off', looks: 2 },
    /** Emails the cloud would have sent. */
    emails: [],
    log: [],
    /** Scheduled publishing, as a site admin sets it in the dashboard, and what it has done. */
    schedule: {
      trigger: null,
      /** The host of the deploy hook that's kept, whether or not it's used. */
      hookHost: null,
      hooksSaved: 0,
      holdScheduledDrafts: false,
      publicRepository: false,
      /** Milliseconds scheduling's clock is ahead of the real one. */
      ahead: 0,
      /** Up to when the alarm has run. */
      ranTo: Date.now(),
      /** Held changes: `{ id, drafts, at, by, path, state, message? }`. */
      holds: [],
      /** What became of each time in the files, by event ID, once it came. */
      results: new Map(),
      /** Rebuilds asked of the host or the workflow, with the time each was for. */
      rebuilds: [],
    },
    /** Invitations waiting, and changes to people that wait to be confirmed in Vesper's window. */
    invites: [],
    changes: new Map(),
    /** The studio's look, as its admins saved it in Admin. */
    branding: null,
    /** Which Vesper the live site is built with, and the newer one it's offered. */
    updates: {
      version: '0.1.0-next.12',
      offered: {
        version: '0.1.0-next.13',
        releasedAt: '2026-12-30T22:50:42.207Z',
        notes: [
          'Search and forms keep working on a site with Astro’s page transitions (`<ClientRouter>`).',
          'Focal points keep working with Astro’s content security policy setting.',
        ],
      },
      can: true,
      back: null,
      run: null,
    },
    /** How the next update ends: `done`, `asks`, `stopped` or `undone`. Each look moves it on a step. */
    updateEnds: 'done',
    addresses: {
      production: site.origins[0] === undefined ? null : `${site.origins[0]}/`,
      others: site.origins.slice(1).sort(),
    },
    /** Forms (spec §6.13, §7.6): settings by form, the site's own keys, and what was kept and sent. */
    forms: {
      settings: {},
      /** Files people sent, by ID, and the links made to download them. */
      files: new Map(),
      links: new Map(),
      keys: { resend: false, akismet: false },
      /** When each key was last set, which is how the studio tells a new one. */
      keysSetAt: { resend: '', akismet: '' },
      killed: false,
      /** Newest first. */
      submissions: [],
      /** Emails sent with the site's own Resend key, oldest first. */
      sent: [],
      /** Each client address's posts in the last minute. */
      posts: new Map(),
      /** Confirmations to each address. The fake's day never ends. */
      confirmations: new Map(),
    },
  };
  const now = () => Date.now() + state.skew * 1000;
  const scheduleNow = () => Date.now() + state.schedule.ahead;
  const DAY = 24 * 3600 * 1000;
  const seconds = () => Math.floor(now() / 1000);
  /** Where review emails send people, as the real cloud's do: the studio's Changes. */
  // The site's hosted studio (Phase 4.6), as the cloud links to it once its
  // studios' domain is set, or the site's own /admin before.
  const studioAt = (hash) =>
    site.studio ? `${site.studio}/${hash}` : `${site.origins[0] ?? ''}/admin/${hash}`;
  /** An origin the studio may sign in from and call the API from: the hosted studio's, or the site's. */
  const studioOrigin = (origin) => origin === site.studio || site.origins.includes(origin);
  const changesUrl = () => studioAt('#/changes');
  const published = new GitHubStorage({
    owner: github.owner,
    repo: github.repo,
    branch: github.branch,
    root: site.root ?? '',
    token: () => github.state.token,
    apiUrl: 'http://github.fake',
    fetch: github.fetch,
    snapshotTtlMs: 0,
  });

  const cors = (request) => {
    const origin = request.headers.get('origin');
    if (!origin || !studioOrigin(origin)) return {};
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, DPoP, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    };
  };
  const json = (request, status, body) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...cors(request),
      },
    });
  const error = (request, status, code, message) => json(request, status, { error: code, message });
  const token = () => randomBytes(24).toString('base64url');
  /** Someone on the site, or given some of its forms. Anyone else may as well not exist. */
  const person = (id) => people.find((p) => p.id === id && (p.role || p.forms?.length)) ?? null;
  const memberOf = (p) => (p.role ? { role: p.role, grants: p.grants ?? null } : { role: 'forms' });
  /** Whose submissions they may read: a site admin's are every form's (`FormsAccess`). */
  const formsOf = (p) => (p.role === 'admin' ? 'all' : p.forms?.length ? p.forms : undefined);
  const by = (p) => ({ id: p.id, name: p.name });
  const seen = (jti) => state.jtis.has(jti) || (state.jtis.add(jti), false);

  function issue(p, jkt, family, startedAt) {
    const access = token();
    const refresh = token();
    state.access.set(access, { person: p.id, jkt, family, expires: seconds() + ACCESS_TTL });
    state.refresh.set(refresh, {
      person: p.id,
      jkt,
      family,
      startedAt,
      lastUsed: seconds(),
      used: false,
    });
    return {
      access_token: access,
      token_type: 'DPoP',
      expires_in: ACCESS_TTL,
      refresh_token: refresh,
      user: {
        id: p.id,
        name: p.name,
        email: p.email,
        ...(p.picture ? { avatar: `${base}/api/avatars/${p.id}.svg` } : {}),
      },
      site: { id: site.id, name: site.name },
      member: memberOf(p),
      ...(formsOf(p) ? { forms: formsOf(p) } : {}),
    };
  }

  /** The app's sign-in: checks the site, the address and membership, then back with a code. */
  function authorize(request, url) {
    const redirect = url.searchParams.get('redirect_uri') ?? '';
    const back = (params) => {
      const query = new URLSearchParams({ ...params, state: url.searchParams.get('state') ?? '' });
      return new Response(null, {
        status: 302,
        headers: { Location: `${redirect}#/callback?${query.toString()}` },
      });
    };
    let origin;
    try {
      origin = new URL(redirect).origin;
    } catch {
      origin = null;
    }
    if (url.searchParams.get('site') !== site.id || !origin || !studioOrigin(origin)) {
      return new Response('This site can’t sign in here.', { status: 400 });
    }
    const challenge = url.searchParams.get('code_challenge') ?? '';
    if (
      url.searchParams.get('code_challenge_method') !== 'S256' ||
      !/^[\w-]{43,128}$/.test(challenge)
    ) {
      return back({ error: 'invalid_request' });
    }
    const p = person(state.signedIn);
    if (!p) return back({ error: 'access_denied' });
    const code = token();
    state.codes.set(code, { person: p.id, challenge, redirect, expires: seconds() + 60 });
    return back({ code });
  }

  async function exchange(request) {
    const body = await request.json().catch(() => null);
    const proof = await verifyDpopProof(request.headers.get('dpop'), {
      method: request.method,
      url: request.url,
      now: now(),
      seen,
    });
    if (!proof.ok) return error(request, 400, 'invalid_dpop_proof', proof.message);
    if (!body || body.site !== site.id) {
      return error(request, 400, 'invalid_request', 'This sign-in is for another site.');
    }
    if (body.grant_type === 'authorization_code') {
      const waiting = state.codes.get(body.code);
      state.codes.delete(body.code);
      const challenge = createHash('sha256')
        .update(String(body.code_verifier ?? ''))
        .digest('base64url');
      if (
        !waiting ||
        waiting.expires < seconds() ||
        waiting.redirect !== body.redirect_uri ||
        waiting.challenge !== challenge
      ) {
        return error(request, 400, 'invalid_grant', 'This sign-in didn’t work. Try again.');
      }
      const p = person(waiting.person);
      if (!p) return error(request, 400, 'invalid_grant', 'This sign-in didn’t work. Try again.');
      return json(request, 200, issue(p, proof.jkt, token(), seconds()));
    }
    if (body.grant_type === 'refresh_token') {
      const held = state.refresh.get(body.refresh_token);
      const lapsed =
        !held ||
        held.jkt !== proof.jkt ||
        seconds() - held.lastUsed > REFRESH_IDLE ||
        seconds() - held.startedAt > REFRESH_MAX;
      if (held?.used) {
        // A rotated token used again: someone copied it, so the whole sign-in ends.
        for (const [key, value] of state.refresh) {
          if (value.family === held.family) state.refresh.delete(key);
        }
      }
      if (lapsed || held.used) {
        return error(
          request,
          400,
          'invalid_grant',
          'Your Vesper sign-in has ended. Sign in again.',
        );
      }
      held.used = true;
      const p = person(held.person);
      if (!p) return error(request, 400, 'invalid_grant', 'Your Vesper sign-in has ended.');
      return json(request, 200, issue(p, proof.jkt, held.family, held.startedAt));
    }
    return error(request, 400, 'invalid_request', 'Unknown grant type.');
  }

  async function signOutOf(request) {
    const body = await request.json().catch(() => null);
    const held = body ? state.refresh.get(body.refresh_token) : undefined;
    if (held) {
      for (const [key, value] of state.refresh) {
        if (value.family === held.family) state.refresh.delete(key);
      }
      for (const [key, value] of state.access) {
        if (value.family === held.family) state.access.delete(key);
      }
      sayWhoIsHere();
    }
    return json(request, 200, { ok: true });
  }

  /** The signed-in person behind a request, with the token and proof checked. */
  async function authenticate(request) {
    const match = /^DPoP (.+)$/.exec(request.headers.get('authorization') ?? '');
    const held = match ? state.access.get(match[1]) : undefined;
    if (!match || !held || held.expires < seconds()) {
      return {
        response: error(
          request,
          401,
          'invalid_token',
          'Your Vesper sign-in has expired. Sign in again.',
        ),
      };
    }
    const proof = await verifyDpopProof(request.headers.get('dpop'), {
      method: request.method,
      url: request.url,
      accessToken: match[1],
      now: now(),
      seen,
    });
    if (!proof.ok || proof.jkt !== held.jkt) {
      return {
        response: error(
          request,
          401,
          'invalid_dpop_proof',
          proof.ok ? 'This token belongs to another browser.' : proof.message,
        ),
      };
    }
    // Membership is read now, never from the token (spec §7.2).
    const p = person(held.person);
    if (!p) return { response: error(request, 403, 'forbidden', 'You’re no longer on this site.') };
    return { person: p, member: memberOf(p), family: held.family };
  }

  /** Closes the connections of anyone who left the site or signed out, before anything is said. */
  function connections() {
    for (const [id, one] of state.live) {
      const signedIn = [...state.refresh.values()].some((held) => held.family === one.family);
      if (person(one.user.id) && signedIn) continue;
      state.live.delete(id);
      one.socket.close(4401, 'Signed out');
    }
    return [...state.live.values()];
  }
  function sayWhoIsHere() {
    const all = connections();
    for (const one of all) {
      one.socket.send(JSON.stringify({ type: 'people', people: peopleFor(one.id, all) }));
    }
  }
  /** Drafts or reviews changed: every open studio is told. */
  function sayChanged() {
    const message = JSON.stringify({ type: 'changed', version: String(state.drafts.version) });
    for (const one of connections()) one.socket.send(message);
  }

  /**
   * Lets a WebSocket in on its ticket, or answers null. `socket` is the
   * cloud's end, `{ send, close }`; what comes back takes what the studio
   * says, and hears when it's gone.
   */
  function openLive({ path, protocols, origin }, socket) {
    const [protocol, ticket] = protocols;
    const held = state.tickets.get(ticket);
    state.tickets.delete(ticket);
    if (path !== `/api/sites/${site.id}/live` || protocol !== LIVE_PROTOCOL) return null;
    if (!held || held.expires < Date.now() || !origin || !studioOrigin(origin)) return null;
    const p = person(held.person);
    if (!p) return null;
    const one = {
      id: token(),
      user: {
        id: p.id,
        name: p.name,
        ...(p.picture ? { avatar: `${base}/api/avatars/${p.id}.svg` } : {}),
      },
      family: held.family,
      place: null,
      socket,
    };
    state.live.set(one.id, one);
    sayWhoIsHere();
    return {
      message: (text) => {
        if (text === LIVE_PING) return socket.send(LIVE_PONG);
        const said = readLiveRequest(text);
        if (!said || !state.live.has(one.id)) return;
        if (said.type === 'here') one.place = said.place;
        sayWhoIsHere();
      },
      closed: () => {
        if (state.live.delete(one.id)) sayWhoIsHere();
      },
    };
  }

  /** A WebSocket to the fake without a server, as `runCloudContract` and the studio's tests open one. */
  async function connect(url, protocols, origin) {
    const listeners = { message: [], close: [] };
    let open = true;
    const later = (kind, value) =>
      queueMicrotask(() => listeners[kind].forEach((listener) => listener(value)));
    const end = (kind) => {
      if (!open) return;
      open = false;
      later('close');
      if (kind === 'studio') theirs?.closed();
    };
    const early = [];
    let ready = false;
    const theirs = openLive(
      { path: new URL(url).pathname, protocols, origin },
      {
        send: (text) => (ready ? later('message', text) : early.push(text)),
        close: () => end('cloud'),
      },
    );
    if (!theirs) return null;
    // What was said as it opened waits for a listener, as a browser's does.
    setTimeout(() => {
      ready = true;
      early.forEach((text) => later('message', text));
    }, 0);
    return {
      send: (text) => queueMicrotask(() => open && theirs.message(text)),
      close: () => end('studio'),
      onMessage: (listener) => listeners.message.push(listener),
      onClose: (listener) => listeners.close.push(listener),
    };
  }

  const draftById = (id) => state.drafts.drafts.find((d) => d.id === id);
  const draftChanges = (draft) =>
    draft.files.map((file) =>
      file.op === 'delete'
        ? { op: 'delete', path: file.path, expectedVersion: file.base }
        : { op: 'put', path: file.path, bytes: new Uint8Array(), expectedVersion: file.base },
    );
  const mayEdit = (member, draft) => changeAccess(member, manifest, draftChanges(draft));
  const mayPublish = (member, draft) => {
    const access = mayEdit(member, draft);
    return access.ok && access.publish;
  };

  /** What was published, newest first, as the real cloud's record has it. */
  const notePublished = (who, changeSet) => {
    state.publishes.unshift({
      at: new Date().toISOString(),
      by: who,
      paths: changeSet.changes.map((change) => change.path),
    });
  };

  /** The hold a draft waits in, if any. */
  const holdOf = (id) =>
    state.schedule.holds.find((hold) => hold.state === 'held' && hold.drafts.includes(id));
  /** A draft as the API sends it, saying when it's held until. */
  const wireDraft = (draft) => {
    const hold = holdOf(draft.id);
    return { ...draftForWire(draft), ...(hold ? { held: { at: hold.at, event: hold.id } } : {}) };
  };
  /** Drafts published or discarded leave their holds; a hold left with none is gone. */
  const unhold = (ids) => {
    for (const hold of state.schedule.holds) {
      if (hold.state === 'held') hold.drafts = hold.drafts.filter((id) => !ids.includes(id));
    }
    state.schedule.holds = state.schedule.holds.filter(
      (hold) => hold.state !== 'held' || hold.drafts.length > 0,
    );
  };
  /** After a save or a rebase: reviews and holds follow the drafts they name. */
  const follow = (gone, into) => {
    if (gone.length === 0) return;
    for (const hold of state.schedule.holds) {
      if (hold.state === 'held') hold.drafts = draftsAfter(hold.drafts, gone, into);
    }
    // Two schedules' drafts became one: it waits for the later, so nothing goes out early.
    const both = state.schedule.holds
      .filter((hold) => hold.state === 'held' && into !== null && hold.drafts.includes(into))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    for (const hold of both.slice(1)) hold.drafts = hold.drafts.filter((id) => id !== into);
    unhold([]);
    state.reviews = reviewsAfter(state.reviews, state.drafts, gone, into);
  };
  const holdEvent = (hold) => ({
    id: hold.id,
    at: hold.at,
    change: 'publish',
    path: hold.path,
    state: hold.state,
    held: { drafts: [...hold.drafts], by: hold.by },
    ...(hold.message ? { message: hold.message } : {}),
  });
  const fileEventId = (change) => `${change.change}:${change.path}:${change.at}`;
  /** Times still to come in the published files, read with core as the build reads them. */
  const fileChanges = (after) =>
    new ContentService(published, manifest).scheduledChanges(new Date(after));

  /** What `GET /schedule` lists: held changes always, times in the files when there's a trigger. */
  async function scheduleEvents() {
    const at = scheduleNow();
    const events = [];
    if (state.schedule.trigger) {
      for (const change of await fileChanges(at)) {
        events.push({
          id: fileEventId(change),
          at: change.at,
          change: change.change,
          path: change.path,
          state: 'waiting',
        });
      }
      for (const [id, result] of state.schedule.results) {
        if (at - Date.parse(result.at) < DAY) events.push({ id, ...result });
      }
    }
    for (const hold of state.schedule.holds) {
      if (hold.state === 'held' || at - Date.parse(hold.at) < DAY) events.push(holdEvent(hold));
    }
    return events.sort(
      (a, b) => Date.parse(a.at) - Date.parse(b.at) || a.path.localeCompare(b.path),
    );
  }

  /** What became of the last changes whose time came, latest first. */
  const recentResults = () =>
    [
      ...[...state.schedule.results].map(([id, result]) => ({ id, ...result })),
      ...state.schedule.holds
        .filter((hold) => hold.state !== 'held')
        .map((hold) => {
          const { held: _held, ...event } = holdEvent(hold);
          return event;
        }),
    ]
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, RECENT_RESULTS);

  /** Publishes a held change as Publish would, by whoever held it, or says why it can't. */
  async function publishHeld(hold) {
    const fail = (message) => {
      hold.state = 'failed';
      hold.message = message;
      const scheduler = person(hold.by.id);
      if (scheduler) {
        state.emails.push({
          to: scheduler.email,
          subject: 'A scheduled change wasn’t published',
          url: studioAt('#/scheduled'),
        });
      }
      state.drafts.version += 1;
      return false;
    };
    const scheduler = person(hold.by.id);
    const drafts = hold.drafts.map(draftById);
    if (drafts.some((d) => !d)) return fail('Some of its changes were discarded.');
    const unfinished = unfinishedReason(drafts);
    if (unfinished) return fail(unfinished);
    if (!scheduler || drafts.some((d) => !mayPublish(memberOf(scheduler), d))) {
      return fail(`${hold.by.name} can no longer publish these changes, so they wait as a draft.`);
    }
    const changeSet = publishChangeSet(state.drafts, hold.drafts, {
      by: by(scheduler),
      noReplyDomain: 'users.noreply.vesper.test',
    });
    const result = await published.commit(changeSet);
    if (!result.ok) {
      return fail(
        'The page changed on the site after it was scheduled, so it wasn’t published. It waits as a draft: open it to compare and publish.',
      );
    }
    clearDrafts(state.drafts, hold.drafts);
    notePublished(by(scheduler), changeSet);
    state.reviews = reviewsAfter(state.reviews, state.drafts);
    state.deploys.set(result.version, { state: 'building' });
    hold.state = 'started';
    return true;
  }

  /**
   * The alarm: everything due since it last ran. Held changes are published
   * first; then each instant gets one rebuild, unless a publish at that
   * instant already starts the host's build.
   */
  async function fire() {
    const to = scheduleNow();
    const from = state.schedule.ranTo;
    state.schedule.ranTo = to;
    const instants = new Map();
    for (const hold of state.schedule.holds) {
      if (hold.state !== 'held' || Date.parse(hold.at) > to) continue;
      const committed = await publishHeld(hold);
      instants.set(hold.at, (instants.get(hold.at) ?? false) || committed);
    }
    if (state.schedule.trigger) {
      for (const change of await fileChanges(from)) {
        if (Date.parse(change.at) > to) continue;
        state.schedule.results.set(fileEventId(change), {
          at: change.at,
          change: change.change,
          path: change.path,
          state: 'started',
        });
        if (!instants.has(change.at)) instants.set(change.at, false);
      }
    }
    for (const [at, built] of [...instants].sort(([a], [b]) => Date.parse(a) - Date.parse(b))) {
      if (built || !state.schedule.trigger) continue;
      state.schedule.rebuilds.push({ at, via: state.schedule.trigger });
      if (state.schedule.trigger === 'dispatch') {
        await github.handle(
          new Request(`http://github.fake/repos/${github.owner}/${github.repo}/dispatches`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${github.state.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ event_type: 'vesper-rebuild', client_payload: { at } }),
          }),
        );
      }
    }
  }

  async function readBlob(version) {
    for (const draft of state.drafts.drafts) {
      if (draft.bytes[version]) return draft.bytes[version];
    }
    const response = await github.handle(
      new Request(`http://github.fake/repos/${github.owner}/${github.repo}/git/blobs/${version}`, {
        headers: {
          Authorization: `Bearer ${github.state.token}`,
          Accept: 'application/vnd.github.raw',
        },
      }),
    );
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  }

  /** When a submission goes by itself: spam after 30 days, the rest after the form's retention, or never. */
  const expiresAt = (submission) => {
    const settings = state.forms.settings[submission.form] ?? DEFAULT_FORM_SETTINGS;
    const days =
      submission.status === 'spam'
        ? SPAM_RETENTION_DAYS
        : (settings.retentionDays ?? DEFAULT_RETENTION_DAYS);
    return days === 0
      ? null
      : new Date(Date.parse(submission.createdAt) + days * DAY).toISOString();
  };
  /** Where the dashboard hands out a file, to someone signed in: what a spreadsheet links to. */
  const fileAddress = (form, submission, file) =>
    `${base}/app/sites/${site.id}/forms/${form}/${submission}/files/${file}`;
  /** Which emails a form has now: other settings don't count, and none set is null. */
  const emailsVersion = (settings) => {
    const say = JSON.stringify(formEmails(settings));
    return say === JSON.stringify(formEmails(DEFAULT_FORM_SETTINGS))
      ? null
      : createHash('sha256').update(say).digest('hex').slice(0, 24);
  };
  const formPaused = (name) => state.forms.killed || state.forms.settings[name]?.paused === true;

  /** The site's submissions, for people with access to its forms, read again on every request. */
  async function submissionsRequest(request, url, rest, p) {
    const method = request.method;
    const access = formsOf(p);
    const refused = () =>
      error(request, 403, 'forbidden', 'You don’t have access to this. Ask a site admin.');
    if (!access) return refused();
    const kept = state.forms.submissions;
    const asked = manifest.forms ?? [];
    const gone = [...new Set(kept.map((one) => one.form))].filter(
      (name) => !asked.some((form) => form.name === name),
    );
    const all = [...asked, ...gone.map(removedForm)];
    const count = (name, status) =>
      kept.filter((one) => one.form === name && (!status || one.status === status)).length;
    if (rest === '/forms' && method === 'GET') {
      return json(request, 200, {
        forms: all
          .filter((form) => readsForm(access, form.name))
          .map((form) => ({
            name: form.name,
            title: formTitle(form),
            total: count(form.name),
            new: count(form.name, 'new'),
            paused: formPaused(form.name),
            ...(gone.includes(form.name) ? { removed: true } : {}),
          })),
      });
    }
    const [name = '', last, ...more] = rest
      .slice('/forms/'.length)
      .split('/')
      .map(decodeURIComponent);
    if (more.length > 0 && !(more[0] === 'files' && more.length === 2))
      return error(request, 404, 'not_found', 'Not found.');
    if (!readsForm(access, name)) return refused();
    const form = all.find((one) => one.name === name);
    const settled = last === 'settings' || last === 'storage' || last === 'pause';
    if (!form || (settled && gone.includes(name)))
      return error(request, 404, 'not_found', 'This site has no such form.');
    if (settled && p.role !== 'admin') return refused();
    const current = state.forms.settings[name] ?? DEFAULT_FORM_SETTINGS;
    if (last === 'storage') {
      if (method === 'POST') {
        const body = await request.json().catch(() => null);
        const next = withStorage(current, {
          retentionDays: body?.retentionDays,
          akismet: body?.akismet !== false,
        });
        if (!next)
          return error(
            request,
            400,
            'invalid_request',
            'Choose how long to keep them from the list.',
          );
        state.forms.settings[name] = next;
      }
      return json(request, 200, {
        ...formStorage(state.forms.settings[name] ?? DEFAULT_FORM_SETTINGS),
        spamKey: state.forms.keys.akismet,
      });
    }
    if (last === 'pause' && method === 'POST') {
      const body = await request.json().catch(() => null);
      if (typeof body?.paused !== 'boolean')
        return error(request, 400, 'invalid_request', 'Say whether to pause it.');
      state.forms.settings[name] = { ...current, paused: body.paused };
      return json(request, 200, { paused: formPaused(name) });
    }
    if (last === 'settings') {
      const version = emailsVersion(current);
      if (method === 'GET')
        return json(request, 200, {
          form,
          emails: formEmails(current),
          version,
          sendsFrom: state.forms.keys.resend ? 'forms@example.edu' : null,
        });
      const body = await request.json().catch(() => null);
      if (!body?.emails) return error(request, 400, 'invalid_request', 'There’s nothing to save.');
      if ((body.version ?? null) !== version)
        return json(request, 200, {
          ok: false,
          reason: 'conflict',
          problems: [FORM_EMAILS_CONFLICT],
        });
      const checked = checkFormSettings(withEmails(current, body.emails), form);
      if (!checked.ok)
        return json(request, 200, { ok: false, reason: 'invalid', problems: checked.problems });
      state.forms.settings[name] = { ...checked.settings, paused: current.paused };
      return json(request, 200, {
        ok: true,
        emails: formEmails(checked.settings),
        version: emailsVersion(checked.settings),
      });
    }
    const wire = ({
      id,
      form,
      values,
      status,
      spam,
      createdAt,
      handledBy,
      handledAt,
      expiresAt,
    }) => ({
      ...{ id, form, values, status, spam, createdAt, handledBy, handledAt, expiresAt },
    });
    const query = url.searchParams;
    const status = query.get('status');
    if (status !== null && !(status in SUBMISSION_STATUS_WORDS))
      return error(request, 400, 'invalid_request', 'There’s no such status.');
    const words = searchWords(query.get('search') ?? '');
    const matching = () =>
      kept.filter(
        (one) =>
          one.form === name &&
          (status === null || one.status === status) &&
          words.every((word) => searchText(one.values).includes(word)),
      );
    if (last === undefined && method === 'GET') {
      const found = matching();
      const offset = Math.max(0, Number(query.get('offset')) || 0);
      const limit = Math.min(Number(query.get('limit')) || SUBMISSIONS_PAGE, SUBMISSIONS_PAGE);
      return json(request, 200, {
        form,
        paused: formPaused(name),
        items: found.slice(offset, offset + limit).map(wire),
        total: found.length,
        counts: {
          new: count(name, 'new'),
          handled: count(name, 'handled'),
          spam: count(name, 'spam'),
        },
      });
    }
    if (last === 'export' && method === 'GET') {
      const found = matching();
      return json(request, 200, {
        csv: submissionsCsv(form, found, (row, file) => fileAddress(name, row.id, file.id)),
        count: found.length,
      });
    }
    if ((last === 'mark' || last === 'delete') && method === 'POST') {
      const body = await request.json().catch(() => null);
      const ids = Array.isArray(body?.ids) ? body.ids : [];
      if (ids.length === 0 || ids.length > MAX_SUBMISSIONS)
        return error(request, 400, 'invalid_request', 'Choose some submissions first.');
      const chosen = kept.filter((one) => one.form === name && ids.includes(one.id));
      if (last === 'delete') {
        state.forms.submissions = kept.filter((one) => !chosen.includes(one));
        for (const file of chosen.flatMap((one) => filesIn(one.values)))
          state.forms.files.delete(file.id);
      } else {
        if (!(body.status in SUBMISSION_STATUS_WORDS))
          return error(request, 400, 'invalid_request', 'There’s no such status.');
        for (const one of chosen) {
          one.status = body.status;
          one.handledBy = body.status === 'handled' ? by(p) : null;
          one.handledAt = body.status === 'handled' ? new Date(now()).toISOString() : null;
          one.expiresAt = expiresAt(one);
        }
      }
      return json(request, 200, { ids: chosen.map((one) => one.id) });
    }
    const one = kept.find((each) => each.form === name && each.id === last);
    if (!one || method !== 'GET')
      return error(request, 404, 'not_found', 'This submission is gone.');
    if (more.length > 0) {
      if (!filesIn(one.values).some((file) => file.id === more[1]))
        return error(request, 404, 'not_found', 'This file is gone.');
      const link = token();
      state.forms.links.set(link, { file: more[1], until: now() + FILE_LINK_MS });
      return json(request, 200, { url: `${base}/api/files/${link}` });
    }
    const rules = state.forms.settings[name]?.rules ?? [];
    return json(request, 200, {
      form,
      submission: wire(one),
      deliveries: one.deliveries,
      rules: one.fired.map((id) => {
        const rule = rules.find((each) => each.id === id);
        return rule ? ruleSentence(rule, form) : 'A rule that has since been removed.';
      }),
    });
  }

  // People ------------------------------------------------------------------------

  const accessOf = (p) => ({
    role: p.role ?? 'forms',
    grants: p.role === 'editor' || p.role === 'contributor' ? (p.grants ?? null) : null,
    forms: p.role !== 'admin' && p.forms?.length ? p.forms : null,
  });
  /** Ends someone's sign-ins, as a change to their access does. */
  const endSignIns = (id) => {
    for (const held of [state.access, state.refresh])
      for (const [key, value] of held) if (value.person === id) held.delete(key);
  };
  const setAccess = (id, access) => {
    const p = people.find((one) => one.id === id);
    if (!p) return;
    delete p.role;
    if (access.role !== 'forms') p.role = access.role;
    p.grants = access.grants;
    p.forms = access.forms;
    endSignIns(id);
  };
  /** Keeps a change until the person who asked confirms it. Only their last one waits. */
  const askToConfirm = (p, change) => {
    for (const one of state.changes.values())
      if (one.by === p.id && one.state === 'waiting') one.state = 'cancelled';
    const id = `chg_${token()}`;
    state.changes.set(id, { ...change, by: p.id, state: 'waiting', until: now() + CONFIRM_MS });
    return { ok: true, confirm: { id, url: `${base}/app/sites/${site.id}/confirm/${id}` } };
  };
  const stateOf = (change) =>
    change.state === 'waiting' && change.until <= now() ? 'expired' : change.state;

  /** `/sites/{site}/people…`: for its admins alone. */
  async function peopleRequest(request, rest, p) {
    const method = request.method;
    const invalid = (message) => error(request, 400, 'invalid_request', message);
    if (p.role !== 'admin')
      return error(request, 403, 'forbidden', 'Only a site admin can see and change people here.');
    const parts = rest.split('/').slice(2).map(decodeURIComponent);
    if (parts.length === 0 && method === 'GET') {
      return json(request, 200, {
        people: people
          .filter((one) => one.role || one.forms?.length)
          .map((one) => ({
            id: one.id,
            name: one.name,
            email: one.email,
            access: accessOf(one),
            ...(one.id === p.id ? { you: true } : {}),
          })),
        accountAdmins: [],
        invites: state.invites,
        choices: grantChoices(manifest, await published.list()),
        forms: (manifest.forms ?? []).map((form) => ({ name: form.name, title: formTitle(form) })),
      });
    }
    if (parts.length === 0 && method === 'POST') {
      const body = await request.json().catch(() => null);
      const email = String(body?.email ?? '')
        .trim()
        .toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return invalid('Enter an email address, like name@example.edu.');
      const read = readAccess(body?.access);
      if (!read.ok) return invalid(read.message);
      return json(request, 200, askToConfirm(p, { kind: 'invite', email, access: read.access }));
    }
    if (parts[0] === 'invites' && method === 'DELETE') {
      const at = state.invites.findIndex((one) => one.id === parts[1]);
      if (at === -1) return error(request, 404, 'not_found', 'This invitation is gone.');
      state.invites.splice(at, 1);
      return json(request, 200, { ok: true });
    }
    if (parts[0] === 'changes') {
      const change = state.changes.get(parts[1]);
      if (!change || change.by !== p.id)
        return error(request, 404, 'not_found', 'This change is gone.');
      if (method === 'DELETE' && stateOf(change) === 'waiting') change.state = 'cancelled';
      return json(request, 200, { state: stateOf(change) });
    }
    const them = person(parts[0]);
    if (!them || parts.length !== 1)
      return error(request, 404, 'not_found', 'They aren’t on this site.');
    if (them.id === p.id) return invalid('You can’t change your own access. Ask another admin.');
    if (method === 'DELETE') {
      people.splice(people.indexOf(them), 1);
      endSignIns(them.id);
      return json(request, 200, { ok: true });
    }
    if (method !== 'PUT') return error(request, 404, 'not_found', 'Not found.');
    const read = readAccess((await request.json().catch(() => null))?.access);
    if (!read.ok) return invalid(read.message);
    if (givesMore(accessOf(them), read.access))
      return json(
        request,
        200,
        askToConfirm(p, { kind: 'access', person: them.id, access: read.access }),
      );
    setAccess(them.id, read.access);
    return json(request, 200, { ok: true });
  }

  const appPage = (status, title, body) =>
    new Response(
      `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><main><h1>${title}</h1>${body}</main></html>`,
      { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );

  /** An update, a step further at each look, to the end a test chose. */
  function stepUpdate() {
    const { updates, updateEnds: ends } = state;
    const { run } = updates;
    if (run?.state !== 'running') return;
    const at = UPDATE_STEPS.indexOf(run.step);
    if (run.step === 'after' && ends === 'stopped') {
      run.state = 'stopped';
      run.message = `The site doesn’t build with Vesper ${run.to} yet. The live site is as it was, and you can keep editing and publishing.`;
      run.said = 'This version needs Astro 8, and the site is on Astro 7.4.';
    } else if (run.step === 'compare') {
      const changed = [
        { page: '/ask/', before: 'Your email address (required)', after: 'Your email address' },
        { page: '/old/', before: 'An old page', after: null },
      ];
      run.report =
        ends === 'asks'
          ? { pages: 33, same: 31, changes: 2, changed }
          : { pages: 33, same: 33, changes: 0, changed: [] };
      if (ends === 'asks') run.state = 'asks';
      else run.step = 'publish';
    } else if (run.step === 'live') {
      run.state = ends === 'undone' ? 'undone' : 'done';
      if (ends === 'undone') {
        run.message = 'The site’s host couldn’t build it, though Vesper’s copy could.';
        run.url = 'https://host.example/builds/1';
      } else {
        updates.back = run.from;
        updates.version = run.to;
        if (updates.offered?.version === run.to) updates.offered = null;
      }
    } else run.step = UPDATE_STEPS[at + 1];
  }

  /** `/settings/updates…`: null when the request is none of these. */
  async function updatesRequest(request, rest, p, input) {
    const { updates } = state;
    const what = `${request.method} ${rest}`;
    const answer = () => json(request, 200, updates);
    const conflict = (message) => error(request, 409, 'invalid_request', message);
    if (what === 'GET /settings/updates') {
      stepUpdate();
      return answer();
    }
    if (what === 'POST /settings/updates') {
      const to = String((await input())?.to ?? '');
      if (!isVersion(to)) return error(request, 400, 'invalid_request', 'That isn’t a version.');
      if (updates.run?.state === 'running') return answer();
      if (to !== updates.offered?.version && to !== updates.back)
        return conflict('That version isn’t offered to this site.');
      updates.run = {
        from: updates.version,
        to,
        startedAt: new Date().toISOString(),
        by: p.name,
        state: 'running',
        step: 'copy',
        report: null,
        message: null,
        said: null,
        url: null,
      };
      return answer();
    }
    if (what === 'POST /settings/updates/answer') {
      if (updates.run?.state !== 'asks') return conflict('No update is waiting for an answer.');
      if ((await input())?.publish === true) {
        Object.assign(updates.run, { state: 'running', step: 'publish' });
        state.updateEnds = 'done';
      } else updates.run = null;
      return answer();
    }
    return null;
  }

  /** `/sites/{site}/settings…`: for its admins alone. */
  async function settingsRequest(request, rest, p) {
    const method = request.method;
    const invalid = (message) => error(request, 400, 'invalid_request', message);
    if (p.role !== 'admin')
      return error(request, 403, 'forbidden', 'Only a site admin can see and change its settings.');
    const { schedule, forms } = state;
    const saved = () => json(request, 200, { ok: true });
    const input = () => request.json().catch(() => null);
    if (rest === '/settings' && method === 'GET') {
      const app = `${base}/app/sites/${site.id}`;
      const key = (at) => ({ setBy: 'Ada Admin', setAt: at || new Date(0).toISOString() });
      return json(request, 200, {
        people: {
          count: people.filter((one) => one.role || one.forms?.length).length,
          invited: state.invites.length,
        },
        keys: {
          email: forms.keys.resend
            ? { from: 'forms@example.edu', name: site.name, ...key(forms.keysSetAt.resend) }
            : null,
          spam: forms.keys.akismet ? key(forms.keysSetAt.akismet) : null,
          failed: null,
        },
        branding: state.branding,
        addresses: { ...state.addresses, studio: site.studio ?? null },
        schedule: {
          trigger: schedule.trigger,
          holdScheduledDrafts: schedule.holdScheduledDrafts,
          hookHost: schedule.hookHost,
          hookMark: schedule.hookHost === null ? null : `mark-${String(schedule.hooksSaved)}`,
          recent: recentResults(),
        },
        repository: {
          owner: github.owner,
          repo: github.repo,
          branch: github.branch,
          root: site.root ?? '',
          warning: null,
        },
        updates: state.updates,
        windows: {
          email: `${app}/keys/email`,
          spam: `${app}/keys/spam`,
          hook: `${app}/deploy-hook`,
          repository: `${app}#repository`,
        },
      });
    }
    if (rest === '/settings/branding' && method === 'DELETE') {
      state.branding = null;
      return saved();
    }
    const updated = await updatesRequest(request, rest, p, input);
    if (updated) return updated;
    if (method !== 'PUT') return error(request, 404, 'not_found', 'Not found.');
    const body = await input();
    if (rest === '/settings/branding') {
      const brand = readColor(String(body?.brand ?? ''));
      const dark = body?.dark ? readColor(String(body.dark)) : null;
      if (!brand || (body?.dark && !dark))
        return invalid('That isn’t a color code. One looks like #1a5fb4.');
      let icon = body.icon === null ? null : (state.branding?.icon ?? null);
      if (body.icon) {
        const data = String(body.icon.data);
        // A PNG's first bytes: the real cloud takes JPEG and WebP too.
        if (!data.startsWith('iVBORw0KGgo')) return invalid('Use a PNG, JPEG or WebP picture.');
        icon = { src: `data:image/png;base64,${data}`, light: body.icon.light ?? null };
      }
      state.branding = {
        brand,
        dark,
        backgrounds: ['tint', 'sand'].includes(body.backgrounds) ? body.backgrounds : 'plain',
        bar: body.bar === 'brand' ? 'brand' : 'plain',
        icon,
      };
      return saved();
    }
    if (rest === '/settings/schedule') {
      const trigger = body?.trigger ?? null;
      if (![null, 'hook', 'dispatch'].includes(trigger))
        return invalid('Choose what happens at a scheduled time.');
      if (trigger === 'hook' && schedule.hookHost === null)
        return invalid('Add the host’s deploy hook first.');
      schedule.trigger = trigger;
      schedule.holdScheduledDrafts = body?.holdScheduledDrafts === true;
      return saved();
    }
    if (rest === '/settings/addresses') {
      const read = readAddresses(body?.production, body?.others);
      if (!read.ok) return invalid(read.message);
      if (JSON.stringify(read.addresses) === JSON.stringify(state.addresses)) return saved();
      return json(request, 200, askToConfirm(p, { kind: 'addresses', addresses: read.addresses }));
    }
    return error(request, 404, 'not_found', 'Not found.');
  }

  /** Vesper's windows for what's never typed in a studio: the keys and the deploy hook. */
  async function secretPage(request, which) {
    const titles = { email: 'Email key', spam: 'Spam key', hook: 'Deploy hook' };
    const title = titles[which];
    if (person(state.signedIn)?.role !== 'admin') return appPage(404, 'Not found', '');
    if (request.method === 'POST') {
      const value = new URLSearchParams(await request.text()).get('value') ?? '';
      if (which === 'hook') {
        state.schedule.hookHost = new URL(value).host;
        state.schedule.trigger = 'hook';
        state.schedule.hooksSaved++;
      } else {
        const key = which === 'email' ? 'resend' : 'akismet';
        state.forms.keys[key] = true;
        state.forms.keysSetAt[key] = new Date().toISOString();
      }
      return appPage(200, 'Done', '');
    }
    return appPage(
      200,
      title,
      `<form method="post"><label for="value">${title}</label><input id="value" name="value"><button>Save</button></form>`,
    );
  }

  /** Vesper's window for a change that gives access: the app's page, plainly drawn. */
  async function confirmPage(request, id) {
    const change = state.changes.get(id);
    const page = appPage;
    if (!change || change.by !== state.signedIn) return page(404, 'There’s nothing to confirm', '');
    if (request.method === 'POST' && stateOf(change) === 'waiting') {
      const form = new URLSearchParams(await request.text());
      if (form.get('action') !== 'confirm') change.state = 'cancelled';
      else {
        change.state = 'done';
        if (change.kind === 'access') setAccess(change.person, change.access);
        else if (change.kind === 'addresses') {
          const { production, others } = change.addresses;
          state.addresses = change.addresses;
          site.origins.splice(
            0,
            site.origins.length,
            ...(production === null ? [] : [new URL(production).origin]),
            ...others,
          );
        } else {
          state.invites.push({
            id: `inv_${token()}`,
            email: change.email,
            access: change.access,
            expiresAt: new Date(now() + 7 * DAY).toISOString(),
          });
          state.emails.push({ to: change.email, subject: `Join ${site.name}`, url: `${base}/app` });
        }
      }
      return page(200, change.state === 'done' ? 'Done' : 'Cancelled', '');
    }
    if (stateOf(change) !== 'waiting') return page(410, 'There’s nothing to confirm', '');
    if (change.kind === 'addresses') {
      const { production, others } = change.addresses;
      return page(
        200,
        `Change the addresses of ${site.name}?`,
        `<p>Live site: ${production ?? 'None'}</p><p>Others: ${others.join(', ') || 'None'}</p>` +
          '<form method="post"><button name="action" value="confirm">Change addresses</button>' +
          '<button name="action" value="cancel">Cancel</button></form>',
      );
    }
    const words = describeAccess(change.access, manifest);
    const them = change.kind === 'invite' ? change.email : person(change.person)?.name;
    return page(
      200,
      change.kind === 'invite' ? `Invite ${them}?` : `Give ${them} more access?`,
      `<p>Role: ${words.role}</p><p>Can change: ${words.change.join('; ')}</p>` +
        `<form method="post"><button name="action" value="confirm">${change.kind === 'invite' ? 'Send invitation' : 'Give access'}</button>` +
        `<button name="action" value="cancel">Cancel</button></form>`,
    );
  }

  async function siteRequest(request, url, rest) {
    const who = await authenticate(request);
    if (who.response) return who.response;
    const { person: p, member } = who;
    const method = request.method;
    let found;

    if (rest === '/forms' || rest.startsWith('/forms/'))
      return submissionsRequest(request, url, rest, p);
    // Someone who only handles forms has nothing past them.
    if (member.role === 'forms')
      return error(
        request,
        403,
        'forbidden',
        'You can handle this site’s forms, and nothing else.',
      );

    if (rest === '/people' || rest.startsWith('/people/')) return peopleRequest(request, rest, p);
    if (rest === '/settings' || rest.startsWith('/settings/'))
      return settingsRequest(request, rest, p);
    if (rest === '/live' && method === 'POST') {
      const ticket = token();
      state.tickets.set(ticket, {
        person: p.id,
        family: who.family,
        expires: Date.now() + LIVE_TICKET_MS,
      });
      return json(request, 200, { ticket });
    }
    if (rest === '/tree' && method === 'GET') {
      const [head, entries] = await Promise.all([published.head(), published.list()]);
      return json(request, 200, {
        commit: head.version,
        entries: entries.filter((entry) => mayRead(member, manifest, entry.path)),
      });
    }
    if (rest === '/blobs' && method === 'POST') {
      const body = await request.json();
      const blobs = {};
      const hidden = new Set();
      for (const { path, version } of member.role === 'admin' ? [] : await published.list()) {
        if (!mayRead(member, manifest, path)) hidden.add(version);
      }
      for (const version of (body.versions ?? []).slice(0, 100)) {
        if (hidden.has(version)) continue;
        const bytes = await readBlob(version);
        if (bytes) blobs[version] = toBase64(bytes);
      }
      return json(request, 200, { blobs });
    }
    const reader = { storage: published, member, manifest };
    if (rest === '/history' && method === 'GET') {
      const page = await readHistory(reader, url.searchParams);
      return page ? json(request, 200, page) : error(request, 404, 'not_found', 'Not found.');
    }
    if ((found = /^\/history\/([0-9a-f]{40})$/.exec(rest)) && method === 'GET') {
      const version = await readVersion(reader, found[1], url.searchParams);
      return version ? json(request, 200, version) : error(request, 404, 'not_found', 'Not found.');
    }
    if (rest === '/removed' && method === 'GET') {
      return json(request, 200, await readRemoved(reader, url.searchParams));
    }
    if (rest === '/drafts' && method === 'GET') {
      return json(request, 200, {
        version: String(state.drafts.version),
        drafts: state.drafts.drafts.map(wireDraft),
      });
    }
    if (rest === '/drafts' && method === 'PUT') {
      const body = await request.json();
      const changes = body.changes.map(decodeChange);
      const access = changeAccess(member, manifest, changes);
      if (!access.ok) {
        return json(request, 403, {
          ok: false,
          reason: 'forbidden',
          path: access.path,
          message: access.message,
        });
      }
      const settings = await settingsRefusal(member, changes, (path) =>
        readOverlay(state.drafts, published, path),
      );
      if (settings) return json(request, 403, { ok: false, reason: 'forbidden', ...settings });
      const saved = await saveDraft(
        state.drafts,
        published,
        {
          changes,
          message: body.message,
          ...(body.unfinished ? { unfinished: body.unfinished } : {}),
        },
        by(p),
      );
      if (!saved.ok) return json(request, saved.reason === 'conflict' ? 409 : 400, saved);
      follow(saved.gone, saved.draft?.id ?? null);
      return json(request, 200, {
        ok: true,
        version: String(state.drafts.version),
        draft: saved.draft ? wireDraft(saved.draft) : null,
      });
    }
    if ((found = /^\/drafts\/([\w-]+)$/.exec(rest)) && method === 'DELETE') {
      const draft = draftById(found[1]);
      if (!draft) return error(request, 404, 'not_found', 'That draft is gone.');
      const access = mayEdit(member, draft);
      if (!access.ok) return error(request, 403, 'forbidden', access.message);
      discardDraft(state.drafts, draft.id);
      unhold([draft.id]);
      state.reviews = reviewsAfter(state.reviews, state.drafts);
      return json(request, 200, { ok: true, version: String(state.drafts.version) });
    }
    if ((found = /^\/drafts\/([\w-]+)\/rebase$/.exec(rest)) && method === 'POST') {
      const draft = draftById(found[1]);
      if (!draft) return error(request, 404, 'not_found', 'That draft is gone.');
      const access = mayEdit(member, draft);
      if (!access.ok) return error(request, 403, 'forbidden', access.message);
      const body = await request.json();
      await rebaseDraft(state.drafts, published, draft.id, body.paths ?? []);
      if (!draftById(draft.id)) follow([draft.id], null);
      return json(request, 200, { ok: true, version: String(state.drafts.version) });
    }
    if (rest === '/publish' && method === 'POST') {
      const body = await request.json();
      const ids = body.drafts ?? [];
      const drafts = ids.map(draftById);
      if (ids.length === 0 || drafts.some((d) => !d)) {
        return error(
          request,
          404,
          'not_found',
          'Some of these changes are gone. Reload to see what’s left.',
        );
      }
      for (const draft of drafts) {
        const access = mayEdit(member, draft);
        if (!access.ok || !access.publish) {
          return json(request, 403, {
            ok: false,
            reason: 'forbidden',
            message: access.ok ? 'Publishing these changes needs an approver.' : access.message,
          });
        }
      }
      const changed = changedSince(drafts, body.seen);
      if (changed) return json(request, 409, { ok: false, reason: 'changed', message: changed });
      const unfinished = unfinishedReason(drafts);
      if (unfinished)
        return json(request, 422, { ok: false, reason: 'rejected', message: unfinished });
      const changeSet = publishChangeSet(state.drafts, ids, {
        by: by(p),
        noReplyDomain: 'users.noreply.vesper.test',
      });
      const result = await published.commit(changeSet);
      if (!result.ok) return json(request, result.reason === 'conflict' ? 409 : 422, result);
      clearDrafts(state.drafts, ids);
      notePublished(by(p), changeSet);
      unhold(ids);
      state.reviews = reviewsAfter(state.reviews, state.drafts);
      state.deploys.set(result.version, { state: 'building' });
      return json(request, 200, { ok: true, commit: result.version });
    }
    if (rest === '/published' && method === 'GET') {
      return json(request, 200, { files: lastPublished(state.publishes) });
    }
    // A copy of the site that's already running, at `options.preview`, said to
    // be starting for as many looks as `state.preview` has left.
    if (rest === '/preview' && options.preview) {
      const { preview } = state;
      const enter = `${options.preview}/_vesper/enter?ticket=${crypto.randomUUID()}`;
      if (method === 'GET' && preview.state === 'starting' && preview.looks-- <= 0)
        preview.state = 'ready';
      if (method === 'POST' && preview.state === 'off') preview.state = 'starting';
      const way = method === 'POST' ? { enter } : {};
      const answers = {
        off: { state: 'off' },
        starting: {
          state: 'starting',
          step: 'installing',
          ...(way.enter ? { published: { origin: options.preview, enter } } : {}),
        },
        ready: { state: 'ready', origin: options.preview, ...way },
      };
      return json(request, 200, answers[preview.state]);
    }
    if (rest === '/schedule' && method === 'GET') {
      return json(request, 200, {
        trigger: state.schedule.trigger,
        holdScheduledDrafts: state.schedule.holdScheduledDrafts,
        publicRepository: state.schedule.publicRepository,
        events: await scheduleEvents(),
      });
    }
    if (rest === '/schedule' && method === 'POST') {
      const body = await request.json();
      const ids = Array.isArray(body.drafts) ? body.drafts : [];
      const drafts = ids.map(draftById);
      if (!state.schedule.holdScheduledDrafts) {
        return json(request, 400, {
          ok: false,
          reason: 'rejected',
          message:
            'This site publishes scheduled changes at once. A site admin can have Vesper keep them until their time, under Admin.',
        });
      }
      if (ids.length === 0 || drafts.some((d) => !d)) {
        return error(request, 404, 'not_found', 'Some of these changes are gone.');
      }
      for (const draft of drafts) {
        const access = mayEdit(member, draft);
        if (!access.ok || !access.publish) {
          return json(request, 403, {
            ok: false,
            reason: 'forbidden',
            message: access.ok ? 'Scheduling these changes needs an approver.' : access.message,
          });
        }
      }
      const at = Date.parse(String(body.at ?? ''));
      if (Number.isNaN(at) || at <= scheduleNow()) {
        return json(request, 400, {
          ok: false,
          reason: 'rejected',
          message: 'That time has passed. Choose a later one.',
        });
      }
      const changed = changedSince(drafts, body.seen);
      if (changed) return json(request, 409, { ok: false, reason: 'changed', message: changed });
      const unfinished = unfinishedReason(drafts);
      if (unfinished)
        return json(request, 400, { ok: false, reason: 'rejected', message: unfinished });
      // Holding drafts again moves them: a reschedule.
      unhold(ids);
      const entry =
        drafts
          .flatMap((d) => d.files.map((f) => f.path))
          .find((path) => collectionOf(manifest, path)?.collection.presentation?.schedule) ??
        drafts[0].files[0]?.path ??
        '';
      const hold = {
        id: `h_${token().slice(0, 12)}`,
        drafts: [...ids],
        at: new Date(at).toISOString(),
        by: by(p),
        path: entry,
        state: 'held',
      };
      state.schedule.holds.push(hold);
      state.drafts.version += 1;
      return json(request, 200, {
        ok: true,
        version: String(state.drafts.version),
        event: holdEvent(hold),
      });
    }
    if ((found = /^\/schedule\/([\w-]+)$/.exec(rest)) && method === 'DELETE') {
      const hold = state.schedule.holds.find((h) => h.id === found[1] && h.state === 'held');
      if (!hold) return error(request, 404, 'not_found', 'That change isn’t waiting any more.');
      for (const draft of hold.drafts.map(draftById).filter(Boolean)) {
        if (!mayPublish(member, draft)) {
          return error(request, 403, 'forbidden', 'Only an approver can change this schedule.');
        }
      }
      state.schedule.holds = state.schedule.holds.filter((h) => h !== hold);
      state.drafts.version += 1;
      return json(request, 200, { ok: true, version: String(state.drafts.version) });
    }
    if (rest === '/reviews' && method === 'GET') {
      return json(request, 200, { reviews: state.reviews });
    }
    if (rest === '/reviews' && method === 'POST') {
      const body = await request.json();
      const drafts = (body.drafts ?? []).map(draftById);
      if (drafts.length === 0 || drafts.some((d) => !d)) {
        return error(request, 404, 'not_found', 'Some of these changes are gone.');
      }
      for (const draft of drafts) {
        const access = mayEdit(member, draft);
        if (!access.ok) return error(request, 403, 'forbidden', access.message);
      }
      const unfinished = unfinishedReason(drafts);
      if (unfinished) return error(request, 400, 'invalid_request', unfinished);
      const review = {
        id: `r_${token().slice(0, 12)}`,
        drafts: drafts.map((d) => d.id),
        requestedBy: by(p),
        requestedAt: new Date(now()).toISOString(),
        state: 'open',
        comments: body.note
          ? [{ by: by(p), at: new Date(now()).toISOString(), body: body.note }]
          : [],
      };
      state.reviews.push(review);
      for (const draft of drafts) draft.review = review.id;
      // Asked about again, a draft leaves the review it was in.
      state.reviews = reviewsAfter(state.reviews, state.drafts);
      state.drafts.version += 1;
      for (const approver of people) {
        const canPublish = drafts.every((d) => {
          const access = mayEdit(memberOf(approver), d);
          return access.ok && access.publish;
        });
        if (canPublish && approver.id !== p.id) {
          state.emails.push({
            to: approver.email,
            subject: `${p.name} asked you to review changes`,
            url: changesUrl(),
          });
        }
      }
      return json(request, 200, review);
    }
    if ((found = /^\/reviews\/([\w-]+)$/.exec(rest)) && method === 'POST') {
      const review = state.reviews.find((r) => r.id === found[1]);
      if (!review) return error(request, 404, 'not_found', 'That review is gone.');
      const body = await request.json();
      const approver = review.drafts.every((id) => {
        const draft = draftById(id);
        const access = draft ? mayEdit(member, draft) : { ok: false };
        return access.ok && access.publish;
      });
      if (!approver)
        return error(request, 403, 'forbidden', 'Only an approver can answer this review.');
      review.comments.push({
        by: by(p),
        at: new Date(now()).toISOString(),
        body: String(body.body ?? ''),
      });
      state.drafts.version += 1;
      if (body.action === 'request-changes') {
        review.state = 'changes-requested';
        const requester = person(review.requestedBy.id);
        if (requester) {
          state.emails.push({
            to: requester.email,
            subject: `${p.name} asked for changes`,
            url: changesUrl(),
          });
        }
      }
      return json(request, 200, review);
    }
    if (rest === '/status' && method === 'GET') {
      const commit = url.searchParams.get('commit') ?? '';
      return json(request, 200, state.deploys.get(commit) ?? { state: 'unknown' });
    }
    return error(request, 404, 'not_found', 'Not found.');
  }

  /** A person's picture, as the cloud serves one: no token, cached for good. */
  function pictureOf(id) {
    const p = person(id);
    if (!p?.picture) return new Response('Not found.', { status: 404 });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#226b63"/><circle cx="32" cy="26" r="12" fill="#f3ede7"/><rect x="14" y="42" width="36" height="22" rx="11" fill="#f3ede7"/></svg>`;
    return new Response(svg, {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  /** A file by its signed link: always a download, never a page of the cloud's. */
  function fileOf(link) {
    const made = state.forms.links.get(link);
    const file = made && made.until > now() ? state.forms.files.get(made.file) : null;
    if (!file) return new Response('This link has expired.', { status: 404 });
    return new Response(file.bytes, {
      status: 200,
      headers: {
        'Content-Type': file.type,
        'Content-Disposition': attachment(file.name),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  }

  /** A post's answers and files, or why it's refused. Files are kept in memory, by ID. */
  async function receive(request, form) {
    const type = request.headers.get('content-type');
    if (!isMultipart(type) || !hasUploads(form)) {
      const body = new Uint8Array(await request.arrayBuffer());
      if (body.byteLength > MAX_FORM_BODY) return 'too-large';
      return { fields: new URLSearchParams(new TextDecoder().decode(body)), files: {} };
    }
    const stored = [];
    try {
      return await receiveForm(
        request.body,
        type,
        () => Promise.resolve(form),
        ({ name, type: kind }) => {
          const id = `file_${token()}`;
          const pieces = [];
          stored.push(id);
          return Promise.resolve({
            id,
            write: (bytes) => {
              pieces.push(bytes.slice());
              return Promise.resolve();
            },
            close: () => {
              state.forms.files.set(id, { name, type: kind, bytes: joinedBytes(pieces) });
              return Promise.resolve();
            },
            abort: () => Promise.resolve(),
          });
        },
      );
    } catch (error) {
      for (const id of stored) state.forms.files.delete(id);
      if (error instanceof UploadError)
        return error.reason === 'too-large' ? 'too-large' : 'unavailable';
      throw error;
    }
  }

  /**
   * `POST /forms/{project}/{form}` and `GET /forms/{project}/config`
   * (spec §7.6), in the real cloud's order: the site, the origin, the body's
   * size, the kill switch and the pause, the client's address, then the
   * honeypot, the answers, Akismet (a stand-in that calls
   * `akismet-guaranteed-spam` spam, as Akismet does), routing and emails.
   */
  async function formRequest(request, project, name) {
    const forms = state.forms;
    const refuse = (error) =>
      json(request, FORM_STATUS[error], { ok: false, error, message: FORM_REFUSALS[error] });
    if (project !== site.id) return refuse('not-found');
    const paused = () => (manifest.forms ?? []).map((form) => form.name).filter(formPaused);
    if (name === 'config' && request.method === 'GET')
      return json(request, 200, { paused: paused() });
    const form = (manifest.forms ?? []).find((one) => one.name === name);
    if (!form || request.method !== 'POST') return refuse('not-found');
    // A post comes from one of the site's pages, or from the cloud's own page
    // that drew the form again, which carries the site's page whole.
    const from = request.headers.get('origin');
    if (!from) return refuse('refused');
    const own = from === new URL(request.url).origin;
    if (!own && !site.origins.includes(from)) return refuse('refused');
    if (paused().includes(name)) return refuse('paused');
    const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const recent = (forms.posts.get(address) ?? []).filter((at) => at > Date.now() - 60_000);
    if (recent.length >= 10) return refuse('limited');
    forms.posts.set(address, [...recent, Date.now()]);

    const received = await receive(request, form);
    if (typeof received === 'string') return refuse(received);
    const read = readSubmission(form, received.fields, { files: received.files });
    // Only the files of a submission that's kept stay.
    const taken =
      read.issues.length > 0 || read.honeypot ? [] : filesIn(read.values).map((one) => one.id);
    for (const { id } of Object.values(received.files).flat())
      if (id !== undefined && !taken.includes(id)) forms.files.delete(id);
    const origin = own ? (pageOrigin(read.page, site.origins) ?? site.origins[0] ?? from) : from;
    const asJson = wantsJson(request.headers.get('accept'));
    const done = () =>
      asJson
        ? json(request, 200, { ok: true })
        : new Response(null, {
            status: 303,
            headers: { Location: sentAddress(read.page, origin, name), ...cors(request) },
          });
    if (read.honeypot) return done();
    if (read.issues.length > 0) {
      if (asJson) {
        return json(request, FORM_STATUS.invalid, {
          ok: false,
          error: 'invalid',
          message: FORM_REFUSALS.invalid,
          issues: read.issues,
        });
      }
      return new Response(
        formPage(form, {
          action: new URL(request.url).href,
          back: backAddress(read.page, origin),
          page: backAddress(read.page, origin),
          ...(read.manifest === null ? {} : { manifest: read.manifest }),
          values: read.values,
          issues: read.issues,
        }),
        { status: FORM_STATUS.invalid, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      );
    }
    const settings = forms.settings[name] ?? DEFAULT_FORM_SETTINGS;
    const spam =
      forms.keys.akismet && settings.akismet !== false
        ? JSON.stringify(read.values).includes('akismet-guaranteed-spam')
          ? 'spam'
          : 'ham'
        : 'off';
    const route = routeSubmission(settings, read.values, form);
    const status = spam === 'spam' || route.spam ? 'spam' : 'new';
    const submission = {
      id: `sub_${token()}`,
      form: name,
      values: read.values,
      status,
      spam,
      fired: route.fired,
      createdAt: new Date(now()).toISOString(),
      handledBy: null,
      handledAt: null,
      expiresAt: null,
      deliveries: [],
    };
    submission.expiresAt = expiresAt(submission);
    forms.submissions.unshift(submission);
    /** Sends an email with the site's key, and keeps that it went. */
    const send = (email) => {
      forms.sent.push(email);
      submission.deliveries.push({ kind: email.kind, to: email.to, status: 'sent' });
    };
    if (status === 'spam' || !forms.keys.resend) return done();
    const recipient = confirmationRecipient(form, settings);
    const submitter = submitterAddress(form, read.values, recipient);
    for (const to of route.notify) {
      send({
        kind: 'notification',
        to,
        ...(submitter ? { replyTo: submitter } : {}),
        ...notificationEmail(form, 'Example College', read.values),
      });
    }
    // D20, amended: only through the site's own key, never for spam or what
    // Akismet couldn't check, and 3 a day to one address.
    const to = recipient ? submitter : null;
    const sentTo = to ? (forms.confirmations.get(to.toLowerCase()) ?? 0) : 0;
    if (to && route.confirmation && spam !== 'unchecked' && sentTo < CONFIRMATIONS_PER_ADDRESS) {
      forms.confirmations.set(to.toLowerCase(), sentTo + 1);
      send({
        kind: 'confirmation',
        to,
        ...(settings.replyTo ? { replyTo: settings.replyTo } : {}),
        ...confirmationEmail(form, 'Example College', settings, route.confirmation, read.values),
      });
    }
    return done();
  }

  async function handle(request) {
    const url = new URL(request.url);
    state.log.push(`${request.method} ${url.pathname}${url.search}`);
    const path = url.pathname;
    if (path === '/app/authorize' && request.method === 'GET') return authorize(request, url);
    const confirm = /^\/app\/sites\/([\w-]+)\/confirm\/([\w-]+)$/.exec(path);
    if (confirm && confirm[1] === site.id) return confirmPage(request, confirm[2]);
    const secret = { 'keys/email': 'email', 'keys/spam': 'spam', 'deploy-hook': 'hook' }[
      path.startsWith(`/app/sites/${site.id}/`) ? path.slice(`/app/sites/${site.id}/`.length) : ''
    ];
    if (secret) return secretPage(request, secret);
    if (!path.startsWith('/api/')) return new Response('Not found.', { status: 404 });
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(request) });
    }
    const rest = path.slice('/api'.length);
    const form = /^\/forms\/([\w-]+)\/([\w-]+)$/.exec(rest);
    if (form) return formRequest(request, form[1], form[2]);
    if (rest === '/token' && request.method === 'POST') return exchange(request);
    if (rest === '/sign-out' && request.method === 'POST') return signOutOf(request);
    const link = /^\/files\/([\w-]+)$/.exec(rest);
    if (link && request.method === 'GET') return fileOf(link[1]);
    const avatar = /^\/avatars\/([\w-]+)\.svg$/.exec(rest);
    if (avatar && request.method === 'GET') return pictureOf(avatar[1]);
    const match = /^\/sites\/([\w-]+)(\/.*)$/.exec(rest);
    if (!match || match[1] !== site.id)
      return error(request, 404, 'not_found', 'There’s no such site.');
    const before = state.drafts.version;
    const response = await siteRequest(request, url, match[2]);
    if (state.drafts.version !== before) sayChanged();
    return response;
  }

  return {
    state,
    people,
    site,
    settings: { project: site.id, app: `${base}/app`, api: `${base}/api` },
    published,
    handle,
    fetch: (input, init) => handle(input instanceof Request ? input : new Request(input, init)),
    openLive,
    connect,
    /** Takes someone off the site, as a site admin would in the dashboard. */
    remove: (id) => {
      const at = people.findIndex((p) => p.id === id);
      if (at !== -1) people.splice(at, 1);
    },
    /** What the host reports for a commit, as GitHub's statuses would tell the cloud. */
    setDeploy: (commit, status) => state.deploys.set(commit, status),
    /** Changes someone's role or grants, as a site admin would in the dashboard. */
    setMember: (id, member) => {
      const p = person(id);
      if (p) Object.assign(p, member);
    },
    /** Scheduled publishing's settings, as a site admin sets them in the dashboard. */
    setSchedule: (settings) => {
      for (const key of ['trigger', 'holdScheduledDrafts', 'publicRepository']) {
        if (key in settings) state.schedule[key] = settings[key];
      }
      if (settings.trigger === 'hook') state.schedule.hookHost ??= 'hooks.example';
    },
    /** The `repository_dispatch` events the fake GitHub received. */
    dispatches: () => github.state.dispatches,
    /** The site's forms, as a site admin and the operator set them (`runCloudContract`'s `FormsFixture`). */
    forms: {
      configure: async (form, settings) => {
        state.forms.settings[form] = settings;
      },
      keys: async (keys) => {
        state.forms.keys = { ...keys };
      },
      kill: async (on) => {
        state.forms.killed = on;
      },
      files: async () => state.forms.files.size,
      keep: async (submission) => {
        state.forms.submissions.unshift({
          ...{ handledBy: null, handledAt: null, expiresAt: null, deliveries: [] },
          ...submission,
        });
      },
      submissions: async (form) => state.forms.submissions.filter((one) => one.form === form),
      sent: async () => [...state.forms.sent],
      access: async (id, forms) => {
        const p = people.find((one) => one.id === id || one.id === `u_${id}`);
        if (p) p.forms = forms;
      },
    },
    /** Moves scheduling's clock on by `ms` and runs what fell due, as the alarm would. */
    advance: async (ms) => {
      state.schedule.ahead += ms;
      const before = state.drafts.version;
      await fire();
      if (state.drafts.version !== before) sayChanged();
    },
  };
}

/**
 * Serves a fake cloud over HTTP. While `state.down`, every connection is
 * dropped. With `control`, the end-to-end tests drive it at `/__test/…`,
 * which answers even while it's down:
 * - `POST /__test/sign-in-as` `{ id }`: who the app signs in next;
 * - `POST /__test/down` `{ down }`;
 * - `POST /__test/preview` `{ state, looks }`: how far the preview is (off, starting or ready), and how many looks until it's ready;
 * - `POST /__test/deploy` `{ commit, state, url? }`: what the host reports;
 * - `POST /__test/schedule` `{ trigger?, holdScheduledDrafts?, publicRepository? }`;
 * - `POST /__test/advance` `{ ms }`: scheduling's clock moves on, and what fell due runs;
 * - `POST /__test/forms` `{ form?, settings?, keys?, kill?, reset?, submissions? }`: a form's settings, the site's keys, the kill switch, `reset` to clear the rate limits, and submissions in place of any kept;
 * - `GET /__test/state`: drafts, reviews, emails, held changes, rebuilds, and forms' submissions and sent emails.
 *
 * Every request carries the client's address as `cf-connecting-ip`, set
 * here as Cloudflare sets it, so a post's own header can't claim another.
 */
export function serveCloudFake(fake, port, host = '127.0.0.1', options = {}) {
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    if (options.control && req.url?.startsWith('/__test/')) {
      const input = body ? JSON.parse(body.toString('utf8')) : {};
      const answer = (value) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(value));
      };
      if (req.url === '/__test/sign-in-as') {
        fake.state.signedIn = input.id ?? null;
        return answer({ ok: true });
      }
      if (req.url === '/__test/down') {
        fake.state.down = input.down === true;
        if (fake.state.down) for (const one of fake.state.live.values()) one.socket.close(1012);
        return answer({ ok: true });
      }
      if (req.url === '/__test/preview') {
        fake.state.preview = { state: input.state, looks: input.looks ?? 2 };
        return answer({ ok: true });
      }
      if (req.url === '/__test/deploy') {
        fake.setDeploy(input.commit, {
          state: input.state,
          ...(input.url ? { url: input.url } : {}),
        });
        return answer({ ok: true });
      }
      if (req.url === '/__test/schedule') {
        fake.setSchedule(input);
        return answer({ ok: true });
      }
      if (req.url === '/__test/advance') {
        await fake.advance(Number(input.ms) || 0);
        return answer({ ok: true });
      }
      if (req.url === '/__test/forms') {
        if (input.form && input.settings) await fake.forms.configure(input.form, input.settings);
        if (input.keys) await fake.forms.keys(input.keys);
        if (typeof input.kill === 'boolean') await fake.forms.kill(input.kill);
        // Every e2e post comes from 127.0.0.1, so each test starts with a clean count.
        if (input.reset === true) {
          fake.state.forms.posts.clear();
          fake.state.forms.confirmations.clear();
        }
        // Submissions as if sent before, newest first, whatever their time and wherever they went.
        if (Array.isArray(input.submissions)) {
          fake.state.forms.submissions = input.submissions.map((one, i) => ({
            id: `sub_seed_${String(i)}`,
            status: 'new',
            spam: 'off',
            fired: [],
            createdAt: new Date().toISOString(),
            handledBy: null,
            handledAt: null,
            expiresAt: null,
            deliveries: [],
            ...one,
          }));
        }
        return answer({ ok: true });
      }
      if (req.url === '/__test/state') {
        return answer({
          drafts: fake.state.drafts.drafts.map((d) => ({
            id: d.id,
            summary: d.summary,
            files: d.files.map((f) => f.path),
            review: d.review ?? null,
          })),
          reviews: fake.state.reviews,
          emails: fake.state.emails,
          holds: fake.state.schedule.holds,
          rebuilds: fake.state.schedule.rebuilds,
          dispatches: fake.dispatches(),
          forms: { submissions: fake.state.forms.submissions, sent: fake.state.forms.sent },
        });
      }
      res.statusCode = 404;
      return answer({ ok: false });
    }
    if (fake.state.down) {
      req.socket.destroy();
      return;
    }
    const request = new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers: [
        ...Object.entries(req.headers).flatMap(([key, value]) =>
          key === 'cf-connecting-ip'
            ? []
            : Array.isArray(value)
              ? value.map((v) => [key, v])
              : value === undefined
                ? []
                : [[key, value]],
        ),
        ['cf-connecting-ip', req.socket.remoteAddress ?? 'unknown'],
      ],
      ...(body && req.method !== 'GET' && req.method !== 'HEAD' ? { body } : {}),
    });
    try {
      const response = await fake.handle(request);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (thrown) {
      res.statusCode = 500;
      res.end(String(thrown));
    }
  });
  // Never close an idle connection: git runs synchronously here, so a keep-alive
  // timer could fire late, as a test's request arrived on that connection, and
  // reset it (the studio's checks for new drafts made that happen).
  server.keepAliveTimeout = 0;
  const sockets = new WebSocketServer({ noServer: true, handleProtocols: () => LIVE_PROTOCOL });
  server.on('upgrade', (req, stream, head) => {
    const protocols = (req.headers['sec-websocket-protocol'] ?? '').split(',').map((p) => p.trim());
    let ws = null;
    const theirs = fake.state.down
      ? null
      : fake.openLive(
          { path: req.url ?? '', protocols, origin: req.headers.origin ?? null },
          {
            // What's said as it opens is sent once it has.
            send: (text) => (ws ? ws.send(text) : setImmediate(() => ws?.send(text))),
            close: (code, reason) => ws?.close(code, reason),
          },
        );
    if (!theirs) {
      stream.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    sockets.handleUpgrade(req, stream, head, (opened) => {
      ws = opened;
      ws.on('message', (data) => theirs.message(data.toString()));
      ws.on('close', () => theirs.closed());
    });
  });
  return new Promise((resolve) => server.listen(port, host, () => resolve(server)));
}
