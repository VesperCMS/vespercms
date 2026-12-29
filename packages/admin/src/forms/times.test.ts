import { describe, expect, it } from 'vitest';
import { longDay, longTime, shortTime } from './times.ts';

const at = { now: new Date('2026-12-29T15:00:00Z'), locale: 'en-US', timeZone: 'America/New_York' };
/** ICU puts a narrow space before AM in some versions. */
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('when a submission was sent', () => {
  it('is a time today, then a day, with its year once that has passed', () => {
    expect(plain(shortTime('2026-12-29T14:42:00Z', at))).toBe('9:42 AM');
    expect(shortTime('2026-12-28T21:50:00Z', at)).toBe('Yesterday');
    expect(shortTime('2026-12-26T16:03:00Z', at)).toBe('Dec 26');
    expect(shortTime('2025-12-26T16:03:00Z', at)).toBe('Dec 26, 2025');
  });

  it('counts days in the reader’s zone, not in UTC', () => {
    // 3 am on the 29th in UTC is still the evening before in New York.
    expect(shortTime('2026-12-29T03:00:00Z', at)).toBe('Yesterday');
    expect(plain(longTime('2026-12-29T03:00:00Z', at))).toBe('yesterday, 10:00 PM');
  });

  it('reads in a sentence', () => {
    expect(plain(longTime('2026-12-29T14:42:00Z', at))).toBe('today, 9:42 AM');
    expect(plain(longTime('2026-12-26T16:03:00Z', at))).toBe('December 26, 11:03 AM');
    expect(longDay('2027-01-05T16:03:00Z', at)).toBe('January 5, 2027');
  });
});
