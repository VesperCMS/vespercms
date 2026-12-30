import type { FieldModel } from '@vespercms/core';

/** A field that holds one picture: `image()` or `fields.image()`, or one given the image widget. */
export function isImageField(field: FieldModel | undefined): boolean {
  return field?.kind === 'image' || field?.widget === 'image' || field?.inferredWidget === 'image';
}
