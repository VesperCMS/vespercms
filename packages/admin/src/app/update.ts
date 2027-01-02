import { useSyncExternalStore } from 'react';

/*
 * Whether the hosted studio has been updated since this page was opened
 * (DECISIONS.md, "An open studio notices it was updated"). Each build has an
 * ID, in its main script and in `build.json` beside it: when the two differ,
 * this page is an older studio, whose files that aren't loaded yet are gone.
 */

/** How often a studio in view asks. */
const EVERY = 5 * 60_000;
/** Coming back to the tab, or several things failing at once, asks no oftener than this. */
const LEAST = 10_000;
/**
 * A difference is asked about again before it's believed. For most of a
 * minute after an update, some of its files still answer 404, and one place
 * may answer with the old build and another with the new.
 */
const SETTLE = 60_000;

export type UpdateState = {
  /** There's a newer studio to load. */
  ready: boolean;
  /** Part of this one couldn't be loaded, and a newer one is why. */
  broken: boolean;
};

const CURRENT: UpdateState = { ready: false, broken: false };

/** A browser's error for a script it couldn't load, in Chrome's, Firefox's and Safari's words. */
export function isLoadError(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|importing a module script failed|unable to preload css/i.test(
      error.message,
    )
  );
}

export class UpdateCheck {
  private state = CURRENT;
  private readonly listeners = new Set<() => void>();
  private readonly build: string;
  private readonly latest: () => Promise<string | null>;
  private asking = false;
  private askedAt = -Infinity;
  private settling: ReturnType<typeof setTimeout> | undefined;
  /** The build that differed the last time it was asked about. */
  private seen: string | null = null;
  private failed = false;

  /** `latest` answers the build being served now, or null when that can't be told. */
  constructor(build: string, latest: () => Promise<string | null>) {
    this.build = build;
    this.latest = latest;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  get = (): UpdateState => this.state;

  private set(state: UpdateState): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }

  /** Part of the studio couldn't be loaded: a newer build is then reason enough to say so at once. */
  loadFailed(): void {
    this.failed = true;
    if (this.state.ready) {
      if (!this.state.broken) this.set({ ready: true, broken: true });
      return;
    }
    void this.ask();
  }

  /** Asks, unless it just did. */
  check(): void {
    if (this.state.ready || Date.now() - this.askedAt < LEAST) return;
    void this.ask();
  }

  private async ask(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    this.askedAt = Date.now();
    const latest = await this.latest().catch(() => null);
    this.asking = false;
    if (latest === null) return;
    if (latest === this.build) {
      // The file failed for a reason of its own, such as a lost connection.
      this.seen = null;
      this.failed = false;
      return;
    }
    if (this.failed || this.seen === latest) {
      clearTimeout(this.settling);
      this.set({ ready: true, broken: this.failed });
      return;
    }
    this.seen = latest;
    clearTimeout(this.settling);
    this.settling = setTimeout(() => void this.ask(), SETTLE);
  }

  /** Asks while the studio is in view, and as it comes back into view. Returns the way to stop. */
  start(): () => void {
    const whenSeen = () => {
      if (document.visibilityState === 'visible') this.check();
    };
    document.addEventListener('visibilitychange', whenSeen);
    const timer = setInterval(whenSeen, EVERY);
    return () => {
      document.removeEventListener('visibilitychange', whenSeen);
      clearInterval(timer);
      clearTimeout(this.settling);
    };
  }
}

/** This page's own check: only the hosted studio has one. */
let current: UpdateCheck | null = null;

export function watchForUpdates(build: string, url: string): () => void {
  const check = new UpdateCheck(build, async () => {
    const response = await fetch(url, { cache: 'no-store' });
    const answer = response.ok ? ((await response.json()) as { build?: unknown }) : null;
    return typeof answer?.build === 'string' ? answer.build : null;
  });
  current = check;
  const stop = check.start();
  return () => {
    stop();
    if (current === check) current = null;
  };
}

/** Something happened that an update would explain. Nothing in a studio that isn't hosted. */
export function checkForUpdate(): void {
  current?.check();
}

/** Tells the check of an error, if it's a file of the studio's that couldn't be loaded. */
export function noteLoadError(error: unknown): void {
  if (isLoadError(error)) current?.loadFailed();
}

const never = () => () => undefined;
export function useUpdate(): UpdateState {
  return useSyncExternalStore(current?.subscribe ?? never, current?.get ?? (() => CURRENT));
}
