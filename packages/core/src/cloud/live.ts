import type { CloudUser } from './protocol.ts';

/*
 * Who's here (DECISIONS.md, "Who's here comes over one live connection"):
 * a studio keeps one WebSocket to its site, says over it which entry and
 * field its editor is in, and hears who else is where, and that drafts
 * changed. It carries nobody's words: a change is read as it always is,
 * from `GET /drafts`.
 *
 * A browser can't send a DPoP proof with a WebSocket, so the way in is a
 * ticket: `POST /sites/{site}/live`, proven like every other request,
 * answers with one that opens `GET /sites/{site}/live` once, within
 * seconds. The ticket travels as a subprotocol, never in the address,
 * which logs keep.
 *
 * What both clouds decide alike is here, so the fake and the real one can't
 * differ. The studio asks with `ping` as plain text and hears `pong`.
 */

/** The subprotocol the cloud answers with. The studio offers it, then its ticket. */
export const LIVE_PROTOCOL = 'vesper.live.1';
/** What keeps a connection known to be alive, and its answer. Plain text, so the cloud can answer without waking. */
export const LIVE_PING = 'ping';
export const LIVE_PONG = 'pong';
/** How often the studio pings. */
export const LIVE_PING_EVERY = 30_000;
/** A connection silent this long is gone: a laptop closed, or a network that went away without a word. */
export const LIVE_SILENT_AFTER = 80_000;
/** How long a ticket works. */
export const LIVE_TICKET_MS = 30_000;

/** `POST /sites/{site}/live`. */
export type LiveTicket = { ticket: string };

/** Where someone is in the studio: an entry, by its file, and the field they're in. */
export type LivePlace = {
  /** The entry's file, from the site's root. */
  path: string;
  /** The key of the top-level field with the cursor in it; `''` is the body. */
  field?: string;
  /** False for someone who can only look at the entry. */
  editing: boolean;
};

export type LivePerson = {
  /** The connection's: one person can have the studio open twice. */
  id: string;
  user: Pick<CloudUser, 'id' | 'name' | 'avatar'>;
  place: LivePlace;
};

/** What the studio sends. `who` asks for the people again, for anyone who left without a word. */
export type LiveRequest = { type: 'here'; place: LivePlace | null } | { type: 'who' };

/** What the cloud sends. */
export type LiveMessage =
  /** Everyone else who has an entry open, whole each time. */
  | { type: 'people'; people: LivePerson[] }
  /** Drafts or reviews changed. `version` is the drafts', for a studio that already has them. */
  | { type: 'changed'; version: string };

/** One connection as the cloud keeps it. */
export type LiveConnection = Omit<LivePerson, 'place'> & { place: LivePlace | null };

/** One end of the WebSocket, whichever runtime opened it. */
export type LiveSocket = {
  send: (text: string) => void;
  close: () => void;
  onMessage: (listener: (text: string) => void) => void;
  onClose: (listener: () => void) => void;
};

const MAX_MESSAGE = 4096;
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;

/** Reads what a studio sent, or null for anything that isn't a request it can make. */
export function readLiveRequest(message: unknown): LiveRequest | null {
  if (!text(message, MAX_MESSAGE)) return null;
  const value = parsed(message);
  if (value?.type === 'who') return { type: 'who' };
  if (value?.type !== 'here') return null;
  if (value.place === null) return { type: 'here', place: null };
  const place: Partial<Record<keyof LivePlace, unknown>> | undefined = value.place;
  if (typeof place !== 'object' || !text(place.path, 1024) || place.path === '') return null;
  if (place.field !== undefined && !text(place.field, 200)) return null;
  return {
    type: 'here',
    place: {
      path: place.path,
      ...(place.field !== undefined ? { field: place.field } : {}),
      editing: place.editing === true,
    },
  };
}

/** Reads what the cloud sent, or null for a kind this studio doesn't know. */
export function readLiveMessage(message: unknown): LiveMessage | null {
  if (typeof message !== 'string') return null;
  const value = parsed(message);
  if (value?.type === 'people' && Array.isArray(value.people)) {
    return { type: 'people', people: value.people as LivePerson[] };
  }
  if (value?.type === 'changed' && typeof value.version === 'string') {
    return { type: 'changed', version: value.version };
  }
  return null;
}

/** What a connection is told: everyone else with an entry open, never itself. */
export function peopleFor(id: string, connections: readonly LiveConnection[]): LivePerson[] {
  return connections.flatMap(({ id: other, user, place }) =>
    other !== id && place ? [{ id: other, user, place }] : [],
  );
}

function parsed(message: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(message);
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
