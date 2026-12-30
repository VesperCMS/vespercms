/*
 * What the studio and a page in its preview say to each other over
 * `postMessage` (spec §6.12). Messages rather than reaching into the frame,
 * so the same two halves work once the page is on another origin than the
 * studio. Each side checks where a message comes from before it reads it.
 */

/** A place in an entry that the page shows: a field, or the body (an empty path). */
export type PreviewField = {
  collection: string;
  id: string;
  /** Value path from the entry's root, with array indexes: `['sections', 0, 'heading']`. */
  path: (string | number)[];
  /** The field's label, as the form shows it. */
  label: string;
};

/** From the page in the frame to the studio. */
export type PreviewPageMessage =
  /** The page is ready. `fields` counts what can be clicked on it. */
  | {
      vesper: 'preview-ready';
      path: string;
      fields: number;
      /** Marking the text broke this page's own code, so it's shown unmarked. */
      unmarked: boolean;
    }
  /** The published page, shown while the preview starts, is at this path. Nothing on it can be clicked to edit. */
  | { vesper: 'preview-published'; path: string }
  /** Someone chose something to edit. `text` is what the block says, for the body. */
  | { vesper: 'preview-edit'; field: PreviewField; text?: string };

/** From the studio to the page in the frame. */
export type PreviewStudioMessage =
  /** The preview is about to take this published page's place, so it's scrolled to where this one is. */
  | { vesper: 'preview-handover' }
  /** Whether a click edits, or uses the page as a visitor would. */
  | { vesper: 'preview-mode'; edit: boolean }
  /**
   * An entry's text as it's typed, by path (joined with dots), and as last
   * saved. The page shows the first wherever it showed exactly the second.
   */
  | {
      vesper: 'preview-text';
      collection: string;
      id: string;
      text: Record<string, string>;
      saved: Record<string, string>;
    };
