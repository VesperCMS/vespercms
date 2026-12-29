import type { DataObject } from '@vespercms/core';
import { formHtml, readSubmission, type FormIssue } from '@vespercms/core/forms';
import { Button, ToggleButton } from '@vespercms/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MailPreview, type MailMode, type MailState } from './MailPreview.tsx';
import { useFormPreview, type FormPreviewState } from './store.ts';

/*
 * The form as people will see it, drawn by core's `formHtml` as `<Form>`
 * draws it, so its questions, order and wording are exact. The site's own
 * styles aren't: the studio doesn't have them (DECISIONS.md, "The builder's
 * preview is core's markup in a frame").
 *
 * "Try it" fills it in as a visitor would, checked by the same
 * `readSubmission`, and sends nothing. "Click to edit" is a picture of every
 * question, the ones that depend on an answer included.
 */

type Mode = 'try' | 'edit';

/** The preview's own look, plain on purpose: a form on a page, in neither the studio's style nor the site's. */
const STYLE = `
  html { color-scheme: inherit; }
  body { position: absolute; inset: 0 0 auto; margin: 0; padding: 1px; font: 16px/1.5 system-ui, sans-serif; color: light-dark(#1c1f1e, #eceeed); background: light-dark(#fff, #1c1f1e); }
  .vesper-form { padding: 24px; }
  .vesper-form-form { display: flex; flex-direction: column; gap: 4px; }
  .vesper-form-field { box-sizing: border-box; min-width: 0; margin: 0; padding: 10px; border: 0; border-radius: 6px; }
  [data-choose] .vesper-form-field, [data-choose] .vesper-form-field * { cursor: pointer; }
  [data-choose] .vesper-form-field:hover { background: light-dark(#f2f4f3, #2a2e2c); }
  .vesper-form-field[data-open] { background: light-dark(#e3efe9, #24382f); }
  .vesper-form-field > label, .vesper-form-choices > legend { display: block; padding: 0; margin: 0 0 6px; font-weight: 600; }
  .vesper-form-check { display: grid; grid-template-columns: auto 1fr; gap: 0 10px; align-items: start; }
  .vesper-form-check > label { margin: 0; font-weight: 400; }
  .vesper-form-check > :not(input, label) { grid-column: 2; }
  .vesper-form-help { margin: 0 0 6px; font-size: 14px; }
  .vesper-form-when { margin: 0 0 6px; font-size: 14px; color: light-dark(#59625e, #b3bbb7); }
  .vesper-form-error { margin: 0 0 6px; font-weight: 600; color: light-dark(#b3261e, #ffb4ab); }
  .vesper-form-summary { margin: 0 10px 12px; padding: 12px 16px; border: 2px solid light-dark(#b3261e, #ffb4ab); border-radius: 4px; }
  .vesper-form-summary h2 { margin: 0 0 6px; font-size: 18px; }
  .vesper-form-summary ul { margin: 0; padding-left: 20px; }
  .vesper-form-summary a { color: inherit; }
  [data-try] .vesper-form-when { display: none; }
  :focus-visible { outline: 2px solid light-dark(#0b57d0, #a8c7fa); outline-offset: 2px; }
  [hidden] { display: none !important; }
  input:not([type=radio], [type=checkbox]), textarea, select { box-sizing: border-box; width: 100%; min-height: 42px; padding: 8px 12px; font: inherit; color: inherit; background: transparent; border: 1px solid light-dark(#7b827f, #8b938f); border-radius: 4px; }
  textarea { min-height: 104px; }
  input[type=radio], input[type=checkbox] { width: 20px; height: 20px; margin: 2px 0 0; }
  .vesper-form-choice { display: flex; gap: 10px; margin: 8px 0 0; }
  .vesper-form-hp, .vesper-form-status:empty { display: none; }
  .vesper-form-submit { align-self: flex-start; margin: 10px; padding: 9px 20px; font: inherit; font-weight: 600; color: light-dark(#fff, #1c1f1e); background: light-dark(#1c1f1e, #eceeed); border: 0; border-radius: 4px; }
  .vesper-form-sent p { margin: 0; font-size: 18px; white-space: pre-line; }
`;

