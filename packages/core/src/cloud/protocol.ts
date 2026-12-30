import type { FormManifest } from '../manifest/types.ts';
import type { FormEmails, FormStorage, FormSubmission, SubmissionStatus } from '../forms/types.ts';
import type {
  ChangeSet,
  CommitTrailers,
  Conflict,
  FileChange,
  HistoryPage,
  RemovedPage,
  StorageEntry,
} from '../storage/types.ts';
import { toBase64 } from '../storage/github.ts';
import { fromBase64url } from './dpop.ts';
import type { Member } from './grants.ts';

/*
 * The cloud's API as the studio speaks it (spec §6.9, §7.2 to §7.5). The
 * studio is MIT and ships on every site, so this contract is public; the
 * cloud's private code implements it, and `runCloudContract` checks that it
 * does (DECISIONS.md, "The split").
 *
 * Every site request carries `Authorization: DPoP <token>` and a `DPoP`
 * proof header. Answers are JSON. A refusal the studio should explain is
 * `{ error, message }` with a 4xx status; `message` is plain words for editors.
 */

export const CLOUD_PROTOCOL_VERSION = 1;

/** What the build writes into the studio: the public project ID and the cloud's two addresses. */
export type CloudStudioSettings = {
  /** The site's public ID: an identifier, not a secret (spec §6.9). */
  project: string;
  /** Sign-in and the dashboard: `https://app.<domain>`. */
  app: string;
  /** The API: `https://api.<domain>`. */
  api: string;
  /** The cloud can run a private copy of this site for the studio's preview. Absent, so is Preview. */
  preview?: boolean;
};

/**
 * `POST /preview`: the site's preview, a private running copy of it with its
 * drafts in place (spec §6.12). Asking starts it when it isn't running, and
 * is answered at once. The studio then looks with `GET /preview`, which
 * starts nothing, until it's ready, and asks once more for the way in.
 */
export type PreviewResponse =
  | { state: 'off' }
  /**
   * `installing`: the first time, or after the site's packages change.
   * `published`, only in a POST's answer: the site's published pages, to show
   * meanwhile. `enter` signs a frame in to them, once.
   */
  | {
      state: 'starting';
      step: 'installing' | 'opening';
      published?: { origin: string; enter: string };
    }
  /** `enter` signs a frame in to the preview, once, and is only in a POST's answer. */
  | { state: 'ready'; origin: string; enter?: string }
  | { state: 'failed'; message: string };

export type CloudUser = {
  id: string;
  name: string;
  email: string;
  /**
   * The person's picture, when they have one: an address on the API's own
   * origin that loads without a token (content-hashed, so it never changes).
   * The cloud stores it from GitHub or from the dashboard's account page.
   */
  avatar?: string;
};

/** `POST /token`, with a DPoP proof. */
export type TokenRequest =
  | {
      grant_type: 'authorization_code';
      code: string;
      code_verifier: string;
      /** The studio's own address the code was issued to. */
      redirect_uri: string;
      site: string;
    }
  | { grant_type: 'refresh_token'; refresh_token: string; site: string };

export type TokenResponse = {
  access_token: string;
  token_type: 'DPoP';
  /** Seconds. About 10 minutes. */
  expires_in: number;
  /** Rotates on every use; the old one stops working. */
  refresh_token: string;
  user: CloudUser;
  site: { id: string; name: string };
  /** Someone who only handles forms has the role `forms`, which can change nothing on the site. */
  member: Member;
  /** Whose submissions they may read and handle. Absent: none. A site admin's is `all`. */
  forms?: FormsAccess;
};

/** Every form of the site, or these, by name. */
export type FormsAccess = 'all' | readonly string[];

/** `POST /sign-out`: ends the refresh token. */
export type SignOutRequest = { refresh_token: string; site: string };

export type CloudErrorCode =
  | 'invalid_request'
  | 'invalid_grant'
  | 'invalid_token'
  | 'invalid_dpop_proof'
  | 'forbidden'
  | 'not_found'
  | 'rate_limited'
  | 'server_error';

