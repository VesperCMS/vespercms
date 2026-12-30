import {
  CloudError,
  LIVE_PING,
  LIVE_PING_EVERY,
  LIVE_SILENT_AFTER,
  readLiveMessage,
  type CloudClient,
  type LivePerson,
  type LivePlace,
  type LiveRequest,
  type LiveSocket,
} from '@vespercms/core';

/*
 * The studio's end of the live connection (DECISIONS.md, "Who's here comes
 * over one live connection"): says which entry and field this editor is in,
 * and keeps who else is where for the screens to show. Everything here only
 * adds: without it, or while it's down, the studio works as it does, and
 * asks for new drafts once a minute.
 */

/** A tab out of sight this long leaves; it's back as soon as it's seen. */
const LEAVE_AFTER = 60_000;
/** Nobody's editing an entry they last touched this long ago. */
const IDLE_AFTER = 10 * 60_000;
/** Moving through fields says where it ended, not every one on the way. */
const SAY_AFTER = 200;
/** How often the people are asked for again while someone shows: they may have left without a word. */
const ASK_EVERY = 120_000;
const RETRY_MOST = 60_000;
/** How long a field says who changed it. */
export const CHANGED_FOR = 30_000;

export type OpenLiveSocket = (url: string, protocols: string[]) => Promise<LiveSocket>;

/** Opens the browser's own WebSocket. */
export const openBrowserSocket: OpenLiveSocket = (url, protocols) =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(url, protocols);
    // The cloud may speak the moment it's open, before anyone has asked to listen.
    const early: string[] = [];
    let listener: ((text: string) => void) | null = null;
    socket.addEventListener('message', ({ data }) => {
      if (typeof data !== 'string') return;
      if (listener) listener(data);
      else early.push(data);
    });
    socket.addEventListener('open', () => {
      resolve({
        send: (text) => {
          if (socket.readyState === WebSocket.OPEN) socket.send(text);
        },
        close: () => {
          socket.close();
        },
        onMessage: (listen) => {
          listener = listen;
          for (const text of early.splice(0)) listen(text);
        },
        onClose: (listen) => {
          socket.addEventListener('close', listen);
        },
      });
    });
    socket.addEventListener('error', () => {
      reject(new Error('The live connection didn’t open'));
    });
  });

/** Who saved a change: a draft's `updatedBy`. */
type By = { id: string; name: string };
/** A field someone else's save changed, with their whole name. */
type Recent = { path: string; field: string; by: By };

export class LivePeople {
  private readonly client: CloudClient;
  private readonly userId: string;
  private readonly open: OpenLiveSocket;
  private readonly onChanged: (version: string | null) => void;
  private readonly listeners = new Set<() => void>();
  private everyone: readonly LivePerson[] = [];
  private recent: readonly Recent[] = [];
  /** Where this editor is, by form: a second pane has a form of its own, and the last one used counts. */
  private readonly places = new Map<string, LivePlace>();
  private socket: LiveSocket | null = null;
  private started = false;
  private opening = false;
  private failures = 0;
  /** The connection was up before: what changed while it was down has to be asked for. */
  private dropped = false;
  private idle = false;
  private said = 'null';
  private heardAt = 0;
  private saying: ReturnType<typeof setTimeout> | undefined;
  private retrying: ReturnType<typeof setTimeout> | undefined;
  private leaving: ReturnType<typeof setTimeout> | undefined;
  private idling: ReturnType<typeof setTimeout> | undefined;

