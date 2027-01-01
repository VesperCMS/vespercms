import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Popover } from 'react-aria-components';
import { Icon, type IconName } from './Icon.tsx';
import { glassOverlay, listPopoverClass } from './overlays.tsx';
import { cx } from './shared.tsx';

/*
 * A list that follows what's typed somewhere else: in a text editor after an
 * "@", or in a search box above it. Focus stays where the typing is, and the
 * owner moves the active row and says it with `aria-activedescendant`. React
 * Aria's own list needs its field to be an input, which a text editor isn't.
 */

export type PickItem = {
  id: string;
  label: string;
  detail?: string;
  icon?: IconName;
};

/** The DOM id of a row, for `aria-activedescendant`. */
export const pickId = (listId: string, index: number): string => `${listId}-${String(index)}`;

export type PickListProps = {
  id: string;
  label: string;
  items: readonly PickItem[];
  /** The row the arrow keys are on; -1 for none. */
  active: number;
  onActive: (index: number) => void;
  onPick: (index: number) => void;
};

export function PickList({ id, label, items, active, onActive, onPick }: PickListProps) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = list.current?.children[active];
    // jsdom has no scrolling.
    if (row && 'scrollIntoView' in row) row.scrollIntoView({ block: 'nearest' });
  }, [active, items]);
  return (
    <div
      ref={list}
      id={id}
      role="listbox"
      aria-label={label}
      className={cx('max-h-72 min-h-0 overflow-y-auto', items.length === 0 && 'hidden')}
    >
      {items.map((item, index) => (
        // The keyboard's half is where the typing is, as in any combobox.
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events
        <div
          key={item.id}
          id={pickId(id, index)}
          role="option"
          tabIndex={-1}
          aria-selected={index === active}
          // Focus stays where the typing is.
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onMouseMove={() => {
            if (index !== active) onActive(index);
          }}
          onClick={() => {
            onPick(index);
          }}
          className={cx(
            'flex min-h-9 cursor-default items-center gap-2 rounded-md px-3 py-1 text-body text-content',
            index === active && 'bg-accent-subtle',
          )}
        >
          {item.icon && <Icon name={item.icon} size={18} className="shrink-0 text-content-muted" />}
          <span className="min-w-0">
            <span className="block wrap-anywhere">{item.label}</span>
            {item.detail && (
              <span className="block text-small wrap-anywhere text-content-muted">
                {item.detail}
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

export type AnchoredProps = {
  /** What it opens beside: an element, or an empty one placed at the caret. */
  anchor: RefObject<Element | null>;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** Its name, as a dialog. */
  label: string;
  /** Leaves focus and the page alone: for a list that follows typing. */
  isPassive?: boolean;
  /** Holds a form rather than a list. */
  isForm?: boolean;
  children: ReactNode;
};

/** A popover beside something in the text, rather than beside a button. */
export function Anchored({
  anchor,
  isOpen,
  onOpenChange,
  label,
  isPassive = false,
  isForm = false,
  children,
}: AnchoredProps) {
  return (
    <Popover
      triggerRef={anchor}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isNonModal={isPassive}
      placement="bottom start"
      aria-label={label}
      className={cx(
        'max-w-[calc(100vw-2rem)]',
        isForm ? cx('w-88 rounded-lg p-4', glassOverlay) : cx('w-80', listPopoverClass),
      )}
    >
      {children}
    </Popover>
  );
}
