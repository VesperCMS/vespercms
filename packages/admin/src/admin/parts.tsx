import { Button, Link } from '@vespercms/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { setLeaveGuard } from '../app/router.ts';
import { openWindow } from './confirm.tsx';

/* What Admin's settings are built from. */

/** Terms and what they are, one under the other. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="flex flex-col gap-4">{children}</dl>;
}
export function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-small text-content-muted">{term}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}

/** Asks before a change that isn't saved is left. */
export function useUnsaved(changed: boolean): void {
  const now = useRef(changed);
  useEffect(() => {
    now.current = changed;
  });
  useEffect(() => setLeaveGuard(() => now.current), []);
}

export type Saving = {
  busy: boolean;
  said: string;
  failed: string | null;
  say: (words: string) => void;
  /** Does the work, then says so, or why not. Resolves true when it was done. */
  save: (work: () => Promise<unknown>, done: string) => Promise<boolean>;
  fail: (message: string | null) => void;
};

export function useSaving(): Saving {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  return {
    busy,
    said,
    failed,
    say: setSaid,
    fail: setFailed,
    save: async (work, done) => {
      setBusy(true);
      setSaid('');
      setFailed(null);
      try {
        await work();
        setSaid(done);
        return true;
      } catch (error) {
        setFailed(error instanceof Error ? error.message : String(error));
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}

/** How the last save went. The live region stays while it's empty, so what comes into it is read out. */
export function Said({ said, failed }: Pick<Saving, 'said' | 'failed'>) {
  return (
    <>
      <p role="status" className={said ? undefined : 'sr-only'}>
        {said}
      </p>
      {failed !== null && (
        <p role="alert" className="text-danger">
          {failed}
        </p>
      )}
    </>
  );
}

/**
 * A button for what's set on Vesper's own page, never here: it opens in a
 * window, and `onDone` hears once `at`, what the page changes, is different.
 */
export function WindowButton({
  url,
  at,
  onDone,
  children,
}: {
  url: string;
  at: string | null;
  onDone: () => void;
  children: string;
}) {
  const [from, setFrom] = useState<{ at: string | null } | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const finished = from !== null && from.at !== at;
  useEffect(() => {
    if (finished) done.current();
  }, [finished]);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        onPress={() => {
          setFrom({ at });
          const opened = openWindow();
          if (opened) opened.location.href = url;
        }}
      >
        {children}
      </Button>
      <p role="status" className="text-small text-content-muted">
        {from && !finished && (
          <>
            Vesper’s window is open. This page follows once you’ve saved there.{' '}
            <Link href={url} target="_blank" rel="noopener">
              Open it in a tab
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