/** Beside the builder, with a header of its own. */
export function FormPreviewPane() {
  const state = useFormPreview();
  const [mode, setMode] = useState<Mode>('try');
  const [mailMode, setMailMode] = useState<MailMode>('person');
  if (!state) return null;
  return (
    <section
      aria-labelledby="form-preview-title"
      data-pane="preview"
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface-sunken"
      style={{ paddingTop: 'var(--studio-bar, 0px)' }}
    >
      <div className="flex min-h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-6 py-2">
        <h2 id="form-preview-title" className="min-w-0 flex-1 truncate text-label text-content">
          Preview
        </h2>
        {state.mail ? (
          <MailModes mode={mailMode} onMode={setMailMode} />
        ) : state.sent ? (
          <span className="text-small text-content-muted">After someone sends it</span>
        ) : (
          state.onChoose && <Modes mode={mode} onMode={setMode} />
        )}
      </div>
      <div
        // A scrolling box must be reachable by keyboard to be read (WCAG 2.1.1).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label={state.mail ? 'The email as it arrives' : 'The form as people see it'}
        className="min-h-0 flex-1 overflow-y-auto p-6 outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus"
      >
        {state.mail ? (
          <MailPreview mail={state.mail} mode={mailMode} />
        ) : (
          <FormPreview state={state} mode={mode} />
        )}
      </div>
    </section>
  );
}

/** On a tab of its own, where there's no header to hold the choice. */
export function PreviewWithMode({ state }: { state: FormPreviewState }) {
  const [mode, setMode] = useState<Mode>('try');
  return (
    <div className="flex flex-col gap-3">
      {!state.sent && state.onChoose && <Modes mode={mode} onMode={setMode} />}
      <FormPreview state={state} mode={mode} />
    </div>
  );
}

/** The two emails, with their choice above them where there's no preview beside the form. */
export function MailWithMode({ mail }: { mail: MailState }) {
  const [mode, setMode] = useState<MailMode>('person');
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-6">
      <h2 className="m-0 text-heading-3 text-content">Preview</h2>
      <MailModes mode={mode} onMode={setMode} />
      <MailPreview mail={mail} mode={mode} />
    </section>
  );
}

function Modes({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <Choices
      label="What the preview does"
      choices={[
        ['try', 'Try it'],
        ['edit', 'Click to edit'],
      ]}
      chosen={mode}
      onChoose={onMode}
    />
  );
}

function MailModes({ mode, onMode }: { mode: MailMode; onMode: (mode: MailMode) => void }) {
  return (
    <Choices
      label="Which email"
      choices={[
        ['person', 'To the sender'],
        ['staff', 'To staff'],
      ]}
      chosen={mode}
      onChoose={onMode}
    />
  );
}