  constructor(options: {
    client: CloudClient;
    userId: string;
    /** Drafts changed: `version` is theirs now, or null when that isn't known. */
    onChanged: (version: string | null) => void;
    open?: OpenLiveSocket;
  }) {
    this.client = options.client;
    this.userId = options.userId;
    this.onChanged = options.onChanged;
    this.open = options.open ?? openBrowserSocket;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Everyone else with an entry open: the same array until something changes. */
  people = (): readonly LivePerson[] => this.everyone;
  /** The fields someone else's save just changed. */
  changes = (): readonly Recent[] => this.recent;
  /** Where this editor is. */
  here = (): LivePlace | null => [...this.places.values()].at(-1) ?? null;

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /**
   * Where the editor is in the form named `form`, or null when it closes.
   * `used` makes it the last one used; leaving a field doesn't, since the
   * cursor may be on its way to the form beside it.
   */
  at(form: string, place: LivePlace | null, used = true): void {
    if (used || !place) this.places.delete(form);
    if (place) this.places.set(form, place);
    this.emit();
    this.say();
  }

  /** Someone's save changed these fields of an open entry: each says so for a while. */
  changed(path: string, fields: readonly string[], by: By): void {
    const added = fields.map((field) => ({ path, field, by }));
    const same = (one: Recent) => one.path === path && fields.includes(one.field);
    this.recent = [...this.recent.filter((one) => !same(one)), ...added];
    this.emit();
    setTimeout(() => {
      this.recent = this.recent.filter((one) => !added.includes(one));
      this.emit();
    }, CHANGED_FOR);
  }

  /** Connects while the studio is in view, and stays connected. Returns the way to stop. */
  start(): () => void {
    this.started = true;
    const onVisibility = () => {
      clearTimeout(this.leaving);
      if (document.visibilityState === 'visible') this.connect();
      else {
        this.leaving = setTimeout(() => {
          this.close();
        }, LEAVE_AFTER);
      }
    };
    const onUse = () => {
      clearTimeout(this.idling);
      this.idling = setTimeout(() => {
        this.idle = true;
        this.say();
      }, IDLE_AFTER);
      if (!this.idle) return;
      this.idle = false;
      this.say();
    };
    const ping = setInterval(() => {
      if (!this.socket) return;
      if (Date.now() - this.heardAt > LIVE_SILENT_AFTER) this.lost();
      else this.socket.send(LIVE_PING);
    }, LIVE_PING_EVERY);
    const ask = setInterval(() => {
      if (this.everyone.length > 0) this.send({ type: 'who' });
    }, ASK_EVERY);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onUse, true);
    window.addEventListener('pointerdown', onUse, true);
    onUse();
    if (document.visibilityState === 'visible') this.connect();
    return () => {
      this.started = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onUse, true);
      window.removeEventListener('pointerdown', onUse, true);
      clearInterval(ping);
      clearInterval(ask);
      for (const timer of [this.saying, this.retrying, this.leaving, this.idling])
        clearTimeout(timer);
      this.close();
    };
  }

  private send(request: LiveRequest): void {
    this.socket?.send(JSON.stringify(request));
  }

  private say(): void {
    clearTimeout(this.saying);
    this.saying = setTimeout(() => {
      const place = this.idle ? null : this.here();
      const saying = JSON.stringify(place);
      if (!this.socket || saying === this.said) return;
      this.said = saying;
      this.send({ type: 'here', place });
    }, SAY_AFTER);
  }

  private connect(): void {
    if (!this.started || this.socket || this.opening) return;
    this.opening = true;
    clearTimeout(this.retrying);
    void this.client
      .live()
      .then(({ url, protocols }) => this.open(url, protocols))
      .then(
        (socket) => {
          this.opening = false;
          if (!this.started || document.visibilityState === 'hidden') {
            socket.close();
            return;
          }
          this.joined(socket);
        },
        (error: unknown) => {
          this.opening = false;
          // A cloud without it, or a sign-in that ended: the rest of the studio says what's wrong.
          const refused = error instanceof CloudError && [401, 403, 404].includes(error.status);
          if (!refused) this.retry();
        },
      );
  }

  private joined(socket: LiveSocket): void {
    this.socket = socket;
    this.failures = 0;
    this.heardAt = Date.now();
    this.said = 'null';
    socket.onClose(() => {
      if (this.socket === socket) this.lost();
    });
    socket.onMessage((text) => {
      if (this.socket !== socket) return;
      this.heardAt = Date.now();
      const message = readLiveMessage(text);
      if (message?.type === 'changed') this.onChanged(message.version);
      if (message?.type === 'people') {
        // The same person's other window isn't somebody else.
        this.show(message.people.filter((person) => person.user.id !== this.userId));
      }
    });
    if (this.dropped) this.onChanged(null);
    this.dropped = false;
    this.say();
  }

  private show(people: readonly LivePerson[]): void {
    if (JSON.stringify(people) === JSON.stringify(this.everyone)) return;
    this.everyone = people;
    this.emit();
  }

  private close(): void {
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    this.dropped = true;
    socket.close();
    this.show([]);
  }

  private lost(): void {
    this.close();
    this.retry();
  }

  /** Tries again, waiting longer each time, and not at the same moment as every other studio. */
  private retry(): void {
    if (!this.started || document.visibilityState === 'hidden') return;
    const wait = Math.min(RETRY_MOST, 1_000 * 2 ** this.failures++);
    clearTimeout(this.retrying);
    this.retrying = setTimeout(
      () => {
        this.connect();
      },
      wait * (0.5 + Math.random() / 2),
    );
  }
}
