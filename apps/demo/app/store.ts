import {
  MemoryStorage,
  clearDrafts,
  decodeUtf8,
  emptyDraftState,
  encodeUtf8,
  lastPublished,
  overlayEntries,
  publishChangeSet,
  readDataFile,
  readEntryFile,
  readOverlay,
  reviewsAfter,
  saveDraft,
  type ChangeSet,
  type CloudSubmission,
  type CommitResult,
  type DataObject,
  type DraftState,
  type Manifest,
  type PublishedFile,
  type Review,
  type StorageAdapter,
  type StoredFile,
} from '@vespercms/core';
import { formOfFile, formOfPath, readFormFile } from '@vespercms/core/forms';
import { movedOn } from './dates.ts';

/*
 * The made-up site, whole, in the visitor's browser: its published files and
 * their history, its drafts and reviews, and what its form was sent. Core's
 * own functions do the work, as they do in the cloud, and nothing here sends
 * anything anywhere. It's kept in IndexedDB, so a reload keeps the visitor's
 * changes, and starts over after a week, so its events are never in the past.
 */

export type Person = { id: string; name: string };
export const YOU = { id: 'u_you', name: 'You', email: 'you@example.com' };
export const DEVON: Person = { id: 'u_devon', name: 'Devon Ash' };
export const INES: Person = { id: 'u_ines', name: 'Ines Rowe' };
export const MARTA: Person = { id: 'u_marta', name: 'Marta Quill' };

export const SITE_NAME = 'Larkspur Arts Center';
export const HOME = 'src/content/pages/index.md';
const QUARTET = 'src/content/events/river-quartet.md';
export const ZONE = 'America/New_York';
const KEPT_FOR = 7 * 86_400_000;
const HOUR = 3_600_000;
const NO_REPLY = 'demo.invalid';

export type Files = [path: string, bytes: Uint8Array][];
type Publish = { at: string; by: Person; changeSet: ChangeSet };

/** What's kept between visits. History is replayed from its publishes. */
export type Kept = {
  /** The site's manifest when this began: a demo that has changed since starts over. */
  of: string;
  began: string;
  initial: Files;
  publishes: Publish[];
  drafts: DraftState;
  reviews: Review[];
  submissions: CloudSubmission[];
  ownPublishes: number;
};

/** Where it's kept: IndexedDB in the browser, nothing in tests. */
export type Keeper = {
  read: () => Promise<Kept | undefined>;
  write: (kept: Kept) => Promise<void>;
  clear: () => Promise<void>;
};

export const TASKS = ['headline', 'publish', 'section', 'book', 'answer'] as const;
export type Task = (typeof TASKS)[number];

const shortId = () => crypto.randomUUID().slice(0, 8);

export class Demo {
  readonly manifest: Manifest;
  published!: MemoryStorage;
  drafts: DraftState = emptyDraftState();
  reviews: Review[] = [];
  submissions: CloudSubmission[] = [];
  /** When each publish made in this visit is on the site, by its commit. */
  readonly live = new Map<string, number>();
  private readonly keeper: Keeper;
  private readonly listeners = new Set<() => void>();
  private initial: Files = [];
  private publishes: Publish[] = [];
  private began = new Date();
  private ownPublishes = 0;
  private clock: () => Date = () => new Date();
  private writing: Promise<void> = Promise.resolve();
  private over = false;

  private constructor(manifest: Manifest, keeper: Keeper) {
    this.manifest = manifest;
    this.keeper = keeper;
  }

  static async open(
    manifest: Manifest,
    seed: Files,
    keeper: Keeper,
    now: Date = new Date(),
  ): Promise<Demo> {
    const demo = new Demo(manifest, keeper);
    const kept = await keeper.read().catch(() => undefined);
    const age = kept ? now.getTime() - Date.parse(kept.began) : 0;
    if (kept?.of === manifest.hash && age < KEPT_FOR) await demo.restore(kept);
    else await demo.begin(seed, now);
    await demo.readForms();
    return demo;
  }

  private async restore(kept: Kept): Promise<void> {
    this.began = new Date(kept.began);
    await this.start(kept.initial, this.before(24 * 90));
    for (const { at, by, changeSet } of kept.publishes)
      await this.commitAt(new Date(at), by, changeSet);
    this.drafts = kept.drafts;
    this.reviews = kept.reviews;
    this.submissions = kept.submissions;
    this.ownPublishes = kept.ownPublishes;
  }

