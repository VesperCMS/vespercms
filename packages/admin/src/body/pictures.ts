import { isPlainObject, type FieldModel } from '@vespercms/core';
import { isImageField } from '../widgets/image-field.ts';
import type { BlockKind } from './catalog.ts';

/*
 * The pictures a block shows in the writing view: the first setting that
 * holds a picture, or a list of them, with nothing to configure. A site's
 * `preview` hint names another setting, or is `false` for none. It's worked
 * out here rather than in the manifest, so a site built with an older Vesper
 * has it in the hosted studio too (DECISIONS.md, "A block shows its pictures").
 */

export type BlockPicture = { src: string; alt: string };

/** The picture field in a setting: itself, a list's item, or a field of either. */
function pictureField(field: FieldModel): FieldModel | undefined {
  if (isImageField(field)) return field;
  if (field.kind !== 'array' && field.kind !== 'object') return undefined;
  for (const child of field.children ?? []) {
    const found = pictureField(child);
    if (found) return found;
  }
  return undefined;
}

export function picturesOf(
  kind: BlockKind | undefined,
  values: Readonly<Record<string, unknown>>,
): BlockPicture[] {
  if (!kind || kind.preview === false) return [];
  const field = kind.preview
    ? kind.fields.find((f) => f.path[0] === kind.preview)
    : kind.fields.find(pictureField);
  const name = field?.path[0];
  return field && name ? picturesIn(field, values[name]) : [];
}

function picturesIn(field: FieldModel, value: unknown): BlockPicture[] {
  if (Array.isArray(value)) {
    const item = field.children?.[0];
    return item ? value.flatMap((one) => picturesIn(item, one)) : [];
  }
  // A text setting is a picture's address only where the site's hint says so.
  if (typeof value === 'string') return value.trim() ? [{ src: value.trim(), alt: '' }] : [];
  if (!isPlainObject(value)) return [];
  if (typeof value.src === 'string') {
    const alt = typeof value.alt === 'string' ? value.alt.trim() : '';
    return value.src.trim() ? [{ src: value.src.trim(), alt }] : [];
  }
  const child = field.children?.find(pictureField);
  const key = child?.path.at(-1);
  return child && key ? picturesIn(child, value[key]) : [];
}
