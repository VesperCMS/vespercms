import type { FieldModel } from '@vespercms/core';

/*
 * Which of a collection's fields hold text people read on the page, for the
 * studio's preview (spec §6.12). Worked out from the schema, so a date, a
 * choice, an address or a slug is never marked: code compares and parses
 * those, and a mark would change what it finds.
 */

export type MarkPlan =
  | { kind: 'text'; label: string }
  | { kind: 'object'; fields: Record<string, MarkPlan> }
  | { kind: 'list'; item: MarkPlan }
  | { kind: 'union'; discriminator: string; variants: Record<string, Record<string, MarkPlan>> };

/** The controls for text written to be read. */
const PROSE = new Set(['text', 'textarea', 'markdown']);

const keyOf = (field: FieldModel) => field.path.at(-1) ?? '';

function plansOf(fields: readonly FieldModel[]): Record<string, MarkPlan> {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const plan = planFor(field);
      return plan ? [[keyOf(field), plan]] : [];
    }),
  );
}

function planFor(field: FieldModel): MarkPlan | null {
  if (field.hidden) return null;
  switch (field.kind) {
    case 'string': {
      const widget = field.widget ?? field.inferredWidget ?? 'text';
      // A pattern or a format means the text has a shape something relies on.
      if (!PROSE.has(widget) || field.format || field.constraints?.pattern) return null;
      return { kind: 'text', label: field.label };
    }
    case 'image':
      // Its alt text, which preview-html.ts reads from the <img> to make the picture itself clickable.
      return { kind: 'object', fields: { alt: { kind: 'text', label: field.label } } };
    case 'object': {
      const fields = plansOf(field.children ?? []);
      return Object.keys(fields).length > 0 ? { kind: 'object', fields } : null;
    }
    case 'array': {
      const item = field.children?.[0];
      // A list of plain words is tags or keys more often than prose, and pages filter by them.
      const plan = item && item.kind !== 'string' ? planFor(item) : null;
      return plan ? { kind: 'list', item: plan } : null;
    }
    case 'union':
      return field.discriminator && field.variants
        ? {
            kind: 'union',
            discriminator: field.discriminator,
            variants: Object.fromEntries(field.variants.map((v) => [v.value, plansOf(v.children)])),
          }
        : null;
    default:
      return null;
  }
}

/** A collection's plan, from its fields. */
export function markPlan(fields: readonly FieldModel[] | null): MarkPlan {
  return { kind: 'object', fields: plansOf(fields ?? []) };
}
