import {
  CloudError,
  changeAccess,
  collectionOf,
  editsAnything,
  encodeChange,
  fileAccess,
  fromBase64,
  wholeSite,
  type CloudClient,
  type CloudUser,
  type CommitTrailers,
  type DeployStatus,
  type Draft,
  type FormsAccess,
  type HoldResponse,
  type Manifest,
  type Member,
  type PublishResponse,
  type SeenDrafts,
  draftContents,
  type Review,
  type ScheduleResponse,
} from '@vespercms/core';
import { ApiError, type StudioApi } from '../app/api.ts';
import { createBrowserApi } from '../app/browser-api.ts';
import { entriesChanged } from '../app/entries-changed.ts';
import { keyValueStore } from '../app/idb.ts';
import { checkForUpdate, isLoadError, noteLoadError } from '../app/update.ts';
import { LivePeople, type OpenLiveSocket } from './live.ts';
import type { CloudSettings } from './session.ts';
import { CloudStorage } from './storage.ts';
import { SitePeople } from './site-people.ts';
import { SettingsStore } from './site-settings.ts';
import { SubmissionsStore } from './submissions.ts';

/*
 * The studio connected to the cloud (spec §6.9): its back end, the drafts
 * and reviews screens subscribe to, and what the signed-in member may do.
 * Screens find it on the studio as `cloud`; when it's absent, every cloud
 * feature is absent too, never disabled (spec §6.9).
 */

export type CloudConnection = {
  user: CloudUser;
  member: Member;
  siteName: string;
  sitesUrl: string;
  /** The person's own page there. */
  accountUrl: string;
  client: CloudClient;
  storage: CloudStorage;
  drafts: DraftsStore;
  /** Who else is here, and where. */
  live: LivePeople;
  /** What people sent with the forms this person may handle; absent when they handle none. */
  submissions?: SubmissionsStore;
  /** Who's on the site; absent for anyone but its admins. */
  people?: SitePeople;
  /** The site's settings; absent for anyone but its admins. */
  settings?: SettingsStore;
  /** What the member may do to a file. */
  access: (path: string) => { edit: boolean; publish: boolean };
  /** What the member may do with a whole draft: the API refuses the same (spec §7.5). */
  draftAccess: (draft: Draft) => { edit: boolean; publish: boolean };
  /** True when the member's grants cover the whole site (the redirects, settings outside collections). */
  wholeSite: boolean;
  /** True when the member may change anything at all. */
  editsAnything: boolean;
};

export type DraftsSnapshot = {
  drafts: readonly Draft[];
  reviews: readonly Review[];
  version: string;
  /** The reviews have been read, and not the drafts alone: a review that isn't here is over. */
  complete?: true;
  /**
   * How the site publishes on schedule, and where each change stands (spec
   * §6.17). Absent on a site with no scheduled collection, or until read.
   */
  schedule?: ScheduleResponse;
};

/** Drafts and reviews as screens see them, kept current after every change. */
export class DraftsStore {
  private snapshot: DraftsSnapshot = { drafts: [], reviews: [], version: '' };
  private readonly listeners = new Set<() => void>();
  private readonly client: CloudClient;
  private readonly storage: CloudStorage;
  private readonly scheduled: boolean;
  private readonly manifest: Manifest | undefined;