  /** The site as every visitor finds it: some history, a colleague's review and a few bookings. */
  private async begin(seed: Files, now: Date): Promise<void> {
    this.began = now;
    const moved: Files = seed.map(([path, bytes]) => {
      const text = path.endsWith('.md') ? decodeUtf8(bytes) : null;
      return [path, text === null ? bytes : encodeUtf8(movedOn(text, now, ZONE))];
    });
    const home = decodeUtf8(moved.find(([path]) => path === HOME)?.[1] ?? new Uint8Array()) ?? '';
    const title = (words: string) => home.replace(/^title: .*$/m, `title: ${words}`);
    await this.start(
      moved.map(([path, bytes]) => [
        path,
        path === HOME ? encodeUtf8(title('Classes and concerts at the mill')) : bytes,
      ]),
      this.before(24 * 90),
    );
    for (const [hours, words, by] of [
      [24 * 9, 'Come and get your hands dirty', MARTA],
      [26, 'Make something by hand', DEVON],
    ] as const) {
      const id = await this.draft(HOME, () => title(words), `Update “${words}” in Pages`, by);
      await this.publish([id], by, this.before(hours));
    }
    const wine = await this.draft(
      QUARTET,
      (text) =>
        text
          .replace('with a talk before the music.', 'with a talk and a glass of wine first.')
          .replace('Doors open at seven.', 'Doors and the bar open at seven.'),
      'Update “The River Quartet” in Classes and events',
      INES,
    );
    const asked = this.before(3).toISOString();
    for (const draft of this.drafts.drafts) {
      draft.updatedAt = asked;
      draft.review = 'r_wine';
    }
    this.reviews = [
      {
        id: 'r_wine',
        drafts: [wine],
        requestedBy: INES,
        requestedAt: asked,
        state: 'open',
        comments: [
          {
            by: INES,
            at: asked,
            body: 'The bar said yes! Can you publish this before the newsletter goes out?',
          },
        ],
      },
    ];
    this.submissions = BOOKINGS.map(({ hours, handled, ...values }, i) => ({
      id: `s_${String(i)}`,
      form: 'booking',
      values,
      status: handled ? 'handled' : 'new',
      spam: 'off',
      createdAt: this.before(hours).toISOString(),
      handledBy: handled ? DEVON : null,
      handledAt: handled ? this.before(hours - 10).toISOString() : null,
      expiresAt: null,
    }));
  }

  private before(hours: number): Date {
    return new Date(this.began.getTime() - hours * HOUR);
  }

  private async start(files: Files, at: Date): Promise<void> {
    this.initial = files;
    this.clock = () => at;
    this.published = await MemoryStorage.create(Object.fromEntries(files), {
      now: () => this.clock(),
      author: DEVON.name,
      message: `Add the site\n\nVesper-Editor: ${DEVON.id}\nCo-authored-by: ${DEVON.name} <${DEVON.id}@${NO_REPLY}>`,
    });
  }

  private async commitAt(at: Date, by: Person, changeSet: ChangeSet): Promise<CommitResult> {
    this.clock = () => at;
    const result = await this.published.commit(changeSet);
    if (result.ok)
      this.publishes.push({ at: at.toISOString(), by: { id: by.id, name: by.name }, changeSet });
    return result;
  }

  private async draft(
    path: string,
    change: (text: string) => string,
    summary: string,
    by: Person,
  ): Promise<string> {
    const file = await this.published.read(path);
    const text = file ? decodeUtf8(file.bytes) : null;
    if (!file || text === null) throw new Error(`The demo's site has no ${path}.`);
    const bytes = encodeUtf8(change(text));
    const saved = await saveDraft(
      this.drafts,
      this.published,
      {
        changes: [{ op: 'put', path, bytes, expectedVersion: file.version }],
        message: { summary },
      },
      by,
    );
    if (!saved.ok || !saved.draft) throw new Error(`The demo couldn't change ${path}.`);
    return saved.draft.id;
  }

  /** Publishes drafts as one change. The caller has checked that they may go out. */
  async publish(ids: readonly string[], by: Person, at: Date = new Date()): Promise<CommitResult> {
    const changeSet = publishChangeSet(this.drafts, ids, { by, noReplyDomain: NO_REPLY });
    if (!changeSet) return { ok: false, reason: 'conflict', conflicts: [] };
    const answered = this.drafts.drafts.some((one) => ids.includes(one.id) && one.review);
    const result = await this.commitAt(at, by, changeSet);
    if (!result.ok) return result;
    clearDrafts(this.drafts, ids);
    this.reviews = reviewsAfter(this.reviews, this.drafts);
    if (by.id === YOU.id && !answered) this.ownPublishes += 1;
    await this.readForms();
    return result;
  }

