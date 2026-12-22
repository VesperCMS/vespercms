import { createComponent, render as template, unescapeHTML } from 'astro/runtime/server/index.js';
import { fieldNumber, marking } from './preview-marks.ts';

/*
 * An entry's body, for the studio's preview: comments around what `render()`
 * draws, as preview-html.ts leaves around a field's text. The body's own
 * component is called and its result kept as it is, styles and scripts for
 * the head included, so nothing about the page changes but the comments.
 */

type Factory = ((result: unknown, props: unknown, slots: unknown) => unknown) & {
  moduleId?: string;
  propagation?: string;
};
type Rendered = { Content: Factory };

export function markBody<R extends Rendered>(
  entry: { collection: string; id: string },
  rendered: R,
): R {
  if (!marking()) return rendered;
  const { Content } = rendered;
  const Marked = createComponent({
    factory: async (result: unknown, props: unknown, slots: unknown) => {
      const drawn: unknown = await Content(result, props, slots);
      // The store is the page's own: a component can be kept from one request to the next.
      const store = marking();
      if (!store) return drawn;
      const n = String(
        fieldNumber(store, {
          collection: entry.collection,
          id: entry.id,
          path: [],
          label: 'Body',
        }),
      );
      const around = (content: unknown) =>
        template`${unescapeHTML(`<!--vesper:${n}-->`)}${content}${unescapeHTML(`<!--/vesper:${n}-->`)}`;
      // `{ head, content }` when the body brings styles or scripts for the page's head.
      if (typeof drawn === 'object' && drawn !== null && 'head' in drawn)
        return 'content' in drawn ? { ...drawn, content: around(drawn.content) } : drawn;
      return around(drawn);
    },
    ...(Content.moduleId ? { moduleId: Content.moduleId } : {}),
    ...(Content.propagation ? { propagation: Content.propagation } : {}),
  } as never) as unknown as Factory;
  return { ...rendered, Content: Marked };
}
