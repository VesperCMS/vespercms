import type { FieldModel } from '@vespercms/core';
import { describe, expect, it } from 'vitest';
import { widgetDates } from './widget-dates.ts';

const field = (path: string[], kind: FieldModel['kind'], children?: FieldModel[]): FieldModel => ({
  path,
  kind,
  required: true,
  label: path.at(-1) ?? '',
  ...(children ? { children } : {}),
});

// wcpl.net's recurrence rule: a first date, and changes to single dates.
const schedule = field(['schedule'], 'object', [
  field(['schedule', 'date'], 'date'),
  field(['schedule', 'note'], 'string'),
  field(['schedule', 'changes'], 'array', [
    field(['schedule', 'changes', '[]'], 'object', [
      field(['schedule', 'changes', '[]', 'date'], 'date'),
      field(['schedule', 'changes', '[]', 'action'], 'string'),
    ]),
  ]),
]);
const day = (text: string) => new Date(`${text}T00:00:00.000Z`);

describe('widgetDates', () => {
  it('stores a widget’s date text as a date, as the date control does', () => {
    const next = widgetDates(
      schedule,
      {
        date: '2026-11-24',
        note: '2026-11-24',
        changes: [{ date: '2026-12-01', action: 'skip' }],
      },
      { date: day('2026-11-17'), changes: [] },
    );
    expect(next).toEqual({
      date: day('2026-11-24'),
      // Only where the schema says date.
      note: '2026-11-24',
      changes: [{ date: day('2026-12-01'), action: 'skip' }],
    });
  });

  it('keeps a date the file holds as quoted text as text', () => {
    expect(widgetDates(schedule, { date: '2026-11-24' }, { date: '2026-11-17' })).toEqual({
      date: '2026-11-24',
    });
  });

  it('leaves other text, and a value with nothing to change, as it is', () => {
    expect(widgetDates(schedule, { date: 'next Tuesday' }, undefined)).toEqual({
      date: 'next Tuesday',
    });
    const same = { date: day('2026-11-24'), changes: [{ date: day('2026-12-01') }] };
    expect(widgetDates(schedule, same, same)).toBe(same);
  });

  it('handles a date the widget hands back on its own', () => {
    expect(widgetDates(field(['date'], 'date'), '2026-11-24', undefined)).toEqual(
      day('2026-11-24'),
    );
  });
});
