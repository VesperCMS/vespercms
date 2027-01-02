import { Button } from '@vespercms/ui';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { Boundary } from './app/Boundary.tsx';
import { applyAppearance, readAppearance } from './app/appearance.ts';
import { UpdateNotice } from './app/UpdateNotice.tsx';
import { watchForUpdates } from './app/update.ts';
import type { StudioOptions } from './types.ts';

/** The last resort, when what failed is around the panes: words and a way back, never a blank page. */
const studioFailed = () => (
  <main className="mx-auto flex max-w-editor flex-col items-start gap-4 px-4 pt-12">
    <h1 className="text-heading-1 text-content">The studio stopped working</h1>
    <p role="alert" className="text-body text-content">
      Something went wrong. Loading the page again usually helps.
    </p>
    <Button
      onPress={() => {
        window.location.reload();
      }}
    >
      Load the page again
    </Button>
  </main>
);

/** Renders the studio into `element`. Returns a function that unmounts it. */
export function mountStudio(element: Element, options: StudioOptions): () => void {
  // Again, after admin.astro's script: a site whose policy blocks inline scripts still gets the choice.
  applyAppearance(readAppearance());
  const stopWatching = options.build
    ? watchForUpdates(options.build.id, options.build.latest)
    : null;
  const root = createRoot(element);
  root.render(
    <StrictMode>
      <Boundary fallback={studioFailed}>
        <App {...options} />
      </Boundary>
      {options.build && (
        <Boundary fallback={() => null}>
          <UpdateNotice />
        </Boundary>
      )}
    </StrictMode>,
  );
  return () => {
    stopWatching?.();
    root.unmount();
  };
}
