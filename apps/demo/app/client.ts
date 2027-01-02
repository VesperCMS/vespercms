import {
  CloudClient,
  CloudError,
  changedSince,
  decodeChange,
  discardDraft,
  draftForWire,
  grantChoices,
  readHistory,
  readRemoved,
  readVersion,
  rebaseDraft,
  reviewsAfter,
  saveDraft,
  toBase64,
  unfinishedReason,
  type BlobsRequest,
  type BlobsResponse,
  type CloudFormsResponse,
  type CloudStudioSettings,
  type DeleteSubmissionsRequest,
  type DeployStatus,
  type Draft,
  type DraftsResponse,
  type FormEmailsResponse,
  type FormManifest,
  type FormStorageResponse,
  type MarkSubmissionsRequest,
  type Member,
  type PeopleResponse,
  type PersonAccess,
  type PreviewResponse,
  type PublishRequest,
  type PublishResponse,
  type PublishedResponse,
  type RebaseRequest,
  type Review,
  type ReviewAnswer,
  type ReviewRequest,
  type ReviewsResponse,
  type SaveDraftRequest,
  type SaveDraftResponse,
  type ScheduleResponse,
  type SiteSettings,
  type SubmissionResponse,
  type SubmissionsChanged,
  type SubmissionsExport,
  type SubmissionsResponse,
  type TreeResponse,
} from '@vespercms/core';
import {
  DEFAULT_FORM_SETTINGS,
  formEmails,
  formStorage,
  formTitle,
  removedForm,
  searchText,
  searchWords,
  submissionsCsv,
} from '@vespercms/core/forms';
import { DEVON, INES, MARTA, SITE_NAME, YOU, type Demo } from './store.ts';

/*
 * The studio's client, answered here in place of the cloud, with the answers
 * the protocol describes (core's cloud/protocol.ts). What only makes sense on
 * a real site, such as inviting someone or setting a key, says so.
 */

export const ADMIN: Member = { role: 'admin' };
export const SWITCHED_OFF = 'This part is switched off in the demo.';
/** How long a publish takes to be on the site. A real host needs a minute or so. */
const BUILDS_FOR = 2500;

const off = (): never => {
  throw new CloudError(403, 'forbidden', SWITCHED_OFF);
};
const gone = (): never => {
  throw new CloudError(404, 'not_found', 'That’s gone.');
};
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const person = (
  who: { id: string; name: string; email?: string },
  role: PersonAccess['role'],
  rest: Partial<PersonAccess> = {},
) => ({
  id: who.id,
  name: who.name,
  email: who.email ?? `${who.name.split(' ')[0]?.toLowerCase() ?? 'someone'}@example.com`,
  access: { role, grants: null, forms: null, ...rest },
});

export class DemoClient extends CloudClient {
  private readonly demo: Demo;

  constructor(demo: Demo, settings: CloudStudioSettings) {
    // No request is ever signed, so there's no key to make.
    super({ settings, key: {} as CryptoKeyPair });
    this.demo = demo;
  }

