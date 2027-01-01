import type { Editor } from '@tiptap/core';
import { cx } from '@vespercms/ui';
import { createContext } from 'react';
import type { LinkKind } from './link-places.ts';

/*
 * A list of one-line Markdown texts, edited as lines: one frame, one toolbar
 * for whichever line is being typed in, and the keys that go between them
 * (DECISIONS.md, "A list of short texts is edited as lines"). The list keeps
 * the lines; each line's editor says here what it can do, and asks for what
 * only the list can.
 */

/** A line's editor, as the list and its toolbar reach it. */
export type Line = {
  /** Where the line is now. */
  readonly index: number;
  /** Null while its text has to be edited as plain text. */
  editor: Editor | null;
  focus: (end: 'start' | 'end') => void;
  /** Types these words at the cursor. */
  type: (text: string) => void;
  /** Opens the dialog for a web link. */
  link: () => void;
  /** Searches for an entry to link. */
  search: (kind: LinkKind) => void;
};

/** What a line asks of its list. */
export type LineActions = {
  /** Puts these texts where the line is, and the cursor at the start or end of the last one. */
  replace: (index: number, texts: readonly string[], cursor: 'start' | 'end') => void;
  /** An empty line goes, and the cursor to the end of the one before. */
  drop: (index: number) => void;
  /** To the next line or the one before. False at either end. */
  step: (index: number, by: -1 | 1) => boolean;
  /** To the formatting buttons. */
  tools: () => void;
};

/** A line that isn't there by now isn't coming, and typing goes on where it is. */
const LATE = 1000;

export class Lines {
  actions: LineActions = {
    replace: () => undefined,
    drop: () => undefined,
    step: () => false,
    tools: () => undefined,
  };
  toolbar: HTMLElement | null = null;
  private readonly lines = new Set<Line>();
  private current: Line | null = null;
  private wanted: { index: number; end: 'start' | 'end'; until: number } | null = null;
  /** Typed since a line was asked for, before it was there to take it. */
  private early = '';
  private readonly listeners = new Set<() => void>();

  /** The list, each time it's drawn. */
  connect(actions: LineActions): void {
    this.actions = actions;
  }

  showTools(toolbar: HTMLElement | null): void {
    this.toolbar = toolbar;
  }

  /** Where the line with this editor is now. */
  indexOf(editor: Editor): number {
    for (const line of this.lines) if (line.editor === editor) return line.index;
    return -1;
  }

  /** A line that's ready to be typed in. Returns the way to take it out. */
  add(line: Line): () => void {
    this.lines.add(line);
    this.settle();
    this.tell();
    return () => {
      this.lines.delete(line);
      if (this.current === line) this.current = null;
      this.tell();
    };
  }

  /** The line the toolbar works on: the last one typed in, else the last of all. */
  readonly active = (): Line | null => {
    if (this.current) return this.current;
    let last: Line | null = null;
    for (const line of this.lines) if (!last || line.index > last.index) last = line;
    return last;
  };

  /** A line has focus. */
  enter(index: number): void {
    const line = [...this.lines].find((one) => one.index === index);
    if (!line || this.current === line) return;
    this.current = line;
    this.tell();
  }

  /** Focus goes to a line once it's drawn and holds its text. */
  focus(index: number, end: 'start' | 'end'): void {
    this.wanted = { index, end, until: performance.now() + LATE };
  }

  /**
   * Keeps what's typed while the cursor is on its way to another line, so a
   * quick typist's first letters after Enter don't go into the line above.
   */
  hold(text: string): boolean {
    if (!this.wanted) return false;
    if (performance.now() > this.wanted.until) {
      this.wanted = null;
      return false;
    }
    this.early += text;
    return true;
  }

  /** Called once the list is drawn, and as each line is ready. */
  settle(): void {
    const { wanted } = this;
    const line = wanted && [...this.lines].find((one) => one.index === wanted.index);
    if (!line) return;
    this.wanted = null;
    line.focus(wanted.end);
    if (this.early) line.type(this.early);
    this.early = '';
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private tell(): void {
    for (const listener of this.listeners) listener();
  }
}

/** The list a Markdown field is a line of, if it is. */
export const LinesContext = createContext<Lines | null>(null);

/** The frame's focus ring, while the text in it has focus. */
export const focusFrame = cx(
  'has-[.ProseMirror-focused]:outline-2 has-[.ProseMirror-focused]:outline-solid has-[.ProseMirror-focused]:outline-offset-2 has-[.ProseMirror-focused]:outline-focus',
  'has-[.ProseMirror-focused]:ring-6 has-[.ProseMirror-focused]:ring-(color:--glow-focus)',
);