  /** `scheduled`: the site has a scheduled collection, so the schedule is read with the drafts. */
  constructor(
    client: CloudClient,
    storage: CloudStorage,
    scheduled = false,
    /** Which collection a changed file is in, for the lists to read again. */
    manifest?: Manifest,
  ) {
    this.manifest = manifest;
    this.client = client;
    this.storage = storage;
    this.scheduled = scheduled;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = (): DraftsSnapshot => this.snapshot;

  /** Called by the storage whenever the drafts change. */
  setDrafts(drafts: readonly Draft[], version: string): void {
    this.snapshot = { ...this.snapshot, drafts, version };
    this.emit();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /** Asks the cloud for the drafts and reviews again, and the schedule where the site has one. */
  async refresh(): Promise<void> {
    this.storage.invalidate();
    const [{ drafts, version }, { reviews }, schedule] = await Promise.all([
      this.storage.drafts(),
      this.client.reviews(),
      // The schedule only adds words; without it, scheduling works as in GitHub mode.
      this.scheduled
        ? this.client.schedule().catch(() => this.snapshot.schedule)
        : Promise.resolve(undefined),
    ]);
    this.snapshot = {
      drafts,
      reviews,
      version,
      complete: true,
      ...(schedule ? { schedule } : {}),
    };
    this.emit();
  }

  /**
   * After something the cloud has already done. Reading the drafts again can
   * fail when that didn't, and must not make a publish look refused; the next
   * check, within a minute, reads them.
   */
  private async refreshAfter(): Promise<void> {
    await this.refresh().catch(() => undefined);
  }

  /**
   * Asks again for what others have done, and has the lists read the
   * collections it touched: someone's new title shows in them too.
   */
  async check(): Promise<void> {
    const before = versionsOf(this.snapshot.drafts);
    await this.refresh();
    const after = versionsOf(this.snapshot.drafts);
    if (!this.manifest) return;
    const touched = new Set<string>();
    for (const path of new Set([...before.keys(), ...after.keys()])) {
      if (before.get(path) === after.get(path)) continue;
      const name = collectionOf(this.manifest, path)?.collection.name;
      if (name !== undefined) touched.add(name);
    }
    for (const name of touched) entriesChanged(name);
  }

  /** The draft holding a file, if one does. */
  draftOf(path: string): Draft | undefined {
    return this.snapshot.drafts.find((d) => d.files.some((f) => f.path === path));
  }

  /** What each draft holds as this studio last read it, for a publish to be checked against. */
  contents(): SeenDrafts {
    return Object.fromEntries(this.snapshot.drafts.map((d) => [d.id, draftContents(d)]));
  }

  /** Publishes drafts as they were in `seen`: what this studio last showed, unless a screen kept its own. */
  async publish(ids: readonly string[], seen = this.contents()): Promise<PublishResponse> {
    const result = await this.client.publish(ids, seenOf(ids, seen));
    await this.refreshAfter();
    return result;
  }

  async discard(id: string): Promise<void> {
    await this.client.discardDraft(id);
    await this.refreshAfter();
  }

  async keepMine(id: string, paths: readonly string[]): Promise<void> {
    await this.client.rebaseDraft(id, paths);
    await this.refreshAfter();
  }

  async requestReview(ids: readonly string[], note: string): Promise<Review> {
    const review = await this.client.requestReview({ drafts: [...ids], ...(note ? { note } : {}) });
    await this.refreshAfter();
    return review;
  }

  async answer(id: string, action: 'comment' | 'request-changes', body: string): Promise<Review> {
    const review = await this.client.answerReview(id, { action, body });
    await this.refreshAfter();
    return review;
  }

  status(commit: string): Promise<DeployStatus> {
    return this.client.status(commit);
  }

  /** Holds drafts in the cloud until `at`, to be published then (`holdScheduledDrafts`). */
  async hold(ids: readonly string[], at: Date, seen = this.contents()): Promise<HoldResponse> {
    const result = await this.client.hold(ids, at.toISOString(), seenOf(ids, seen));
    await this.refreshAfter();
    return result;
  }

  /** A held draft stops waiting, and stays a draft. */
  async release(event: string): Promise<void> {
    await this.client.release(event);
    await this.refreshAfter();
  }

  /**
   * Cancels a published entry's time to go live (call 9): one publish takes
   * its file out of the site, and its content comes back as a draft. The
   * file isn't live yet, so visitors see no change.
   */
  async backToDraft(
    path: string,
    message: { summary: string; trailers?: CommitTrailers },
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    const words = (result: { ok: false; reason: string; message?: string }) =>
      result.message ?? 'Someone changed it since you opened it. Reload to see the new version.';
    const version = (await this.client.tree()).entries.find((e) => e.path === path)?.version;
    if (!version)
      return { ok: false, message: 'It isn’t published, so there’s nothing to cancel.' };
    const text = (await this.client.blobs([version])).blobs[version];
    if (text === undefined) return { ok: false, message: 'Its text couldn’t be read. Try again.' };
    const removal = await this.client.saveDraft({
      changes: [{ op: 'delete', path, expectedVersion: version }],
      message,
    });
    if (!removal.ok) {
      await this.refresh();
      return { ok: false, message: words(removal) };
    }
    const published = removal.draft ? await this.client.publish([removal.draft.id]) : null;
    if (!published?.ok) {
      if (removal.draft) await this.client.discardDraft(removal.draft.id);
      await this.refresh();
      return { ok: false, message: published ? words(published) : 'Nothing changed.' };
    }
    // Off the site now: whatever happens to its draft, say where its words are.
    const kept = await this.client
      .saveDraft({
        changes: [
          encodeChange({ op: 'put', path, bytes: fromBase64(text), expectedVersion: null }),
        ],
        message,
      })
      .catch((error: unknown) => ({
        ok: false as const,
        reason: 'failed',
        message: error instanceof Error ? error.message : String(error),
      }));
    await this.refreshAfter();
    return kept.ok
      ? { ok: true }
      : {
          ok: false,
          message: `It’s off the site, but its draft couldn’t be saved: ${words(kept)} It’s in the site’s history.`,
        };
  }
}

const seenOf = (ids: readonly string[], seen: SeenDrafts): SeenDrafts =>
  Object.fromEntries(Object.entries(seen).filter(([id]) => ids.includes(id)));

/** Every drafted file's version, `''` for one the draft deletes. */
function versionsOf(drafts: readonly Draft[]): Map<string, string> {
  return new Map(
    drafts.flatMap((draft) =>
      draft.files.map((file) => [file.path, file.op === 'put' ? file.version : ''] as const),
    ),
  );
}

/** The cloud's errors in the studio's terms: plain words, and a status the screens understand. */
export function cloudApiError(error: unknown, onExpired?: () => void): unknown {
  if (error instanceof CloudError) {
    if (error.status === 401) {
      onExpired?.();
      return new ApiError(401, 'Your Vesper sign-in has ended. Sign in again to keep working.');
    }
    return new ApiError(error.status, error.message);
  }
  if (isLoadError(error)) {
    noteLoadError(error);
    return new ApiError(0, 'Part of the studio couldn’t be loaded. Refresh the page to carry on.');
  }
  if (error instanceof TypeError) {
    return new ApiError(0, 'Vesper can’t be reached. Your changes are kept on this device.');
  }
  return error;
}

export type ConnectOptions = {
  settings: CloudSettings;
  client: CloudClient;
  user: CloudUser;
  member: Member;
  siteName: string;
  /** Which forms' submissions they may read; absent when none. */
  forms?: FormsAccess;
  manifest: Manifest;
  loadMdxProps: () => Promise<Readonly<Record<string, unknown>>>;
  loadUrlFunctions?: Parameters<typeof createBrowserApi>[0]['loadUrlFunctions'];
  routes?: readonly (readonly [string, string])[];
  onExpired?: () => void;
  /** Opens the live connection: the browser's WebSocket unless a test passes its own. */
  openLive?: OpenLiveSocket;
};

/** The studio's back end over the cloud, and the connection screens use. */
export function connect(options: ConnectOptions): { api: StudioApi; connection: CloudConnection } {
  let store: DraftsStore | null = null;
  const storage = new CloudStorage({
    client: options.client,
    cache: keyValueStore<Uint8Array>('vesper-cloud-blobs', 'blobs'),
    onDrafts: (drafts, version) => store?.setDrafts(drafts, version),
  });
  store = new DraftsStore(
    options.client,
    storage,
    options.manifest.collections.some((c) => c.presentation.schedule),
    options.manifest,
  );
  const drafts = store;
  let checking: ReturnType<typeof setTimeout> | undefined;
  const live = new LivePeople({
    client: options.client,
    userId: options.user.id,
    ...(options.openLive ? { open: options.openLive } : {}),
    onChanged: (version) => {
      // Back after a break: an update to Vesper ends every live connection.
      if (version === null) checkForUpdate();
      // A moment later, so this studio's own save has its answer, which brings the drafts with it.
      clearTimeout(checking);
      checking = setTimeout(() => {
        if (version !== null && version === drafts.get().version) return;
        void drafts.check().catch(() => undefined);
      }, 300);
    },
  });
  const api = createBrowserApi({
    storage,
    manifest: options.manifest,
    schemas: options.settings.schemas,
    loadMdxProps: options.loadMdxProps,
    ...(options.loadUrlFunctions ? { loadUrlFunctions: options.loadUrlFunctions } : {}),
    ...(options.routes ? { routes: options.routes } : {}),
    publishesOnSave: false,
    mapError: (error) => cloudApiError(error, options.onExpired),
  });
  const member = options.member;
  const mapError = (error: unknown) => cloudApiError(error, options.onExpired);
  const settings =
    member.role === 'admin' ? new SettingsStore(options.client, mapError) : undefined;
  const app = options.settings.app.replace(/\/+$/, '');
  const connection: CloudConnection = {
    user: options.user,
    member,
    siteName: options.siteName,
    sitesUrl: `${app}/`,
    accountUrl: `${app}/account`,
    client: options.client,
    storage,
    drafts,
    live,
    ...(options.forms
      ? {
          submissions: new SubmissionsStore(options.client, options.forms, mapError),
        }
      : {}),
    ...(settings
      ? {
          settings,
          people: new SitePeople(options.client, mapError, () => void settings.refresh()),
        }
      : {}),
    access: (path) => fileAccess(member, options.manifest, path),
    draftAccess: (draft) => {
      const result = changeAccess(
        member,
        options.manifest,
        draft.files.map((file) =>
          file.op === 'delete'
            ? { op: 'delete', path: file.path, expectedVersion: file.base }
            : { op: 'put', path: file.path, bytes: new Uint8Array(), expectedVersion: file.base },
        ),
      );
      return result.ok ? { edit: true, publish: result.publish } : { edit: false, publish: false };
    },
    wholeSite: wholeSite(member),
    editsAnything: editsAnything(member),
  };
  return { api, connection };
}

const CONTENT = /\.(md|markdown|mdx|mdoc|ya?ml|json)$/i;

/** The entries' files of every collection, for the storage to fetch ahead. */
export function contentFiles(manifest: Manifest): (path: string) => boolean {
  const folders = manifest.collections.flatMap(({ source }) =>
    source.loader === 'glob' && source.base !== '.' ? [`${source.base}/`] : [],
  );
  if (manifest.site.formsFolder !== undefined) folders.push(`${manifest.site.formsFolder}/`);
  return (path) => CONTENT.test(path) && folders.some((folder) => path.startsWith(folder));
}
