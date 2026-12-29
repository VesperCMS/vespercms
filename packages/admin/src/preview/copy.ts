import type { CloudClient, PreviewResponse } from '@vespercms/core';
import { useCallback, useEffect, useState } from 'react';
import { cloudApiError } from '../cloud/connection.ts';

/*
 * The running copy of the site behind the preview. In local mode that's
 * `astro dev` itself, always there and on the studio's own origin. In the
 * cloud it's started the first time someone opens Preview, and stops once
 * nobody has used it for a while.
 */

/** How often a studio waiting for the copy asks again, and how often one showing it checks it's still there. */
const WHILE_STARTING = 1000;
const WHILE_SHOWN = 30_000;

type PreviewClient = Pick<CloudClient, 'openPreview' | 'preview'>;

const local = (): PreviewResponse => ({ state: 'ready', origin: window.location.origin });

export function useCopy(client: PreviewClient | null): {
  copy: PreviewResponse;
  /** Starts it once more, after it stopped or failed. */
  again: () => void;
} {
  const [copy, setCopy] = useState<PreviewResponse>(() =>
    client ? { state: 'starting', step: 'opening' } : local(),
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!client) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = (work: () => Promise<void>, wait: number) => {
      timer = setTimeout(() => void work(), wait);
    };
    const start = async () => {
      const answer = await client.openPreview().catch(failed);
      if (!live) return;
      setCopy(answer);
      if (answer.state === 'starting') later(start, WHILE_STARTING);
      else if (answer.state === 'ready') later(check, WHILE_SHOWN);
    };
    const check = async () => {
      // A failed check says nothing about the copy, so the page stays.
      const answer =
        document.visibilityState === 'visible' ? await client.preview().catch(() => null) : null;
      if (!live) return;
      if (answer && answer.state !== 'ready') setCopy(answer);
      if (answer?.state === 'starting') later(start, WHILE_STARTING);
      else if (!answer || answer.state === 'ready') later(check, WHILE_SHOWN);
    };
    void start();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [client, attempt]);

  const again = useCallback(() => {
    setCopy({ state: 'starting', step: 'opening' });
    setAttempt((n) => n + 1);
  }, []);
  return { copy, again };
}

function failed(error: unknown): PreviewResponse {
  const known = cloudApiError(error);
  return {
    state: 'failed',
    message: known instanceof Error ? known.message : 'The preview couldn’t start.',
  };
}