export type CloudErrorBody = { error: CloudErrorCode; message: string };

/** `GET /sites/{site}/tree`: the published files at the branch's head. */
export type TreeResponse = { commit: string; entries: StorageEntry[] };

/** `POST /sites/{site}/blobs`: file contents by version, published or drafted. */
export type BlobsRequest = { versions: string[] };
export type BlobsResponse = { blobs: Record<string, string> };

/**
 * `GET /sites/{site}/history?path=…&from=…`: a file's published versions,
 * newest first, followed across moves, with their bytes by version as
 * `/blobs` sends them. `from` is a version's commit to start at, included.
 */
export type HistoryResponse = HistoryPage & BlobsResponse;
/** `GET /sites/{site}/history/{commit}?path=…`: a file as that commit has it. */
export type VersionResponse = { path: string; version: string; bytes: string };
/** `GET /sites/{site}/removed?prefix=…&from=…`: files deleted under a folder, the latest first. */
export type RemovedResponse = RemovedPage & BlobsResponse;

/** A file change on the wire: bytes as base64. */
export type WireChange =
  | { op: 'put'; path: string; bytes: string; expectedVersion?: string | null }
  | { op: 'delete'; path: string; expectedVersion?: string }
  | { op: 'move'; from: string; to: string; bytes?: string; expectedVersion?: string };

/** One file in a draft. `base` is the published version it started from (`null`: a new file). */
export type DraftFile =
  | { op: 'put'; path: string; version: string; size: number; base: string | null }
  | { op: 'delete'; path: string; base: string };

/**
 * A draft: changes saved together and published together (spec §7.4). Saves
 * that touch a file already in a draft join that draft, so a move and the
 * links it rewrote can't be published apart.
 */
export type Draft = {
  id: string;
  /** The latest save's summary ("Update “Harbor at dawn” in Blog posts"). */
  summary: string;
  /** Every save's trailers, each name's values once. */
  trailers?: CommitTrailers;
  files: DraftFile[];
  /** Everyone who saved it, each once, in the order they first did. A publish credits them all. */
  authors: { id: string; name: string }[];
  updatedBy: { id: string; name: string };
  updatedAt: string;
  /**
   * The entries in it that aren't finished, by `entryKey`: something the
   * site's schema needs is empty, or not right yet. The cloud publishes no
   * draft that has any. Absent when there are none.
   */
  unfinished?: string[];
  /** Set while the draft waits for an approver. */
  review?: string;
  /** Set while the cloud holds the draft until a time, to publish it then (`POST /schedule`). */
  held?: { at: string; event: string };
};

/** `GET /sites/{site}/drafts`. `version` changes whenever any draft does. */
export type DraftsResponse = { version: string; drafts: Draft[] };

/** `PUT /sites/{site}/drafts`: a change set saved as a draft. */
export type SaveDraftRequest = {
  changes: WireChange[];
  message: ChangeSet['message'];
  /**
   * What the studio's checks found: entries left unfinished (true) or
   * finished (false). An entry it doesn't name stays as it was.
   */
  unfinished?: Record<string, boolean>;
  /** The drafts' `version` the studio saw, for its own bookkeeping. */
  baseVersion?: string;
};

export type SaveDraftResponse =
  | { ok: true; version: string; draft: Draft | null }
  | { ok: false; reason: 'conflict'; conflicts: Conflict[] }
  | { ok: false; reason: 'rejected'; message: string }
  | { ok: false; reason: 'forbidden'; path: string; message: string };

/**
 * What drafts held when whoever sends them last saw them: `draftContents` by
 * draft ID. One that has changed since is refused with `changed`, so nobody
 * publishes words they haven't seen. A draft it doesn't name isn't checked.
 */
export type SeenDrafts = Record<string, string>;

