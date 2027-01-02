import { fromWallTime, isoWithOffset, offsetMinutes } from '@vespercms/core';

/*
 * The made-up site's events are always a few weeks away. Its files hold the
 * dates as they'd be for someone who visits on `WRITTEN`; for a later visit
 * each moves on by whole weeks, so a Tuesday class stays on a Tuesday, and
 * at the same time of day on both sides of a clock change.
 */
export const WRITTEN = '2027-01-02T00:00:00Z';

const WEEK = 7 * 86_400_000;
const DATE =
  /^((?:startsAt|endsAt|publishedAt): )(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}):\d{2}[+-]\d{2}:\d{2})?$/gm;

export function movedOn(text: string, now: Date, zone: string): string {
  const weeks = Math.floor((now.getTime() - Date.parse(WRITTEN)) / WEEK);
  return text.replace(DATE, (_line, field: string, day: string, time: string | undefined) => {
    const moved = new Date(Date.parse(`${day}T00:00:00Z`) + weeks * WEEK)
      .toISOString()
      .slice(0, 10);
    if (time === undefined) return `${field}${moved}`;
    const at = fromWallTime(`${moved}T${time}`, zone);
    return at ? `${field}${isoWithOffset(at, offsetMinutes(at, zone))}` : `${field}${moved}`;
  });
}

/** "Saturday, January 9 at 6:30 PM", in the site's own zone. */
export function inZone(date: Date, zone: string, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleString('en-US', { timeZone: zone, ...options });
}
