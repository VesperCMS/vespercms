/*
 * When a submission was sent or handled, in the words and the time zone of
 * whoever reads it. Tests pass `now`, a locale and a zone of their own.
 */

export type TimeOptions = { now?: Date; locale?: string; timeZone?: string };

/** How many calendar days before `now` a time was, in the reader's zone. */
function daysAgo(at: Date, { now = new Date(), timeZone }: TimeOptions): number {
  const day = (date: Date) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      ...(timeZone ? { timeZone } : {}),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    return Date.parse(`${parts}T00:00:00Z`);
  };
  return Math.round((day(now) - day(at)) / 86_400_000);
}

function format(at: Date, options: TimeOptions, parts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(options.locale, {
    ...parts,
    ...(options.timeZone ? { timeZone: options.timeZone } : {}),
  }).format(at);
}

const sameYear = (at: Date, options: TimeOptions) =>
  format(at, options, { year: 'numeric' }) ===
  format(options.now ?? new Date(), options, { year: 'numeric' });

/** For a list: "9:42 AM" today, then "Yesterday", "Dec 26" and "Dec 26, 2025". */
export function shortTime(iso: string, options: TimeOptions = {}): string {
  const at = new Date(iso);
  const days = daysAgo(at, options);
  if (days === 0) return format(at, options, { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  return format(at, options, {
    month: 'short',
    day: 'numeric',
    ...(sameYear(at, options) ? {} : { year: 'numeric' }),
  });
}

/** For a sentence: "today, 9:42 AM", "yesterday, 4:50 PM", "December 26, 11:03 AM". */
export function longTime(iso: string, options: TimeOptions = {}): string {
  const at = new Date(iso);
  const days = daysAgo(at, options);
  const day = days === 0 ? 'today' : days === 1 ? 'yesterday' : longDay(iso, options);
  return `${day}, ${format(at, options, { hour: 'numeric', minute: '2-digit' })}`;
}

/** "December 26", with its year when it isn't this one. */
export function longDay(iso: string, options: TimeOptions = {}): string {
  const at = new Date(iso);
  return format(at, options, {
    month: 'long',
    day: 'numeric',
    ...(sameYear(at, options) ? {} : { year: 'numeric' }),
  });
}
