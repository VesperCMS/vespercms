import type { Page } from '@playwright/test';

/*
 * Keys whose meaning depends on the platform the browser runs on. Chromium
 * on a Mac follows macOS: Home and End scroll without moving the caret,
 * Control+A goes to the line's start, and select all, cut, paste and save
 * are on Command. Off a Mac these are the keys an editor presses there.
 * The check matches the one Playwright uses to resolve `ControlOrMeta`.
 *
 * A Mac's line keys here are Control+A and Control+E, macOS's own text
 * bindings, which Tiptap's Mac keymap turns into selectTextblockStart and
 * End. ⌘← and ⌘→ go to the visual line's ends instead; markdoc.spec.ts
 * presses them, and ⇧⌘← and ⇧⌘→, beside chips in tests of their own.
 */
const mac = process.platform === 'darwin';

export const keys = {
  /** The caret to the start of its line. */
  lineStart: mac ? 'Control+a' : 'Home',
  /** The caret to the end of its line. */
  lineEnd: mac ? 'Control+e' : 'End',
  /** The caret to the end of the whole text. */
  textEnd: mac ? 'Meta+ArrowDown' : 'Control+End',
  selectAll: 'ControlOrMeta+a',
  cut: 'ControlOrMeta+x',
  paste: 'ControlOrMeta+v',
  save: 'ControlOrMeta+s',
} as const;

/**
 * Presses a key that moves the caret (`keys.lineStart`, `keys.lineEnd`) and
 * waits for its selectionchange. Off a Mac the browser moves it, and
 * ProseMirror learns of native caret moves from that event; a paste or arrow
 * key sent before it lands would act on the old caret.
 */
export async function moveCaret(page: Page, key: string) {
  await page.evaluate(() => {
    const scope = window as { caretMoved?: Promise<void> };
    scope.caretMoved = new Promise((resolve) => {
      document.addEventListener('selectionchange', () => setTimeout(resolve, 0), { once: true });
      setTimeout(resolve, 2000);
    });
  });
  await page.keyboard.press(key);
  await page.evaluate(() => (window as { caretMoved?: Promise<void> }).caretMoved);
}
