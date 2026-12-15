import { childrenFor, type FieldModel } from '@vespercms/core';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A custom widget's value with its dates stored as the date control stores
 * them (wcpl.net's gap 11). A widget may hand back `"2026-11-24"` for a
 * field whose schema is a date; saved as text, the file would read
 * `date: "2026-11-24"`, quoted so that it stays text. Where the field is a
 * date and the value there before wasn't text, the text becomes a Date, as
 * the date control makes one, and the file reads `date: 2026-11-24`. A date
 * kept as quoted text in the file stays text, as the date control keeps it.
 */
export function widgetDates(field: FieldModel, next: unknown, previous: unknown): unknown {
  if (field.kind === 'date') {
    return typeof next === 'string' && DATE_ONLY.test(next) && typeof previous !== 'string'
      ? new Date(`${next}T00:00:00.000Z`)
      : next;
  }
  if (field.kind === 'array' && Array.isArray(next)) {
    const item = field.children?.[0];
    if (!item) return next;
    const before = Array.isArray(previous) ? previous : [];
    return changedOnly(
      next,
      next.map((value, index) => widgetDates(item, value, before[index])),
    );
  }
  if ((field.kind === 'object' || field.kind === 'union') && isRecord(next)) {
    const before = isRecord(previous) ? previous : {};
    const out: Record<string, unknown> = { ...next };
    let changed = false;
    for (const child of childrenFor(field, next)) {
      const key = child.path.at(-1);
      if (key === undefined || !(key in next)) continue;
      const value = widgetDates(child, next[key], before[key]);
      if (value !== next[key]) {
        out[key] = value;
        changed = true;
      }
    }
    return changed ? out : next;
  }
  return next;
}

/** The original array when nothing in it changed, so the editor sees no new value. */
function changedOnly(original: unknown[], mapped: unknown[]): unknown[] {
  return mapped.every((value, index) => value === original[index]) ? original : mapped;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)
  );
}
