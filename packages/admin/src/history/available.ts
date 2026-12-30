import { useEffect, useState } from 'react';
import type { StudioApi } from '../app/api.ts';
import { useStudio } from '../app/context.tsx';

// Asked once for each studio: a site doesn't become a repository while it's edited.
const answers = new WeakMap<StudioApi, boolean>();

/** Whether the site's files are kept in git, so there are earlier versions to offer. */
export function useKeepsHistory(): boolean {
  const { api } = useStudio();
  const [found, setFound] = useState(answers.get(api) ?? false);
  useEffect(() => {
    let live = true;
    api.history?.available().then(
      (available) => {
        answers.set(api, available);
        if (live) setFound(available);
      },
      // It's only a menu item: without an answer, it isn't offered.
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [api]);
  return found;
}
