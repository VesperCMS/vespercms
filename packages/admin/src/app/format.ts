/*
 * Words for numbers and times (spec §10.2: words over badges). Everything
 * takes `now` and a locale so tests are deterministic.
 */

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "just now", "5 minutes ago", "yesterday", "3 weeks ago". */
export function formatRelative(iso: string, now: Date = new Date(), locale?: string): string {
  const then = new Date(iso);
  const seconds = Math.round((then.getTime() - now.getTime()) / 1000);
  if (Number.isNaN(seconds)) return '';
  if (Math.abs(seconds) < 45) return 'just now';
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size || unit === 'minute') {
      return format.format(Math.round(seconds / size), unit);
    }
  }
  return 'just now';
}

/** "1 entry", "12 entries". */
export function formatCount(
  count: number,
  singular: string,
  plural: string,
  locale?: string,
): string {
  const number = new Intl.NumberFormat(locale).format(count);
  return `${number} ${count === 1 ? singular : plural}`;
}

const asDay = (date: string) => new Date(`${date}T00:00:00Z`);
const HALF_YEAR = 183 * 24 * 3600 * 1000;

/**
 * When an entry happens, for a list row: "Tue, Jan 5, 10:30 AM", "Tue, Jan 5,
 * 2 PM". `date` is a calendar date and `time` a time that day, both as the
 * site keeps them, so no zone comes into it. The year is said only half a
 * year or more from `today`, where the month alone could be another year's.
 */
export function formatListDate(date: string, time: string | undefined, today: string): string {
  const day = asDay(date);
  const far = Math.abs(day.getTime() - asDay(today).getTime()) >= HALF_YEAR;
  const text = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(far ? { year: 'numeric' } : {}),
  }).format(day);
  if (!time) return text;
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    hour: 'numeric',
    ...(time.endsWith(':00') ? {} : { minute: '2-digit' }),
  }).format(new Date(`${date}T${time}:00Z`));
  return `${text}, ${clock}`;
}

/** "Tuesday, January 5, 2027": what a search for a month or a weekday looks through. */
export function longDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(
    asDay(date),
  );
}