  /**
   * The forms as the published files have them. A real site's build writes
   * them into its manifest again after each publish; here there's no build,
   * and the studio holds this same manifest.
   */
  private async readForms(): Promise<void> {
    const forms: NonNullable<Manifest['forms']> = [];
    for (const { path } of await this.published.list()) {
      const name = formOfPath(this.manifest, path);
      const file = name === null ? null : await this.published.read(path);
      if (name === null || !file) continue;
      const read = readDataFile(file.bytes, 'yaml');
      if (read.status === 'editable') forms.push(formOfFile(name, readFormFile(read.value)));
    }
    this.manifest.forms = forms;
  }

  /** The files published, each by its last publish, newest first. */
  recentlyPublished(): PublishedFile[] {
    return lastPublished(
      this.publishes
        .map(({ at, by, changeSet }) => ({
          at,
          by,
          paths: changeSet.changes.map((change) => ('path' in change ? change.path : change.to)),
        }))
        .reverse(),
    );
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** After any change: whoever shows the site looks again, and it's kept for the next visit. */
  changed(): void {
    for (const listener of this.listeners) listener();
    if (this.over) return;
    const kept: Kept = structuredClone({
      of: this.manifest.hash,
      began: this.began.toISOString(),
      initial: this.initial,
      publishes: this.publishes,
      drafts: this.drafts,
      reviews: this.reviews,
      submissions: this.submissions,
      ownPublishes: this.ownPublishes,
    });
    // One after another, so an older state never lands last. Without storage, it lasts this visit.
    this.writing = this.writing.then(() => this.keeper.write(kept)).catch(() => undefined);
  }

  /** Forgets it all. The page is then opened again; a save still under way there is never kept. */
  async startOver(): Promise<void> {
    this.over = true;
    await this.writing;
    await this.keeper.clear();
  }

  /** The site's files: with the drafts for its preview, without them for its visitors. Read only. */
  storage(shows: 'drafts' | 'published'): StorageAdapter {
    const { published } = this;
    if (shows === 'published') return published;
    return {
      kind: 'memory',
      head: () => published.head(),
      list: async (options) => {
        const all = overlayEntries(await published.list(), this.drafts.drafts);
        return all.filter((entry) => entry.path.startsWith(options?.prefix ?? ''));
      },
      read: (path) => readOverlay(this.drafts, published, path),
      commit: () => Promise.reject(new Error('The preview only reads.')),
    };
  }

  /** What a visitor to the published site sent with one of its forms. */
  receive(form: string, values: DataObject): void {
    this.submissions.unshift({
      id: `s_${shortId()}`,
      form,
      // A copy made here: the values come from the site's own window.
      values: structuredClone(values),
      status: 'new',
      spam: 'off',
      createdAt: new Date().toISOString(),
      handledBy: null,
      handledAt: null,
      expiresAt: null,
    });
    this.changed();
  }

  /** Which of the things to try are done, whoever did them in whatever order. */
  async done(): Promise<Record<Task, boolean>> {
    const before = homeOf(await this.publishedAtStart());
    const now = homeOf(await readOverlay(this.drafts, this.published, HOME));
    const sections = (data: DataObject) =>
      Array.isArray(data.sections) ? data.sections.length : 0;
    return {
      headline: now.title !== before.title,
      publish: this.ownPublishes > 0,
      section: sections(now) > sections(before),
      book: this.submissions.some((one) => one.form === 'booking' && !/^s_\d$/.test(one.id)),
      answer: !this.reviews.some((one) => one.id === 'r_wine' && one.state === 'open'),
    };
  }

  /** The home page as the visitor found it: after the site's own two publishes. */
  private async publishedAtStart(): Promise<StoredFile | null> {
    const { versions } = await this.published.history(HOME, { limit: 1000 });
    const found = versions.at(-3);
    return found ? this.published.readAt(found.path, found.commit) : null;
  }
}

function homeOf(file: StoredFile | null): DataObject {
  const read = file ? readEntryFile(file.bytes) : null;
  return read?.status === 'editable' ? read.data : {};
}

type Booking = { hours: number; handled?: boolean } & Record<string, string | number | boolean>;
const BOOKINGS: readonly Booking[] = [
  {
    hours: 2,
    'your-name': 'Priya Nair',
    email: 'priya@example.com',
    class: 'Wheel throwing',
    notes: 'I have a sore wrist. Is there a lower wheel I could use?',
  },
  {
    hours: 20,
    'your-name': 'Tom Becker',
    email: 'tom@example.com',
    class: 'Leaf printing',
    notes: 'Coming with two children, five and eight.',
  },
  {
    hours: 50,
    handled: true,
    'your-name': 'Alma Ruiz',
    email: 'alma@example.com',
    class: 'Not sure yet',
  },
];
