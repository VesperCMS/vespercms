import {
  conditionMet,
  fieldChildren,
  findLinks,
  isPlainObject,
  linksOf,
  type DataValue,
  type FieldModel,
} from '@vespercms/core';
import { keyOf } from '../editor/values.ts';
import { referenceId } from '../widgets/reference-id.ts';

export type Reference = { collection: string; id: string };

/** Every entry a form's fields point at, each once, in the order the fields come. */
export function referencesIn(fields: readonly FieldModel[], values: DataValue): Reference[] {
  const found = new Map<string, Reference>();
  const read = (field: FieldModel, value: DataValue) => {
    if (value === undefined || value === null) return;
    if (field.reference) {
      const id = referenceId(value);
      if (id !== undefined) {
        const { collection } = field.reference;
        found.set(`${collection}\n${id}`, { collection, id });
      }
      return;
    }
    if (typeof value === 'string') {
      for (const { link, id } of findLinks(value, linksOf(field)))
        found.set(`${link.collection}\n${id}`, { collection: link.collection, id });
      return;
    }
    if (field.kind === 'array') {
      const item = field.children?.[0];
      if (item && Array.isArray(value)) for (const each of value) read(item, each);
      return;
    }
    readAll(fieldChildren(field), value);
  };
  const readAll = (children: readonly FieldModel[], value: DataValue) => {
    if (!isPlainObject(value)) return;
    for (const child of children) {
      // A hidden field keeps its value, but the site may not show it: it isn't what's being published.
      if (child.showWhen && !conditionMet(child.showWhen, value[child.showWhen.field])) continue;
      read(child, value[keyOf(child)]);
    }
  };
  readAll(fields, values);
  return [...found.values()];
}
