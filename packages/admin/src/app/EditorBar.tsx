import { Button, InlineStatus, Link } from '@vespercms/ui';
import type { ReactNode } from 'react';
import { usePane } from './pane-context.ts';

/*
 * What starts the bar of anything that's edited: an entry, a form, a
 * submission. One screen at a time, the bar is the line under the site's
 * menus, and the way back, the status and the buttons share it (DECISIONS.md,
 * "On a phone, the site's menus stay on one line, and the editor's bar is the
 * line below"). Among panes it's the pane's header: the title, and the status
 * under it.
 */

export function BarLead({ lead, status }: { lead: ReactNode; status: ReactNode }) {
  const pane = usePane();
  return (
    <div
      className={
        pane
          ? 'flex min-w-0 flex-1 flex-col'
          : // As tall as its buttons, so nothing moves when one comes or goes.
            'flex min-h-10 min-w-0 flex-1 items-center gap-1 sm:gap-4'
      }
    >
      {lead}
      {status}
    </div>
  );
}

/** On a phone, a target a thumb can hit, with its arrow lined up under the site's icon. */
const backTarget =
  'shrink-0 text-small max-sm:-ml-3 max-sm:size-10 max-sm:justify-center max-sm:[&_svg]:size-5';

/**
 * The way back, one screen at a time. On a phone it's the arrow alone, so the
 * status has the room; its words are still its name.
 */
export function BackTo({ children, ...to }: { children: string } & BackTarget) {
  const words = <span className="max-w-48 truncate max-sm:sr-only">{children}</span>;
  return 'href' in to ? (
    <Link icon="back" href={to.href} className={backTarget}>
      {words}
    </Link>
  ) : (
    <Button
      variant="quiet"
      icon="back"
      onPress={to.onPress}
      className={`${backTarget} max-sm:px-0 sm:-ml-3 sm:px-3`}
    >
      {words}
    </Button>
  );
}

type BackTarget = { href: string } | { onPress: () => void };

/**
 * The status, never taller than the bar's buttons: one line, cut short, or on
 * a phone up to two, since beside the buttons one line lost most of its words.
 */
export function BarStatus({
  busy = false,
  live = true,
  children,
}: {
  busy?: boolean;
  live?: boolean;
  children: ReactNode;
}) {
  const pane = usePane();
  return (
    <InlineStatus busy={busy} live={live} className={pane ? 'h-5 min-w-0' : 'max-h-10 min-w-0'}>
      <span className={pane ? 'min-w-0 truncate' : 'line-clamp-2 min-w-0 sm:line-clamp-1'}>
        {children}
      </span>
    </InlineStatus>
  );
}
