import { useLayoutEffect, useRef, type FocusEvent, type RefObject } from 'react';

/** Ids React and React Aria make up; a control drawn again gets a new one. */
const MADE_UP = /^(react-aria|_r_|«|:r)/;

const nameOf = (element: Element) =>
  element.getAttribute('aria-label') ?? element.textContent.trim();

/** The control in `within` that stands for one that was drawn again, or null. */
export function standIn(gone: HTMLElement, within: HTMLElement): HTMLElement | null {
  if (gone.id && !MADE_UP.test(gone.id)) {
    const same = document.getElementById(gone.id);
    return same && within.contains(same) ? same : null;
  }
  const role = gone.getAttribute('role');
  const name = nameOf(gone);
  if (!name) return null;
  const selector = role ? `[role="${role}"]` : gone.tagName.toLowerCase();
  const alike = [...within.querySelectorAll<HTMLElement>(selector)].filter(
    (element) => nameOf(element) === name && !element.closest('[hidden]'),
  );
  // Two alike (two items' "Open") can't be told apart, and the wrong one is worse than none.
  return alike.length === 1 ? (alike[0] ?? null) : null;
}

/**
 * Keeps focus as the window crosses between panes and one screen, as it does
 * when someone zooms in. The two are different elements, so the focused one is
 * removed, and the keyboard would start again from the top of the page. Focus
 * goes to the control's stand-in, or to the heading where there's none.
 */
export function useKeepFocus(shell: RefObject<HTMLElement | null>, wide: boolean) {
  const last = useRef<HTMLElement | null>(null);
  const before = useRef(wide);
  useLayoutEffect(() => {
    if (before.current === wide) return;
    before.current = wide;
    const gone = last.current;
    // React sends no blur for an element it removes, so `last` still names it.
    if (!gone || gone.isConnected) return;
    // React Aria draws tabs and lists in a second pass, straight after this one.
    // A microtask waits for it, and still runs before the next key press.
    queueMicrotask(() => {
      if (!shell.current || document.activeElement !== document.body) return;
      const heading = [...shell.current.querySelectorAll<HTMLElement>('h1')].find(
        (element) => !element.closest('[hidden]'),
      );
      (standIn(gone, shell.current) ?? heading)?.focus({ preventScroll: true });
    });
  }, [shell, wide]);
  return {
    onFocus: (event: FocusEvent<HTMLElement>) => {
      last.current = event.target;
    },
    onBlur: () => {
      last.current = null;
    },
  };
}
