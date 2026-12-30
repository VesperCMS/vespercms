import type { ConfirmLink, PeopleChanged } from '@vespercms/core';
import { Button, Link } from '@vespercms/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SitePeople } from '../cloud/site-people.ts';

/*
 * Vesper's window: a small one at the cloud's own address, where what gives
 * someone access is confirmed. The studio can open it and ask how it went,
 * and nothing more (DECISIONS.md, "What gives access is confirmed in
 * Vesper's window").
 */

const EVERY = 2500;

/** Opened as the button is pressed: a browser blocks one that opens after the cloud has answered. */
export function openWindow(): Window | null {
  const opened = window.open('', '_blank', 'popup,width=520,height=680');
  try {
    if (opened) opened.document.body.textContent = 'Opening Vesper…';
  } catch {
    // Only words for a moment: the page that comes says the rest.
  }
  return opened;
}

export type Confirming = {
  /** The change that waits, or null. */
  waiting: ConfirmLink | null;
  /** Why the last one wasn't made. */
  ended: string | null;
  /**
   * Asks for a change. `gives`: it will need the window, so it opens at once.
   * Resolves true when the change was made without one.
   */
  ask: (work: () => Promise<PeopleChanged>, gives: boolean) => Promise<boolean>;
  cancel: () => void;
};

/** Asks for changes, and follows the one that waits until it's confirmed: then `onDone`. */
export function useConfirming(people: SitePeople, onDone: () => void): Confirming {
  const [waiting, setWaiting] = useState<ConfirmLink | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (!waiting) return;
    let live = true;
    let asking = false;
    const look = () => {
      if (asking || document.visibilityState === 'hidden') return;
      asking = true;
      people
        .confirmStatus(waiting.id)
        .then(
          ({ state }) => {
            if (!live || state === 'waiting') return;
            setWaiting(null);
            if (state === 'done') done.current();
            else
              setEnded(
                state === 'cancelled'
                  ? 'Cancelled in Vesper’s window. Nothing has changed.'
                  : 'It wasn’t confirmed within 15 minutes, so nothing has changed. Try again.',
              );
          },
          // A moment offline: the next look tries again.
          () => undefined,
        )
        .finally(() => {
          asking = false;
        });
    };
    const timer = setInterval(look, EVERY);
    // Back from the window, the answer shows at once.
    window.addEventListener('focus', look);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('focus', look);
    };
  }, [people, waiting]);

  const ask = useCallback(async (work: () => Promise<PeopleChanged>, gives: boolean) => {
    setEnded(null);
    const opened = gives ? openWindow() : null;
    let changed: PeopleChanged;
    try {
      changed = await work();
    } catch (error) {
      opened?.close();
      throw error;
    }
    if (!changed.confirm) {
      opened?.close();
      return true;
    }
    if (opened && !opened.closed) opened.location.href = changed.confirm.url;
    setWaiting(changed.confirm);
    return false;
  }, []);

  const cancel = useCallback(() => {
    if (!waiting) return;
    setWaiting(null);
    // It lapses on its own if this doesn't reach the cloud.
    people.cancel(waiting.id).catch(() => undefined);
  }, [people, waiting]);

  return { waiting, ended, ask, cancel };
}

/** In place of the form's buttons while a change waits. */
export function Waiting({ link, onCancel }: { link: ConfirmLink; onCancel: () => void }) {
  const words = useRef<HTMLParagraphElement>(null);
  // The button that was pressed is gone.
  useEffect(() => {
    words.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="flex flex-col items-start gap-4 rounded-md border border-border bg-surface-sunken p-4">
      <p ref={words} tabIndex={-1} className="outline-none">
        Waiting for you to confirm this in Vesper’s window. This page follows once you have.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Link href={link.url} target="_blank" rel="noopener">
          Open the window again
        </Link>
        <Button onPress={onCancel}>Don’t do this</Button>
      </div>
    </div>
  );
}