function Choices<T extends string>({
  label,
  choices,
  chosen,
  onChoose,
}: {
  label: string;
  choices: readonly (readonly [T, string])[];
  chosen: T;
  onChoose: (one: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1">
      {choices.map(([id, words]) => (
        <ToggleButton
          key={id}
          isSelected={chosen === id}
          onChange={() => {
            onChoose(id);
          }}
        >
          {words}
        </ToggleButton>
      ))}
    </div>
  );
}

const today = (): string => {
  const now = new Date();
  const two = (part: number) => String(part).padStart(2, '0');
  return `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

function FormPreview({ state, mode }: { state: FormPreviewState; mode: Mode }) {
  const { form, open, onChoose } = state;
  const trying = !state.sent && (mode === 'try' || onChoose === undefined);
  /** What was tried here: kept as the questions change around it. */
  const tried = useRef<{ values: DataObject; issues: FormIssue[] }>({ values: {}, issues: [] });
  const [done, setDone] = useState(false);
  const sent = state.sent || (trying && done);
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(480);
  const choose = useRef(onChoose);
  useEffect(() => {
    choose.current = onChoose;
  });

  /** `paint`, for a click inside what it painted. */
  const draw = useRef<() => void>(() => undefined);
  const paint = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    style(doc);
    // The studio's theme, which a frame's own page doesn't inherit.
    doc.documentElement.style.colorScheme = getComputedStyle(document.documentElement).colorScheme;
    doc.documentElement.lang = document.documentElement.lang || 'en';
    doc.title = form.name;
    doc.body.toggleAttribute('data-choose', !trying && choose.current !== undefined);
    doc.body.toggleAttribute('data-try', trying);
    const fit = () => {
      setHeight(Math.max(120, doc.body.offsetHeight));
    };
    doc.body.innerHTML = formHtml(form, {
      action: '#',
      sentMessage: sent,
      ...(trying ? tried.current : {}),
    });
    if (sent) doc.querySelector('form')?.remove();
    doc.oninput = null;
    doc.onmousedown = null;
    // The studio's shortcuts, such as saving, work with the cursor in the preview too.
    doc.onkeydown = (event) => {
      if (!event.metaKey && !event.ctrlKey) return;
      const { key, code, metaKey, ctrlKey, shiftKey, altKey } = event;
      const again = new KeyboardEvent('keydown', {
        ...{ key, code, metaKey, ctrlKey, shiftKey, altKey },
        bubbles: true,
        cancelable: true,
      });
      if (frame.current?.dispatchEvent(again) === false) event.preventDefault();
    };
    if (trying && !sent) {
      const element = doc.querySelector('form');
      if (!element) return;
      const read = () => {
        const View = doc.defaultView;
        const body = new URLSearchParams();
        for (const [key, value] of new (View ?? window).FormData(element))
          if (typeof value === 'string') body.append(key, value);
        const answer = readSubmission(form, body, { today: today() });
        for (const part of doc.querySelectorAll<HTMLElement>(
          '[data-vesper-field], [data-vesper-group]',
        ))
          part.hidden = answer.hidden.includes(
            part.getAttribute('data-vesper-field') ?? part.getAttribute('data-vesper-group') ?? '',
          );
        fit();
        return answer;
      };
      read();
      doc.oninput = () => {
        tried.current = { ...tried.current, values: read().values };
      };
      // The frame can't send a form, so a click on its button, or Enter in a field, stands for it.
      doc.onclick = (event) => {
        const target = event.target as Element | null;
        const link = target?.closest('a');
        if (link) {
          event.preventDefault();
          doc.getElementById(link.hash.slice(1))?.focus();
        }
        if (!target?.closest('.vesper-form-submit')) return;
        event.preventDefault();
        const { values, issues } = read();
        tried.current = { values, issues };
        if (issues.length === 0) setDone(true);
        else {
          draw.current();
          doc.querySelector<HTMLElement>('.vesper-form-summary')?.focus();
        }
      };
      return;
    }
    // It's a picture of the form: the builder's own questions are the way in by keyboard.
    for (const control of doc.querySelectorAll<HTMLElement>('input, textarea, select, button, div'))
      control.tabIndex = -1;
    for (const field of doc.querySelectorAll('[data-vesper-field]'))
      field.toggleAttribute('data-open', field.getAttribute('data-vesper-field') === open);
    doc.onclick = (event) => {
      event.preventDefault();
      const name = (event.target as Element | null)
        ?.closest('[data-vesper-field]')
        ?.getAttribute('data-vesper-field');
      if (name) choose.current?.(name);
    };
    // A click would otherwise put the cursor in the picture, or open its menu.
    doc.onmousedown = (event) => {
      event.preventDefault();
    };
    fit();
  }, [form, sent, trying, open]);
  useEffect(() => {
    draw.current = paint;
    paint();
  }, [paint]);
  // The width changes the height: a narrower preview wraps more.
  useEffect(() => {
    const element = frame.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const body = element.contentDocument?.body;
      if (body) setHeight(Math.max(120, body.offsetHeight));
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <iframe
        ref={frame}
        // Some browsers put a fresh page in the frame a moment after it's made.
        onLoad={paint}
        title="Preview of the form"
        // No scripts and nowhere to send: it's only drawn, and read by the studio for clicks.
        sandbox="allow-same-origin"
        className="block w-full rounded-md border border-border bg-surface-raised"
        style={{ height: height + 2 }}
      />
      <p className="text-small text-content-muted">
        {trying && !sent && 'Fill it in as a visitor would: nothing is sent. '}
        The questions, order and wording are exact. The site adds its own fonts and colours.
      </p>
      {trying && done && (
        <Button
          className="self-start"
          onPress={() => {
            tried.current = { values: {}, issues: [] };
            setDone(false);
          }}
        >
          Fill it in again
        </Button>
      )}
    </div>
  );
}

/** Styles the frame's page once, through a style sheet object: a site's or studio's policy may refuse a `<style>`. */
function style(doc: Document): void {
  const View = doc.defaultView;
  if (!View || !('adoptedStyleSheets' in doc) || doc.adoptedStyleSheets.length > 0) return;
  try {
    const sheet = new View.CSSStyleSheet();
    sheet.replaceSync(STYLE);
    doc.adoptedStyleSheets = [sheet];
  } catch {
    // Without them it's the browser's own form, which still says what's asked.
  }
}