/** `POST /sites/{site}/publish`: drafts committed as one commit. */
export type PublishRequest = { drafts: string[]; seen?: SeenDrafts };

export type PublishResponse =
  | { ok: true; commit: string }
  | { ok: false; reason: 'conflict'; conflicts: Conflict[] }
  | { ok: false; reason: 'forbidden' | 'rejected' | 'changed'; message: string };

/**
 * `GET /sites/{site}/published`: the files published through the cloud, each
 * by its last publish, newest first, at most `PUBLISHED_FILES`. A change
 * made straight in the repository isn't among them.
 */
export type PublishedResponse = { files: PublishedFile[] };
export type PublishedFile = {
  path: string;
  at: string;
  /** Who published it; for a scheduled change, who held it. Null once they've no account. */
  by: { id: string; name: string } | null;
};
export const PUBLISHED_FILES = 500;

/** `POST /sites/{site}/drafts/{id}/rebase`: keep the draft, now based on what's published. */
export type RebaseRequest = { paths: string[] };

export type ReviewComment = { by: { id: string; name: string }; at: string; body: string };

export type Review = {
  id: string;
  drafts: string[];
  requestedBy: { id: string; name: string };
  requestedAt: string;
  state: 'open' | 'changes-requested';
  comments: ReviewComment[];
};

/** `POST /sites/{site}/reviews`. */
export type ReviewRequest = { drafts: string[]; note?: string };
/** `GET /sites/{site}/reviews`. */
export type ReviewsResponse = { reviews: Review[] };
/** `POST /sites/{site}/reviews/{id}`: an approver's answer short of publishing. */
export type ReviewAnswer = { action: 'comment' | 'request-changes'; body: string };

/**
 * How the cloud asks for a rebuild at a scheduled time (spec §6.17), as a
 * site admin chose under Admin: the host's deploy hook, or
 * `repository_dispatch` to the site's workflow. `null`: neither, so a time
 * in the files waits for the site's next build.
 */
export type ScheduleTrigger = 'hook' | 'dispatch' | null;

/**
 * Where a scheduled change stands:
 * - `waiting`: a time in the site's files, when the cloud will ask for a rebuild;
 * - `held`: drafts the cloud keeps until the time, and publishes then;
 * - `started`: done at its time: held drafts published, or a rebuild asked for;
 * - `live`: the live site was built after the time;
 * - `failed`: the rebuild failed, or held drafts couldn't be published (`message` says why).
 */
export type ScheduledEventState = 'waiting' | 'held' | 'started' | 'live' | 'failed';

export type CloudScheduledEvent = {
  /** What `DELETE /schedule/{id}` takes, for a held change. */
  id: string;
  at: string;
  change: 'publish' | 'unpublish';
  /** The entry's file, from the site's root. */
  path: string;
  state: ScheduledEventState;
  /** A held change: its drafts, and who scheduled them (they're credited, and told if it fails). */
  held?: { drafts: string[]; by: { id: string; name: string } };
  /** Why it failed, in plain words. */
  message?: string;
};

/** `GET /sites/{site}/schedule`. */
export type ScheduleResponse = {
  trigger: ScheduleTrigger;
  /** Scheduled drafts wait in the cloud rather than being published at once (spec §6.17). */
  holdScheduledDrafts: boolean;
  /** The site's repository can be read by anyone, so a scheduled file there can be read early. */
  publicRepository: boolean;
  /**
   * Changes still to come, then those of the last day, soonest first: held
   * changes always, and times in the files when there's a trigger.
   */
  events: CloudScheduledEvent[];
};

/**
 * `POST /sites/{site}/schedule`: holds drafts until `at`, then publishes
 * them as Publish does, crediting whoever held them. The same grants and
 * checks as Publish apply now, and again at the time.
 */
export type HoldRequest = { drafts: string[]; at: string; seen?: SeenDrafts };

export type HoldResponse =
  | { ok: true; version: string; event: CloudScheduledEvent }
  | { ok: false; reason: 'forbidden' | 'rejected' | 'changed'; message: string };

