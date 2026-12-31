import { DEFAULT_URL_SETTINGS, urlKey, type PageLink } from '@vespercms/core';
import { Button, Dialog, SuggestList } from '@vespercms/ui';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { StudioApi } from '../app/api.ts';
import { useStudio } from '../app/context.tsx';
import { onAnyEntriesChanged } from '../app/entries-changed.ts';

/*
 * The link picker (spec §6.15.6): editors find a page by its title, and the
 * editor writes that page's current address. Content stays plain Markdown
 * or a plain string, and a change of address later rewrites the link.
 */

/**
 * The site's pages, read once for every field that asks. Read again after a
 * save, and as a picker opens, so a page just made is there and one that
 * moved has its new address; the last list stays up meanwhile.
 */
class Pages {
  private pages: PageLink[] = [];
  private asked = 0;
  private readonly api: StudioApi;
  private readonly listeners = new Set<() => void>();
  private stop: (() => void) | null = null;

  constructor(api: StudioApi) {
    this.api = api;
  }

  readonly get = (): PageLink[] => this.pages;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.stop === null) {
      // Nobody listened for saves while no field was showing.
      this.stop = onAnyEntriesChanged(this.refresh);
      this.refresh();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      this.stop?.();
      this.stop = null;
    };
  };

  readonly refresh = (): void => {
    const mine = ++this.asked;
    this.api.listPages().then(
      (found) => {
        // An older answer mustn't replace a newer one.
        if (mine !== this.asked) return;
        this.pages = found;
        for (const listener of this.listeners) listener();
      },
      () => {
        // Without the list, links are typed by hand.
      },
    );
  };
}

const stores = new WeakMap<StudioApi, Pages>();

function pagesOf(api: StudioApi): Pages {
  let store = stores.get(api);
  if (!store) {
    store = new Pages(api);
    stores.set(api, store);
  }
  return store;
}

/** Every page with a URL on the site. Empty until it arrives, or if it can't be read. */
export function usePages(): PageLink[] {
  const store = pagesOf(useStudio().api);
  return useSyncExternalStore(store.subscribe, store.get);
}

/** The page an address leads to, whatever its slash, `?query` or `#part`. */
export function usePageAt(): (address: string) => PageLink | undefined {
  const pages = usePages();
  const { manifest } = useStudio();
  const settings = manifest.site.urls ?? DEFAULT_URL_SETTINGS;
  const byKey = useMemo(
    () => new Map(pages.map((page) => [urlKey(page.url, settings), page])),
    [pages, settings],
  );
  return useCallback(
    (address) => {
      const key = urlKey(address, settings);
      return key === null ? undefined : byKey.get(key);
    },
    [byKey, settings],
  );
}

/**
 * The picker itself, in a text link's dialog and a URL field's alike: a field
 * over the site's pages, by title. `absolute` puts the site's address in
 * front, for fields whose schema accepts only full URLs.
 */
export function PageList({
  label,
  description,
  value,
  onChange,
  onPick,
  absolute,
  noMatches,
}: {
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  onPick?: (url: string) => void;
  absolute?: string;
  noMatches: string;
}) {
  const { api } = useStudio();
  const pages = usePages();
  useEffect(() => {
    pagesOf(api).refresh();
  }, [api]);
  const suggestions = useMemo(
    () =>
      pages.map((page) => ({
        value: absolute ? new URL(page.url, absolute).href : page.url,
        label: page.title,
        detail: page.url,
      })),
    [pages, absolute],
  );
  return (
    <SuggestList
      label={label}
      description={description}
      value={value}
      onChange={onChange}
      {...(onPick ? { onPick } : {})}
      suggestions={suggestions}
      listLabel="Pages"
      noMatches={pages.length === 0 ? '' : noMatches}
      more={(shown, all) =>
        `Showing ${String(shown)} of ${String(all)} pages. Type part of a title to find the others.`
      }
      inputMode="url"
    />
  );
}

/** "Choose a page…" beside a URL field: the picker in a dialog, closed by a choice. */
export function ChoosePageButton({
  onPick,
  absolute,
  fieldLabel,
  isDisabled,
}: {
  onPick: (url: string) => void;
  absolute?: string;
  fieldLabel: string;
  isDisabled?: boolean;
}) {
  const pages = usePages();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (pages.length === 0) return null;
  return (
    <>
      <Button
        variant="quiet"
        {...(isDisabled ? { isDisabled } : {})}
        onPress={() => {
          setText('');
          setOpen(true);
        }}
        aria-label={`Choose a page for ${fieldLabel}`}
      >
        Choose a page…
      </Button>
      <Dialog title="Choose a page" isOpen={open} onOpenChange={setOpen}>
        <PageList
          label="Page"
          description="Search by title. Its address goes in the field."
          value={text}
          onChange={setText}
          onPick={(url) => {
            onPick(url);
            setOpen(false);
          }}
          {...(absolute ? { absolute } : {})}
          noMatches="No page has that in its title or address."
        />
      </Dialog>
    </>
  );
}
