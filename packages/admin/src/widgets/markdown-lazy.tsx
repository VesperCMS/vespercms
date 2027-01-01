import { Suspense, lazy, type ComponentProps } from 'react';

// The compact Markdown editor is built on Tiptap, which loads the first time
// a Markdown field is shown (it shares the chunk with the body editor).
const MarkdownWidget = lazy(() =>
  import('./markdown.tsx').then((module) => ({ default: module.MarkdownWidget })),
);

const LineTools = lazy(() =>
  import('./markdown.tsx').then((module) => ({ default: module.LineTools })),
);

/** A list of lines' toolbar. Its room is kept until it arrives, which is when its lines do. */
export function LazyLineTools(props: ComponentProps<typeof LineTools>) {
  return (
    <Suspense fallback={<div className="h-8" />}>
      <LineTools {...props} />
    </Suspense>
  );
}

export function LazyMarkdownWidget(props: ComponentProps<typeof MarkdownWidget>) {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-small text-content-muted">
          Loading the editor…
        </p>
      }
    >
      <MarkdownWidget {...props} />
    </Suspense>
  );
}