/**
 * A site's submissions (spec §6.13), for whoever has access to its forms:
 * site admins, and people given some forms, who may have no other role. Each
 * request reads that access again, and a form outside it answers 403. A
 * submission's IP address, what a spam check was sent and an email's own
 * words are never in an answer. The cloud keeps a record of who read,
 * changed and exported what.
 */

/**
 * `GET /sites/{site}/forms`: the forms this person may read, in the site's
 * order, then any the site no longer has that still hold submissions.
 */
export type CloudForm = {
  name: string;
  title: string;
  total: number;
  /** How many wait to be handled. */
  new: number;
  /** It takes nothing now: a site admin paused it, or the cloud stopped it. */
  paused: boolean;
  /** The site no longer has it, and it's listed for the submissions it left (`removedForm`). */
  removed?: true;
};
export type CloudFormsResponse = { forms: CloudForm[] };

export type CloudSubmission = Pick<
  FormSubmission,
  'id' | 'form' | 'values' | 'status' | 'spam' | 'createdAt'
> & {
  /** Who marked it handled, and when, while it is. The name is all that's left of someone removed. */
  handledBy: { id: string; name: string } | null;
  handledAt: string | null;
  /** When it's deleted by itself, or null when it's kept until someone deletes it. */
  expiresAt: string | null;
};

/** What a list or an export holds: one status or all, and only what matches every word searched for. */
export type SubmissionsQuery = { status?: SubmissionStatus; search?: string };

/** `GET /sites/{site}/forms/{form}?status=…&search=…&offset=…&limit=…`, newest first. */
export type SubmissionsResponse = {
  /** The form as the deployed site asks it, or `removedForm`'s once the site no longer has it. */
  form: FormManifest;
  paused: boolean;
  items: CloudSubmission[];
  /** How many match, whatever the page. */
  total: number;
  /** How many the form has of each status, whatever the search. */
  counts: Record<SubmissionStatus, number>;
};

/** An email a submission asked for: a notification to the site's people, or the sender's confirmation. */
export type SubmissionDelivery = {
  kind: 'notification' | 'confirmation';
  to: string;
  /** `queued`: on its way, or to be tried again. */
  status: 'queued' | 'sent' | 'failed';
  /** Why it hasn't been sent, when a try failed. */
  error?: string;
};

/** `GET /sites/{site}/forms/{form}/{submission}`. */
export type SubmissionResponse = {
  form: FormManifest;
  submission: CloudSubmission;
  deliveries: SubmissionDelivery[];
  /** The rules that caught it, as sentences. Empty when none did. */
  rules: string[];
};

/**
 * `GET /sites/{site}/forms/{form}/{submission}/files/{file}`: a link that
 * downloads one file someone sent, to anyone who has it, for `FILE_LINK_MS`
 * (D21). It's made when someone asks for the file, never kept.
 */
export type FileLink = { url: string };
export const FILE_LINK_MS = 15 * 60_000;

/** `POST /sites/{site}/forms/{form}/mark`: at most `MAX_SUBMISSIONS` at a time. */
export type MarkSubmissionsRequest = { ids: string[]; status: SubmissionStatus };
/** `POST /sites/{site}/forms/{form}/delete`: gone for good, their emails' records too. */
export type DeleteSubmissionsRequest = { ids: string[] };
/** The submissions that changed or went. Any that were already gone are left out. */
export type SubmissionsChanged = { ids: string[] };

/**
 * `GET /sites/{site}/forms/{form}/export?status=…&search=…`: everything that
 * matches. Files are links to Vesper's own address, which asks who's there first.
 */
export type SubmissionsExport = { csv: string; count: number };

/**
 * `GET /sites/{site}/forms/{form}/settings`, for a site's admins: what a form
 * emails and to whom, for the studio's Emails tab.
 */
