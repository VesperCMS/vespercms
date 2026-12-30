import type { CloudClient, PreviewResponse } from '@vespercms/core';
import { useCallback, useEffect, useState } from 'react';
import { cloudApiError } from '../cloud/connection.ts';

/*
 * The running copy of the site behind the preview. In local mode that's
 * `astro dev` itself, always there and on the studio's own origin. In the
 * cloud it's started when someone presses Preview, shows the site's published
 * pages until it's up, and stops once nobody has used it for a while.
 */

/** How often a studio waiting for the copy asks again, and how often one showing it checks it's still there. */
const WHILE_STARTING = 1000;
const WHILE_SHOWN = 30_000;

type PreviewClient = Pick<CloudClient, 'openPreview' | 'preview'>;

const local = (): PreviewResponse => ({ state: 'ready', origin: window.location.origin });

type Published = { origin: string; enter: string };

export function useCopy(client: PreviewClient | null): {
  copy: PreviewResponse;
  /** The site's published pages, to show until the copy's own page has loaded. */
  published: Published | null;
  /** Starts it once more, after it stopped or failed. */
  again: () => void;
} {
  const [copy, setCopy] = useState<PreviewResponse>(() =>
    client ? { state: 'starting', step: 'opening' } : local(),
  );
  const [published, setPublished] = useState<Published | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!client) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = (work: () => Promise<void>, wait: number) => {
      timer = setTimeout(() => void work(), wait);
    };
    const show = (answer: PreviewResponse) => {
      setCopy(answer);
      // The first way in stays: a second would load the page being read again.
      if (answer.state === 'starting') setPublished((held) => held ?? answer.published ?? null);
      else if (answer.state !== 'ready') setPublished(null);
    };
    const start = async () => {
      const answer = await client.openPreview().catch(failed);
      if (!live) return;
      show(answer);
      if (answer.state === 'starting') later(watch, WHILE_STARTING);
      else if (answer.state === 'ready') later(check, WHILE_SHOWN);
    };
    // Only looks: asking to open it again would start a copy that failed over and over.
    const watch = async () => {
      const answer = await client.preview().catch(() => null);
      if (!live) return;
      if (answer?.state === 'ready') return start();
      if (answer) show(answer);
      if (!answer || answer.state === 'starting') later(watch, WHILE_STARTING);
    };
    const check = async () => {
      // A failed check says nothing about the copy, so the page stays.
      const answer =
        document.visibilityState === 'visible' ? await client.preview().catch(() => null) : null;
      if (!live) return;
      if (answer?.state === 'starting') {
        // Someone else's studio started it again: a way in to what it shows meanwhile.
        setPublished(null);
        return start();
      }
      if (answer && answer.state !== 'ready') show(answer);
      else later(check, WHILE_SHOWN);
    };
    void start();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [client, attempt]);

  const again = useCallback(() => {
    setCopy({ state: 'starting', step: 'opening' });
    setPublished(null);
    setAttempt((n) => n + 1);
  }, []);
  return { copy, published, again };
}

function failed(error: unknown): PreviewResponse {
  const known = cloudApiError(error);
  return {
    state: 'failed',
    message: known instanceof Error ? known.message : 'The preview couldn’t start.',
  };
}
