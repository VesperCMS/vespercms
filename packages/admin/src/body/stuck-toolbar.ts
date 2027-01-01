/**
 * A formatting toolbar inside its editor's frame, stuck below whatever
 * already floats at the top of the scroller (`--sticky-top`, set by the
 * screen or the pane), and only while its editor is on screen. Outside them,
 * in a dialog, it sticks to the dialog's top.
 */
export const stuckToolbar =
  'sticky top-[var(--sticky-top,0px)] z-1 rounded-t-md border-b border-border bg-surface-raised p-1';
