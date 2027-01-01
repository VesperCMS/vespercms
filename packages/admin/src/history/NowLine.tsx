import {
  encodeValue,
  isPlainObject,
  linksAsWords,
  linksOf,
  type DataValue,
  type FieldModel,
} from '@vespercms/core';
import { useMemo } from 'react';
import { keyOf } from '../editor/values.ts';
import { formatListValue, useTitles, type Titles } from '../screens/entry-rows.tsx';
import { itemSummary, rowText } from '../widgets/group.tsx';
import { isImageField } from '../widgets/image-field.ts';

/** From here a value is cut short: the entry itself is one press away. */
const LONG = 600;
const MOST_ITEMS = 8;

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** A value in words, '' when it's empty. */
export function valueWords(field: FieldModel, value: DataValue, titles: Titles): string {
  if (field.kind === 'boolean') return value === true ? 'Yes' : 'No';
  if (value === undefined || value === null || value === '') return '';
  if (isImageField(field)) {
    const image = isPlainObject(value) ? value : { src: value };
    const file = typeof image.src === 'string' ? fileName(image.src) : '';
    const alt = typeof image.alt === 'string' ? image.alt.trim() : '';
    return alt ? `${file} (“${alt}”)` : file;
  }
  if (Array.isArray(value)) {
    const item = field.children?.[0];
    const names = value.map((one, index) =>
      isPlainObject(one) && !item?.reference
        ? itemSummary(one, index, field).name
        : item
          ? valueWords(item, one, titles)
          : formatListValue(encodeValue(one)),
    );
    const more = names.length - MOST_ITEMS;
    return more > 0
      ? `${names.slice(0, MOST_ITEMS).join(', ')} and ${String(more)} more`
      : names.join(', ');
  }
  if (isPlainObject(value) && !field.reference) {
    return (field.children ?? [])
      .map((child) => {
        const words = valueWords(child, value[keyOf(child)], titles);
        return words && child.kind !== 'boolean' ? `${child.label}: ${words}` : '';
      })
      .filter(Boolean)
      .join('; ');
  }
  if (typeof value === 'string' && linksOf(field).length > 0)
    return linksAsWords(
      value,
      linksOf(field),
      (link, id) => titles?.get(link.collection)?.get(id) ?? id,
    );
  if (field.widget === 'time' || field.format === 'time') return rowText(field, value);
  return formatListValue(encodeValue(value), field, titles);
}

/** The collections a field's references and links point at, however deep. */
function linkedBy(field: FieldModel): string[] {
  return [
    ...(field.reference ? [field.reference.collection] : []),
    ...linksOf(field).map((link) => link.collection),
    ...(field.children ?? []).flatMap(linkedBy),
  ];
}

/** Under a field of an earlier version: what the entry says there now. */
export function NowLine({ id, field, value }: { id: string; field: FieldModel; value: DataValue }) {
  const titles = useTitles(useMemo(() => [...new Set(linkedBy(field))].sort(), [field]));
  const words = valueWords(field, value, titles);
  return (
    <p id={id} className="m-0 text-small break-words whitespace-pre-wrap text-content-muted">
      Now:{' '}
      {words ? (
        <span className="font-semibold text-content">
          {words.length > LONG ? `${words.slice(0, LONG)}…` : words}
        </span>
      ) : (
        'empty'
      )}
    </p>
  );
}
