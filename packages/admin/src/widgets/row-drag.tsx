import { Icon } from '@vespercms/ui';
import type { DragEvent, RefObject } from 'react';
import { useDrag } from 'react-aria-components';

/*
 * Rows dragged by a handle (DECISIONS.md, "List rows drag by a handle"),
 * shared by an entry's lists and a form's questions. Each list has a drag
 * type of its own, so a row lands only in the list it's from.
 */

/** Where a dragged row would land: before the row at `slot`, drawn as a line `top` pixels down the list. */
export type Landing = { slot: number; top: number };

/** Where a row dragged from `from` would land with the pointer `y` pixels down the list; null where it is already. */
export function landingIn(element: HTMLElement | null, from: number, y: number): Landing | null {
  if (!element || from === -1) return null;
  const box = element.getBoundingClientRect();
  const rows = [...element.children].map((child) => child.getBoundingClientRect());
  // Before the first row whose middle is below the pointer.
  const found = rows.findIndex((row) => box.top + y < row.top + row.height / 2);
  const slot = found === -1 ? rows.length : found;
  const before = rows[slot - 1];
  const after = rows[slot];
  // Either side of the dragged row is where it is already.
  if (slot === from || slot === from + 1 || (!before && !after)) return null;
  // The line sits in the middle of the gap, or as far outside the first or last row.
  const half = (Number.parseFloat(getComputedStyle(element).rowGap) || 0) / 2;
  const top =
    before && after
      ? (before.bottom + after.top) / 2
      : before
        ? before.bottom + half
        : (after?.top ?? 0) - half;
  // Drawn beside the list, in the widget's own box.
  const frame = element.parentElement?.getBoundingClientRect() ?? box;
  return { slot, top: top - frame.top };
}

/** The line where the row would land. Beside the list, not in it: a list holds only its items. */
export function LandingLine({ landing }: { landing: Landing | null }) {
  if (!landing) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 rounded-full bg-accent"
      style={{ top: landing.top }}
    />
  );
}

/**
 * A row's drag handle, for the pointer only: no Tab stop, and hidden from
 * screen readers, which move items with Alt+↑/↓ and the "…" menu. Those say
 * where the item lands; a drag mode would only add a stop to every row.
 *
 * The drag is set up here and not in the row: React Aria draws whatever uses
 * it again at the first key after a click, which was every row in the entry.
 */
export function DragHandle({
  type,
  itemId,
  header,
  onStart,
  onEnd,
}: {
  type: string;
  itemId: string;
  header: RefObject<HTMLDivElement | null>;
  onStart: () => void;
  onEnd: () => void;
}) {
  const { dragProps } = useDrag({
    // No drag button: the keyboard moves items with Alt+↑/↓ and the menu instead.
    hasDragButton: true,
    getItems: () => [{ [type]: itemId }],
    getAllowedDropOperations: () => ['move'],
    onDragStart: onStart,
    onDragEnd: onEnd,
  });
  return (
    <span
      {...dragProps}
      aria-hidden="true"
      onDragStart={(event: DragEvent<HTMLElement>) => {
        dragProps.onDragStart?.(event);
        // The row's header follows the pointer, not the handle alone and not an open row's fields.
        const row = header.current;
        if (!row || event.defaultPrevented) return;
        const box = row.getBoundingClientRect();
        event.dataTransfer.setDragImage(row, event.clientX - box.left, event.clientY - box.top);
      }}
      className="ml-1 inline-flex size-8 shrink-0 cursor-grab items-center justify-center rounded-md text-content-muted hover:text-content active:cursor-grabbing"
    >
      <Icon name="drag" />
    </span>
  );
}
