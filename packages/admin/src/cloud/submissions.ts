import {
  SUBMISSIONS_PAGE,
  type CloudClient,
  type CloudForm,
  type CloudSubmission,
  type FormEmailsResponse,
  type FormStorage,
  type FormStorageResponse,
  type FormsAccess,
  type SaveFormEmailsRequest,
  type SaveFormEmailsResponse,
  type SubmissionResponse,
  type SubmissionStatus,
  type SubmissionsExport,
  type SubmissionsResponse,
} from '@vespercms/core';

/*
 * The submissions this person may read (spec §6.13), as the Forms screens
 * see them: the forms with how many wait, what each form's list was last
 * set to show, and the changes made here. Absent from the connection for
 * someone with no access to any form.
 */

/** What a form's list shows: one status or all of them, and only what matches the search. */
export type InboxView = { status: SubmissionStatus | 'all'; search: string };

export type SubmissionsSnapshot = {
  /** Null until read. */
  forms: readonly CloudForm[] | null;
  /** Why the forms couldn't be read, when they've never been. */
  failed: string | null;
  /** Goes up with each change made here, so what's open reads itself again. */
  changes: number;
};

const FIRST: InboxView = { status: 'new', search: '' };

export class SubmissionsStore {
  readonly access: FormsAccess;
  private readonly client: CloudClient;
  private readonly mapError: (error: unknown) => unknown;
  private snapshot: SubmissionsSnapshot = { forms: null, failed: null, changes: 0 };
  private readonly views = new Map<string, InboxView>();
  private readonly listeners = new Set<() => void>();

  constructor(client: CloudClient, access: FormsAccess, mapError: (error: unknown) => unknown) {
    this.client = client;
    this.access = access;
    this.mapError = mapError;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get = (): SubmissionsSnapshot => this.snapshot;

  private set(next: Partial<SubmissionsSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...next };
    for (const listener of this.listeners) listener();
  }

  /** The API's answer, or its refusal in the studio's terms. */
  private async ask<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      throw this.mapError(error);
    }
  }

  /** Asks how many wait at each form. It reads no answers. */
  async refresh(changes = this.snapshot.changes): Promise<void> {
    try {
      const { forms } = await this.ask(this.client.forms());
      this.set({ forms, failed: null, changes });
    } catch (error) {
      // What's already here stays: a moment offline shouldn't empty the list.
      const failed = error instanceof Error ? error.message : String(error);
      this.set({ changes, ...(this.snapshot.forms === null ? { failed } : {}) });
    }
  }

  view = (form: string): InboxView => this.views.get(form) ?? FIRST;

  setView(form: string, view: Partial<InboxView>): void {
    this.views.set(form, { ...this.view(form), ...view });
    this.set({});
  }

  /** A form's list as it's set to show, from the newest, `pages` pages of it. */
  async list(form: string, view: InboxView, pages: number): Promise<SubmissionsResponse> {
    const query = queryOf(view);
    const answers = await this.ask(
      Promise.all(
        Array.from({ length: pages }, (_, page) =>
          this.client.submissions(form, { ...query, offset: page * SUBMISSIONS_PAGE }),
        ),
      ),
    );
    const [first] = answers;
    if (!first) throw new Error('A list has at least one page.');
    // One that arrives between two pages pushes another onto the next: each is listed once.
    const items = new Map<string, CloudSubmission>(
      answers.flatMap((one) => one.items).map((item) => [item.id, item]),
    );
    return { ...first, items: [...items.values()] };
  }

  read(form: string, id: string): Promise<SubmissionResponse> {
    return this.ask(this.client.submission(form, id));
  }

  /** A link that downloads a file someone sent, good for 15 minutes. */
  async fileUrl(form: string, id: string, file: string): Promise<string> {
    return (await this.ask(this.client.submissionFile(form, id, file))).url;
  }

  /** What a form emails and to whom, for a site's admins. */
  emails(form: string): Promise<FormEmailsResponse> {
    return this.ask(this.client.formEmails(form));
  }

  saveEmails(form: string, request: SaveFormEmailsRequest): Promise<SaveFormEmailsResponse> {
    return this.ask(this.client.saveFormEmails(form, request));
  }

  /** How long a form keeps what people send, and whether Akismet checks it, for a site's admins. */
  storage(form: string): Promise<FormStorageResponse> {
    return this.ask(this.client.formStorage(form));
  }

  saveStorage(form: string, storage: FormStorage): Promise<FormStorageResponse> {
    return this.ask(this.client.saveFormStorage(form, storage));
  }

  /** Pauses a form or lets it take submissions again, and says whether it takes none now. */
  async pause(form: string, paused: boolean): Promise<boolean> {
    const answer = await this.ask(this.client.pauseForm(form, paused));
    await this.refresh();
    return answer.paused;
  }

  /** Marks submissions, and says how many changed. */
  async mark(form: string, ids: readonly string[], status: SubmissionStatus): Promise<number> {
    const changed = await this.ask(this.client.markSubmissions(form, ids, status));
    await this.changed();
    return changed.ids.length;
  }

  /** Deletes submissions for good, and says how many went. */
  async remove(form: string, ids: readonly string[]): Promise<number> {
    const changed = await this.ask(this.client.deleteSubmissions(form, ids));
    await this.changed();
    return changed.ids.length;
  }

  /** Everything a form's list is set to show, as a spreadsheet's text. */
  export(form: string): Promise<SubmissionsExport> {
    return this.ask(this.client.exportSubmissions(form, queryOf(this.view(form))));
  }

  /** The counts and the change are told together: each reading of a list is on the site's record. */
  private changed(): Promise<void> {
    return this.refresh(this.snapshot.changes + 1);
  }
}

function queryOf(view: InboxView): { status?: SubmissionStatus; search?: string } {
  const search = view.search.trim();
  return {
    ...(view.status === 'all' ? {} : { status: view.status }),
    ...(search === '' ? {} : { search }),
  };
}
