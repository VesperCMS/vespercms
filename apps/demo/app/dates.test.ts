import { describe, expect, it } from 'vitest';
import { movedOn } from './dates.ts';

const ZONE = 'America/New_York';
const EVENT = `title: Wheel throwing
startsAt: 2027-01-19T18:30:00-05:00
summary: It starts 2027-01-19.
publishedAt: 2026-12-28
`;

describe('movedOn', () => {
  it('leaves the files as written in their own week', () => {
    expect(movedOn(EVENT, new Date('2027-01-08T12:00:00Z'), ZONE)).toBe(EVENT);
  });

  it('moves by whole weeks, keeps the time of day across a clock change, and touches no other text', () => {
    expect(movedOn(EVENT, new Date('2027-04-03T12:00:00Z'), ZONE)).toBe(`title: Wheel throwing
startsAt: 2027-04-20T18:30:00-04:00
summary: It starts 2027-01-19.
publishedAt: 2027-03-29
`);
  });
});
