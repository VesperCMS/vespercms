import { isoWithOffset, offsetOf, parseIsoWithOffset } from '../files/date-offset.ts';
import type { BodyIssue } from '../body/validate.ts';
import type { VersionAuthor } from '../storage/types.ts';
import { isPlainObject, type DataObject, type DataValue } from '../files/equal.ts';

/*
 * The studio's API contract (spec §6.7): what the /admin app and a storage
 * back end (local dev middleware now, GitHub and cloud later) send each
 * other. Plain JSON, with Dates carried as `{ "$date": "<ISO>" }` so a date
 * survives the round trip as a Date, and the writer can keep its shape.
 */

const DATE_KEY = '$date';

/** JSON-safe form of a parsed value: Dates become `{ $date: iso }`. */
export function encodeValue(value: DataValue): unknown {
  if (value instanceof Date) {
    // A date marked with an offset (the site's time zone) carries it in the text.
    const offset = offsetOf(value);
    return {
      [DATE_KEY]: offset === undefined ? value.toISOString() : isoWithOffset(value, offset),
    };
  }
  if (Array.isArray(value)) return value.map(encodeValue);
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, encodeValue(v)]),
    );
  }
  return value;
}

/** Reverses `encodeValue`. */
export function decodeValue(value: unknown): DataValue {
  if (Array.isArray(value)) return value.map(decodeValue);
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && keys[0] === DATE_KEY && typeof record[DATE_KEY] === 'string') {
      return parseIsoWithOffset(record[DATE_KEY]);
    }
    return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, decodeValue(v)]));
  }
  return value as DataValue;
}

export type EntryStatus = 'editable' | 'source-only' | 'read-only';

export type EntryFormat = 'md' | 'mdx' | 'mdoc' | 'json' | 'yaml';

/** One row of a collection's entry list. */
export type EntrySummary = {
  id: string;
  /** Site-relative POSIX path of the file that holds the entry. */
  path: string;
  title: string;
  status: EntryStatus;
  /** Encoded values of the collection's list fields (`presentation.listFields`), and of its `orderBy`, `listDate` and `linkText` fields. */
  fields: Record<string, unknown>;
  /** Last change time of the file, ISO 8601, when the back end knows it. */
  updatedAt?: string;
  /** `true` when the entry's data says it's a draft (`draft: true`). */
  draft?: boolean;
  /**
   * A scheduled collection's entry: when it goes live and comes down
   * (spec §6.17), ISO 8601, where set. The list's status words and its
   * Scheduled filter read it.
   */
  schedule?: { publishAt?: string; unpublishAt?: string };
};

/** One change still to come in the site's files, for the studio's Scheduled view (spec §6.17). */
export type ScheduledChange = {
  /** When it happens, ISO 8601. */
  at: string;
  /** The entry goes live, or comes down. */
  change: 'publish' | 'unpublish';
  collection: string;
  id: string;
  path: string;
  title: string;
};

/** One row of the home screen (spec §10.3): entry count and last edit per collection. */
export type CollectionSummary = {
  collection: string;
  count: number;
  /** The newest entry file's change time, ISO 8601, when the back end knows it. */
  updatedAt?: string;
};

export type EntryDocument = {
  collection: string;
  id: string;
  path: string;
  /** Git blob SHA of the file when it was read. Sent back on save to detect conflicts. */
  version: string;
  format: EntryFormat;
  status: EntryStatus;
  /** Plain-language reason for `source-only` or `read-only`. */
  message?: string;
  /** Encoded values (see `encodeValue`). For source-only entries, best-effort display values. */
  data: unknown;
  /** Body text for Markdown-family entries. */
  body?: string;
  /** The raw frontmatter text, for source-only entries edited as YAML. */
  rawFrontmatter?: string;
};

/** An entry as it was published at one time. */
export type EntryVersion = {
  /** Names the version: with the entry, all it takes to find it again. */
  commit: string;
  /** ISO 8601. */
  at: string;
  by: VersionAuthor[];
  /** What the commit says it did, for a change made outside the studio. */
  summary: string;
  studio: boolean;
  /** The entry as it was, read only, with its paths as they'd be written where it is now. */
  entry: EntryDocument;
  /** Its top-level values that differ from the version before. */
  changed: string[];
  bodyChanged: boolean;
  /** The entry got a new address or place. */
  moved: boolean;
  /** Nothing is older. */
  first: boolean;
  /** An older version this is the same as: someone restored it. */
  restores?: { commit: string; at: string };
};

/** An entry's versions, newest first. `next` asks for older ones. */
export type EntryHistory = { versions: EntryVersion[]; next?: string };

/** An entry that was deleted, as it last was. */
export type RemovedEntry = {
  id: string;
  path: string;
  title: string;
  commit: string;
  at: string;
  by: VersionAuthor[];
  entry: EntryDocument;
};

export type RemovedEntries = { entries: RemovedEntry[]; next?: string };

/** Brings a deleted entry back where it was, as a version has it. */
export type RestoreEntryRequest = { collection: string; id: string; path: string; commit: string };