export type FormEmailsResponse = {
  /** The form as the deployed site asks it: what rules and the confirmation can be about. */
  form: FormManifest;
  emails: FormEmails;
  /** Which emails these are, to say back when saving. Null before any are set. */
  version: string | null;
  /** The address form emails come from, or null while the site has no key to send any with. */
  sendsFrom: string | null;
  /** Why the last emails weren't sent, while the site's key is refused. */
  failing?: string;
};
/** `POST /sites/{site}/forms/{form}/settings`. The form's other settings stay as they are. */
export type SaveFormEmailsRequest = { emails: FormEmails; version: string | null };
export type SaveFormEmailsResponse =
  | { ok: true; emails: FormEmails; version: string | null }
  /** `conflict`: someone saved them since they were read. */
  | { ok: false; reason: 'invalid' | 'conflict'; problems: string[] };

/**
 * `GET` and `POST /sites/{site}/forms/{form}/storage`, for a site's admins:
 * how long the form's submissions are kept, and whether Akismet checks them.
 * A new time is for what's sent, or marked, from then on.
 */
export type FormStorageResponse = FormStorage & {
  /** Whether the site has an Akismet key: without one nothing is checked. */
  spamKey: boolean;
};

/**
 * `POST /sites/{site}/forms/{form}/pause`, for a site's admins. The answer is
 * whether the form takes nothing now, which Vesper can also have decided.
 */
export type PauseForm = { paused: boolean };

/** What's said when someone else saved a form's emails first. */
export const FORM_EMAILS_CONFLICT =
  'Someone else changed this form’s emails since you opened them.';

/** A page of submissions, and the most a request may change at once. */
export const SUBMISSIONS_PAGE = 50;
export const MAX_SUBMISSIONS = 200;

/** Whether this access reaches a form. */
export function readsForm(access: FormsAccess | undefined, form: string): boolean {
  return access === 'all' || (access?.includes(form) ?? false);
}

/** `GET /sites/{site}/status?commit=…`: what the host reported for a published commit (spec §6.16). */
export type DeployStatus = {
  state: 'building' | 'live' | 'failed' | 'unknown';
  /** The host's log or deploy page. */
  url?: string;
};

export function encodeChange(change: FileChange): WireChange {
  switch (change.op) {
    case 'put':
      return {
        op: 'put',
        path: change.path,
        bytes: toBase64(change.bytes),
        ...(change.expectedVersion !== undefined
          ? { expectedVersion: change.expectedVersion }
          : {}),
      };
    case 'delete':
      return {
        op: 'delete',
        path: change.path,
        ...(change.expectedVersion !== undefined
          ? { expectedVersion: change.expectedVersion }
          : {}),
      };
    case 'move':
      return {
        op: 'move',
        from: change.from,
        to: change.to,
        ...(change.bytes ? { bytes: toBase64(change.bytes) } : {}),
        ...(change.expectedVersion !== undefined
          ? { expectedVersion: change.expectedVersion }
          : {}),
      };
  }
}

export function decodeChange(change: WireChange): FileChange {
  switch (change.op) {
    case 'put':
      return {
        op: 'put',
        path: change.path,
        bytes: fromBase64(change.bytes),
        ...(change.expectedVersion !== undefined
          ? { expectedVersion: change.expectedVersion }
          : {}),
      };
    case 'delete':
      return {
        op: 'delete',
        path: change.path,
        ...(change.expectedVersion !== undefined
          ? { expectedVersion: change.expectedVersion }
          : {}),
      };
    case 'move':
      return {
        op: 'move',
        from: change.from,
        to: change.to,
        ...(change.bytes !== undefined ? { bytes: fromBase64(change.bytes) } : {}),
        ...(change.expectedVersion !== undefined
          ? { expectedVersion: change.expectedVersion }
          : {}),
      };
  }
}

/** Standard base64 to bytes (`fromBase64url` reads both alphabets). */
export function fromBase64(text: string): Uint8Array {
  return fromBase64url(text);
}
