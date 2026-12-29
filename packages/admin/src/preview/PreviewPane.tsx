import type { PreviewPageMessage, PreviewResponse, PreviewStudioMessage } from '@vespercms/core';
import { Button, ToggleButton } from '@vespercms/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { navigate, parseRoute } from '../app/router.ts';
import { useMeasure } from '../app/Screen.tsx';
import { useCopy } from './copy.ts';
import { onPreviewChange, previewState, setChosen, usePreview } from './store.ts';

/*
 * The site's own page beside the entry's form (spec §6.12, §10.3), where a
 * click on its text opens that text's field. It takes the lists' place
 * while it's on: the form and the page, never three columns.
 *
 * In local mode the page is on the studio's own origin. In the cloud it's a
 * private running copy of the site, on an origin of its own (copy.ts).
 */

/** The page is drawn as wide as a small desktop and scaled to fit, or as a phone. */
const DESKTOP = 1200;
const PHONE = 390;
/** How long a page may take to say it's ready once it has loaded. */
const SILENT_AFTER = 5000;

export function PreviewPane() {
  const { siteUrl = '/', siteName, cloud } = useStudio();
  const { copy, again } = useCopy(cloud?.client ?? null);
  const origin = copy.state === 'ready' ? copy.origin : null;
  const enter = copy.state === 'ready' ? copy.enter : undefined;
  const frame = useRef<HTMLIFrameElement>(null);
  const [editing, setEditing] = useState(true);
  const [phone, setPhone] = useState(false);
  const [page, setPage] = useState<{ fields: number; unmarked: boolean } | null>(null);
  const [widthRef, width] = useMeasure('width', DESKTOP);
  const [heightRef, height] = useMeasure('height', 800);
  const room = useCallback(
    (element: HTMLElement | null) => {
      widthRef(element);
      heightRef(element);
    },
    [widthRef, heightRef],
  );

  /** Whether the frame holds a page that listens: until it says so, it may still be blank. */
  const heard = useRef(false);
  const send = useCallback(
    (message: PreviewStudioMessage) => {
      if (origin !== null && heard.current)
        frame.current?.contentWindow?.postMessage(message, origin);
    },
    [origin],
  );

  // The page follows the entry someone opens from a list or a link. Choosing
  // text on the page opens an entry too, and then the page stays. The frame is
  // sent there directly, replacing its page, so the browser's Back stays the studio's.
  const key = usePreview(({ entry }) => (entry ? `${entry.collection}\n${entry.id}` : null));
  const url = usePreview(({ entry }) => entry?.url ?? null);
  /** The entry and address last followed, and the entry chosen on the page itself. */
  const followed = useRef<string | null>(null);
  const fromPage = useRef<string | null>(null);
  /** The page in the frame, links followed in it included. */
  const shown = useRef<string | null>(null);
  /** The way in already used: a new copy, or a new sign-in to it, starts from the entry's page. */
  const entered = useRef<string | null>(null);
  useEffect(() => {
    if (key === null || origin === null) return;
    const way = enter ?? origin;
    if (entered.current !== way) {
      followed.current = null;
      shown.current = null;
      heard.current = false;
    }
    // With the address, because a function-form one is worked out a moment after the entry opens.
    const now = `${key}\n${url ?? ''}`;
    if (followed.current === now) return;
    followed.current = now;
    if (fromPage.current === key && shown.current !== null) return;
    fromPage.current = null;
    // An entry with no page of its own keeps the page that's there, or starts at the home page.
    const page = url ?? (shown.current === null ? siteUrl : null);
    if (page === null) return;
    // The path alone: in the cloud an entry's address is the live site's.
    const { pathname, search } = new URL(page, origin);
    const next = pathname + search;
    if (next === shown.current) return;
    shown.current = next;
    const first = entered.current !== way && enter !== undefined;
    entered.current = way;
    frame.current?.contentWindow?.location.replace(
      first ? `${enter}&to=${encodeURIComponent(next)}` : new URL(next, origin).href,
    );
  }, [key, url, siteUrl, origin, enter]);

  // Sent as it's typed, without drawing this pane again.
  const sendText = useCallback(() => {
    const now = previewState().entry;
    if (!now) return;
    send({
      vesper: 'preview-text',
      collection: now.collection,
      id: now.id,
      text: now.text,
      saved: now.saved,
    });
  }, [send]);
  useEffect(() => {
    let last = previewState().entry;
    sendText();
    return onPreviewChange(() => {
      const { entry } = previewState();
      if (entry === last) return;
      last = entry;
      sendText();
    });
  }, [sendText]);
  const mode = useRef(editing);
  useEffect(() => {
    mode.current = editing;
    send({ vesper: 'preview-mode', edit: editing });
  }, [editing, send]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<PreviewPageMessage | null>) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return;
      const message = event.data;
      if (message?.vesper === 'preview-ready') {
        heard.current = true;
        shown.current = message.path;
        setPage({ fields: message.fields, unmarked: message.unmarked });
        send({ vesper: 'preview-mode', edit: mode.current });
        sendText();
      } else if (message?.vesper === 'preview-edit') {
        const { field, text } = message;
        setChosen({ field, ...(text !== undefined ? { text } : {}) });
        const route = parseRoute(window.location.hash);
        const open =
          route.screen === 'edit' && route.collection === field.collection && route.id === field.id;
        if (!open) {
          fromPage.current = `${field.collection}\n${field.id}`;
          navigate({ screen: 'edit', collection: field.collection, id: field.id });
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
    };
  }, [send, sendText, origin]);

  // A copy of a site on an older Vesper shows its pages, but never says it's ready.
  const [silent, setSilent] = useState(false);
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(waiting.current);
    },
    [],
  );
  const onLoad = () => {
    clearTimeout(waiting.current);
    setSilent(false);
    if (cloud && shown.current !== null && page === null)
      waiting.current = setTimeout(() => {
        setSilent(true);
      }, SILENT_AFTER);
  };

  const drawn = phone ? PHONE : Math.max(DESKTOP, width);
  const scale = Math.min(1, width / drawn);
  const note = page?.unmarked
    ? 'This page can’t be clicked to edit: its code needs its text exactly as written.'
    : page?.fields === 0
      ? 'Nothing on this page can be clicked to edit.'
      : page === null && silent
        ? 'This page can’t be clicked to edit. The site may need a newer version of Vesper.'
        : null;

  return (
    <section
      aria-label="Preview"
      data-pane="preview"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface-sunken"
      style={{ paddingTop: 'var(--studio-bar, 0px)' }}
    >
      <div className="flex min-h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-4 py-2">
        <h2 className="min-w-0 flex-1 truncate text-label text-content">Preview</h2>
        <ToggleButton isSelected={editing} onChange={setEditing}>
          Click to edit
        </ToggleButton>
        <ToggleButton isSelected={phone} onChange={setPhone}>
          Phone size
        </ToggleButton>
      </div>
      {note && copy.state === 'ready' && (
        <p role="status" className="px-4 py-2 text-small text-content-muted">
          {note}
        </p>
      )}
      {copy.state !== 'ready' && (
        <div className="flex flex-col items-start gap-3 p-4">
          <p role="status">{copyWords(copy)}</p>
          {copy.state !== 'starting' && <Button onPress={again}>Start the preview again</Button>}
        </div>
      )}
      <div ref={room} className="relative min-h-0 flex-1 overflow-clip">
        <iframe
          ref={frame}
          onLoad={onLoad}
          hidden={copy.state !== 'ready'}
          title={`Preview of ${siteName}`}
          className="absolute top-0 border-0 bg-surface-raised"
          style={{
            width: drawn,
            height: height / scale,
            left: Math.max(0, (width - drawn * scale) / 2),
            transform: `scale(${String(scale)})`,
            transformOrigin: '0 0',
          }}
        />
      </div>
    </section>
  );
}

/** What's happening while there's no page to show. */
function copyWords(copy: Exclude<PreviewResponse, { state: 'ready' }>): string {
  if (copy.state === 'failed') return copy.message;
  if (copy.state === 'off') return 'The preview stopped because nobody was using it.';
  return copy.step === 'installing'
    ? 'Getting your site ready to preview. The first time takes a minute or so.'
    : 'Opening the preview. This takes a few seconds.';
}