  override async site<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = new URL(path, 'https://demo.invalid');
    const parts = url.pathname.split('/').slice(1).map(decodeURIComponent);
    // A copy, as an answer over the network would be: the studio never holds the demo's own.
    return structuredClone(await this.answer(method, parts, url.searchParams, body)) as T;
  }

  private async answer(
    method: string,
    [what = '', id, ...rest]: string[],
    query: URLSearchParams,
    body: unknown,
  ): Promise<unknown> {
    const { demo } = this;
    const reader = { storage: demo.published, member: ADMIN, manifest: demo.manifest };
    switch (`${method} /${what}`) {
      case 'GET /tree':
        return {
          commit: (await demo.published.head()).version,
          entries: await demo.published.list(),
        } satisfies TreeResponse;
      case 'POST /blobs':
        return {
          blobs: await this.contents((body as BlobsRequest).versions),
        } satisfies BlobsResponse;
      case 'GET /history':
        return (
          (id === undefined
            ? await readHistory(reader, query)
            : await readVersion(reader, id, query)) ?? gone()
        );
      case 'GET /removed':
        return readRemoved(reader, query);
      case 'GET /drafts':
        return {
          version: this.draftsVersion(),
          drafts: demo.drafts.drafts.map(draftForWire),
        } satisfies DraftsResponse;
      case 'PUT /drafts':
        return this.save(body as SaveDraftRequest);
      case 'DELETE /drafts':
        discardDraft(demo.drafts, id ?? '');
        demo.reviews = reviewsAfter(demo.reviews, demo.drafts);
        demo.changed();
        return { ok: true, version: this.draftsVersion() };
      case 'POST /drafts':
        await rebaseDraft(demo.drafts, demo.published, id ?? '', (body as RebaseRequest).paths);
        demo.changed();
        return { ok: true, version: this.draftsVersion() };
      case 'POST /publish':
        return this.send(body as PublishRequest);
      case 'GET /published':
        return { files: demo.recentlyPublished() } satisfies PublishedResponse;
      case 'GET /status': {
        const live = demo.live.get(query.get('commit') ?? '') ?? 0;
        return { state: live <= Date.now() ? 'live' : 'building' } satisfies DeployStatus;
      }
      case 'GET /reviews':
        return { reviews: demo.reviews } satisfies ReviewsResponse;
      case 'POST /reviews':
        return id === undefined
          ? this.ask(body as ReviewRequest)
          : this.reply(id, body as ReviewAnswer);
      case 'GET /schedule':
        return {
          trigger: 'hook',
          holdScheduledDrafts: false,
          publicRepository: false,
          events: [],
        } satisfies ScheduleResponse;
      // The preview is a page beside this one, always there.
      case 'GET /preview':
      case 'POST /preview':
        return { state: 'ready', origin: window.location.origin } satisfies PreviewResponse;
      case 'GET /people':
        return id === undefined ? this.everyone() : off();
      case 'GET /settings':
        return id === undefined ? settings() : off();
      case 'GET /forms':
        // A third part is a file someone sent, and nobody here sent any.
        return rest.length > 1 ? off() : this.readForms(id, rest[0], query);
      case 'POST /forms':
        return this.changeForms(id ?? '', rest[0], body);
      default:
        return off();
    }
  }

  private draftsVersion(): string {
    return String(this.demo.drafts.version);
  }

  private async contents(versions: readonly string[]): Promise<Record<string, string>> {
    const wanted = new Set(versions);
    const blobs: Record<string, string> = {};
    for (const draft of this.demo.drafts.drafts)
      for (const [version, bytes] of Object.entries(draft.bytes))
        if (wanted.has(version)) blobs[version] = toBase64(bytes);
    for (const { path, version } of await this.demo.published.list()) {
      const file = wanted.has(version) ? await this.demo.published.read(path) : null;
      if (file) blobs[version] = toBase64(file.bytes);
    }
    return blobs;
  }

  private async save(request: SaveDraftRequest): Promise<SaveDraftResponse> {
    const { demo } = this;
    const saved = await saveDraft(
      demo.drafts,
      demo.published,
      {
        changes: request.changes.map(decodeChange),
        message: request.message,
        ...(request.unfinished ? { unfinished: request.unfinished } : {}),
      },
      YOU,
    );
    if (!saved.ok) return saved;
    demo.reviews = reviewsAfter(demo.reviews, demo.drafts, saved.gone, saved.draft?.id ?? null);
    demo.changed();
    return {
      ok: true,
      version: this.draftsVersion(),
      draft: saved.draft ? draftForWire(saved.draft) : null,
    };
  }

  private async send({ drafts: ids, seen }: PublishRequest): Promise<PublishResponse> {
    const { demo } = this;
    const drafts = ids
      .map((id) => demo.drafts.drafts.find((one) => one.id === id))
      .filter((one) => one !== undefined) satisfies Draft[];
    const changed = changedSince(drafts, seen);
    if (changed !== null) return { ok: false, reason: 'changed', message: changed };
    const unfinished = unfinishedReason(drafts);
    if (unfinished !== null) return { ok: false, reason: 'rejected', message: unfinished };
    const result = await demo.publish(ids, YOU);
    if (!result.ok)
      return result.reason === 'conflict'
        ? result
        : { ok: false, reason: 'rejected', message: 'That couldn’t be published.' };
    demo.live.set(result.version, Date.now() + BUILDS_FOR);
    demo.changed();
    return { ok: true, commit: result.version };
  }

  private ask({ drafts, note }: ReviewRequest): Review {
    const now = new Date().toISOString();
    const review: Review = {
      id: `r_${crypto.randomUUID().slice(0, 8)}`,
      drafts,
      requestedBy: YOU,
      requestedAt: now,
      state: 'open',
      comments: note ? [{ by: YOU, at: now, body: note }] : [],
    };
    this.demo.reviews.push(review);
    for (const draft of this.demo.drafts.drafts)
      if (drafts.includes(draft.id)) draft.review = review.id;
    this.demo.changed();
    return review;
  }

  private reply(id: string, { action, body }: ReviewAnswer): Review {
    const review = this.demo.reviews.find((one) => one.id === id) ?? gone();
    review.comments.push({ by: YOU, at: new Date().toISOString(), body });
    if (action === 'request-changes') review.state = 'changes-requested';
    this.demo.changed();
    return review;
  }

  private async everyone(): Promise<PeopleResponse> {
    const { manifest, published } = this.demo;
    return {
      people: [
        { ...person(YOU, 'admin'), you: true },
        person(DEVON, 'admin'),
        person(INES, 'contributor', { grants: [{ collection: 'events' }] }),
        person(MARTA, 'editor', { forms: ['booking'] }),
      ],
      accountAdmins: [],
      invites: [],
      choices: grantChoices(manifest, await published.list()),
      forms: manifest.forms.map((form) => ({ name: form.name, title: formTitle(form) })),
    };
  }

  /** The site's forms, then any it no longer has that people answered. */
  private allForms(): { form: FormManifest; removed: boolean }[] {
    const { manifest, submissions } = this.demo;
    const names = new Set(manifest.forms.map((form) => form.name));
    const left = new Set(submissions.map((one) => one.form).filter((name) => !names.has(name)));
    return [
      ...manifest.forms.map((form) => ({ form, removed: false })),
      ...[...left].map((name) => ({ form: removedForm(name), removed: true })),
    ];
  }

  private readForms(name: string | undefined, last: string | undefined, query: URLSearchParams) {
    const { submissions } = this.demo;
    const count = (form: string, status?: string) =>
      submissions.filter((one) => one.form === form && (!status || one.status === status)).length;
    if (name === undefined)
      return {
        forms: this.allForms().map(({ form, removed }) => ({
          name: form.name,
          title: formTitle(form),
          total: count(form.name),
          new: count(form.name, 'new'),
          paused: false,
          ...(removed ? { removed: true } : {}),
        })),
      } satisfies CloudFormsResponse;
    const form = this.allForms().find((one) => one.form.name === name)?.form ?? gone();
    if (last === 'settings')
      return {
        form,
        emails: formEmails(DEFAULT_FORM_SETTINGS),
        version: null,
        sendsFrom: EMAIL.from,
      } satisfies FormEmailsResponse;
    if (last === 'storage')
      return {
        ...formStorage(DEFAULT_FORM_SETTINGS),
        spamKey: false,
      } satisfies FormStorageResponse;

    const status = query.get('status');
    const words = searchWords(query.get('search') ?? '');
    const found = submissions.filter((one) => {
      if (one.form !== name || (status && one.status !== status)) return false;
      const text = searchText(one.values);
      return words.every((word) => text.includes(word));
    });
    if (last === 'export')
      return {
        csv: submissionsCsv(form, found),
        count: found.length,
      } satisfies SubmissionsExport;
    if (last !== undefined) {
      const submission = submissions.find((one) => one.id === last) ?? gone();
      return { form, submission, deliveries: [], rules: [] } satisfies SubmissionResponse;
    }
    const from = Number(query.get('offset') ?? 0);
    return {
      form,
      paused: false,
      items: found.slice(from, from + Number(query.get('limit') ?? found.length)),
      total: found.length,
      counts: {
        new: count(name, 'new'),
        handled: count(name, 'handled'),
        spam: count(name, 'spam'),
      },
    } satisfies SubmissionsResponse;
  }

  private changeForms(name: string, last: string | undefined, body: unknown) {
    const { demo } = this;
    const mine = (ids: readonly string[]) =>
      demo.submissions.filter((one) => one.form === name && ids.includes(one.id));
    if (last === 'mark') {
      const { ids, status } = body as MarkSubmissionsRequest;
      const marked = mine(ids);
      const handled = status === 'handled';
      for (const one of marked) {
        one.status = status;
        one.handledBy = handled ? { id: YOU.id, name: YOU.name } : null;
        one.handledAt = handled ? new Date().toISOString() : null;
      }
      demo.changed();
      return { ids: marked.map((one) => one.id) } satisfies SubmissionsChanged;
    }
    if (last === 'delete') {
      const going = mine((body as DeleteSubmissionsRequest).ids);
      demo.submissions = demo.submissions.filter((one) => !going.includes(one));
      demo.changed();
      return { ids: going.map((one) => one.id) } satisfies SubmissionsChanged;
    }
    return off();
  }
}

const EMAIL = { from: 'hello@larkspur.example', name: SITE_NAME };

function settings(): SiteSettings {
  // An address that isn't on the made-up site: pressing it says it's switched off (studio.tsx).
  const window = '/switched-off';
  return {
    people: { count: 4, invited: 0 },
    keys: {
      email: { ...EMAIL, setBy: DEVON.name, setAt: daysAgo(40) },
      spam: null,
      failed: null,
    },
    branding: null,
    addresses: { production: 'https://larkspur.example/', others: [], studio: null },
    schedule: {
      trigger: 'hook',
      holdScheduledDrafts: false,
      hookHost: 'api.netlify.com',
      hookMark: null,
      recent: [],
    },
    repository: { owner: 'larkspur', repo: 'website', branch: 'main', root: '', warning: null },
    updates: { version: null, offered: null, can: false, back: null, run: null },
    windows: { email: window, spam: window, hook: window, repository: window },
  };
}
