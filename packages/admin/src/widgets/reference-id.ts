import { isPlainObject, type DataValue } from '@vespercms/core';

/** The ID a stored reference points at. */
export function referenceId(value: DataValue): string | undefined {
  if (typeof value === 'string') return value;
  if (isPlainObject(value)) {
    const id = value.id ?? value.slug;
    if (typeof id === 'string') return id;
  }
  return undefined;
}

/** A new reference in the same shape as the old one. */
export function withId(previous: DataValue, id: string): DataValue {
  return isPlainObject(previous) ? { ...previous, id } : id;
}
