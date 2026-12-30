import { cx } from '@vespercms/ui';
import type { ReactNode } from 'react';

/** A row of a list pane: what it opens, and a quieter line about it. */
export function PaneRow({
  href,
  title,
  isCurrent,
  children,
}: {
  href: string;
  title: string;
  isCurrent: boolean;
  children: ReactNode;
}) {
  return (
    <li>
      <a
        href={href}
        aria-current={isCurrent ? 'page' : undefined}
        className={cx(
          'flex min-h-14 flex-col justify-center px-4 py-2 text-content no-underline',
          'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus',
          isCurrent ? 'bg-accent-subtle hover:bg-accent-subtle-hover' : 'hover:bg-surface-sunken',
        )}
      >
        <span className="truncate font-semibold">{title}</span>
        <span className="truncate text-small text-content-muted">
          <span className="sr-only">, </span>
          {children}
        </span>
      </a>
    </li>
  );
}