export type SaveRequest = {
  collection: string;
  id: string;
  /** The version the edit started from; `null` to create a new entry. */
  version: string | null;
  data?: unknown;
  body?: string;
  /** Source-only entries: the whole frontmatter as YAML text, replacing `data`. */
  rawFrontmatter?: string;
  /** New entries only: the file name or path pattern inside the collection, without extension. */
  slug?: string;
  /**
   * New entries in a tree collection only: the parent page's path in the
   * tree ('' for the top level, spec §6.15.2). The entry goes in that
   * page's folder.
   */
  parent?: string;
  /**
   * New entries in a flat collection only: the folder inside the collection
   * that the entry goes in, one that already holds an entry ('' for none).
   */
  folder?: string;
  /**
   * New entries only: the entry this one is a copy of (Duplicate, spec
   * §10.3). The new file starts as the original's own text, with the copy's
   * values and body spliced in, so its comments, key order and body bytes
   * are kept, and it keeps the original's extension. In a tree collection
   * it goes right after the original among its siblings.
   */
  copyOf?: { id: string };
  /**
   * The cloud's drafts only (DECISIONS.md, "A draft can be unfinished").
   * True: keep it even though the schema's checks refuse its values; the
   * draft then says it isn't finished, and can't be published. False: it's
   * being finished, so a draft that passes stops saying so, even when no
   * byte of it changed. Absent, a save that doesn't pass is refused, as
   * everywhere else.
   */
  unfinished?: boolean;
  /**
   * The version these values were restored from (`EntryVersion.commit`):
   * pictures and files it uses that have been deleted since come back with it.
   */
  restoredFrom?: string;
  /**
   * What to do when the values change the entry's address on the site (its
   * own `slug`, or a field its collection's `url` names), or the ID that
   * reference fields hold (its `slug`, with a page or without one):
   * - `follow` (or absent): links and references to it are rewritten and a
   *   redirect is added, in the same change set, as a page's move does;
   * - `ask`: save nothing, and answer with what would change;
   * - `hold`: the same, without looking through the site for links;
   * - `leave`: save the entry alone, for someone who may not change the rest.
   */
  address?: 'follow' | 'ask' | 'hold' | 'leave';
};

/** An entry's address, and its ID, before and after a save. */
export type AddressChange = {
  /** With base and trailing slash. Both are null when it has no page, or its page stays where it is. */
  from: string | null;
  to: string | null;
  /** Its ID, when that changes and the site has fields that could hold it. */
  id?: { from: string; to: string };
  /** Links in other entries and files that would change. Absent when nobody looked (`hold`). */
  links?: number;
  /** Other entries and files with a reference to it, which would change too. Absent as `links` is. */
  references?: number;
  /** Whether visitors to the old address are sent to the new one: not when it was never public. */
  redirect: boolean;
};

/**
 * Puts an entry of a flat collection with an `orderBy` field right after
 * another (first when `after` is null), by writing the collection's order
 * numbers (DECISIONS.md, "Flat collections are put in order by a number").
 */
export type ReorderEntryRequest = { collection: string; id: string; after: string | null };

export type ReorderEntryResult =
  | {
      ok: true;
      /** The entry's place now, from 1. */
      position: { index: number; of: number };
      /** Every entry whose file was rewritten, so an editor open on one can read it again. */
      changed: string[];
    }
  | { ok: false; reason: 'conflict' | 'error'; message: string };

export type FieldIssue = { path: (string | number)[]; message: string };

export type SaveResponse =
  | {
      ok: true;
      id: string;
      path: string;
      version: string;
      reformatted: boolean;
      /** Kept as an unfinished draft (`SaveRequest.unfinished`): what's still to do. */
      unfinished?: FieldIssue[];
      /** Files brought back with a restored version (`SaveRequest.restoredFrom`), for an undo to take out again. */
      brought?: string[];
      /** Its own links changed with its address too, so the file isn't quite what was sent. */
      rewritten?: boolean;
    }
  /** The save would change the entry's address, and was asked to say so first (`SaveRequest.address`). */
  | { ok: false; reason: 'address'; message: string; change: AddressChange }
  | {
      ok: false;
      reason: 'invalid';
      issues: FieldIssue[];
      /** Problems in the body that would stop the site from building (spec §6.5.1). */
      bodyIssues?: BodyIssue[];
    }
  | { ok: false; reason: 'conflict'; message: string }
  | { ok: false; reason: 'error'; message: string };

export type MediaItem = {
  /** Site-relative POSIX path. */
  path: string;
  size: number;
  /**
   * The file's git blob SHA, for duplicate detection on upload (spec §6.6.6):
   * a content hash every storage mode already has, so listing media reads no file.
   */
  hash: string;
  /** The file's version (git blob SHA), for a delete that must not race an edit. */
  version?: string;
  /** Last change time, ISO 8601, when the back end knows it. */
  modifiedAt?: string;
  /** Entries whose files mention this path ("Used on"). */
  usedBy: { collection: string; id: string; title: string }[];
  /** The site's own code may use it (a logo in its header), so the studio never deletes it. */
  usedBySite?: boolean;
};

export type UploadResponse =
  { ok: true; path: string; reused: boolean } | { ok: false; message: string };

/** Decodes an entry's data as an object (an empty object when it isn't one). */
export function decodeData(value: unknown): DataObject {
  const decoded = decodeValue(value);
  return isPlainObject(decoded) ? decoded : {};
}
