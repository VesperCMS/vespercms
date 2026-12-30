import type { CollectionManifest, FormSummary } from '@vespercms/core';
import { Button, Dialog, Icon, InlineStatus, Link, TextField } from '@vespercms/ui';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { collectionIcon } from '../app/collection-icon.ts';
import { useStudio } from '../app/context.tsx';
import { useLoad } from '../app/load.ts';
import { hrefFor } from '../app/router.ts';
import { entryShownTo, shownTo } from '../cloud/access.ts';
import { seesForms } from '../forms/access.ts';
import { plain, rowText, useEntryRows } from './entry-rows.tsx';

/*
 * One box that looks through every collection at once (DECISIONS.md, "One
 * search for the whole site"), behind a quiet button in the top bar. It
 * looks through the words each list's rows say, with the lists' own code, so
 * the same search finds the same entries in both places.
 */

/** Of one collection. More than this and another word is quicker than reading on. */
const EACH = 6;

export function SiteSearch() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="quiet"
        icon="search"
        onPress={() => {
          setOpen(true);
        }}
      >
        Search
      </Button>
      <Dialog title="Search the site’s content" isOpen={open} onOpenChange={setOpen}>
        {(close) => <Results onGo={close} />}
      </Dialog>
    </>
  );
}

function Results({ onGo }: { onGo: () => void }) {
  const studio = useStudio();
  const { manifest, cloud } = studio;
  const [typed, setTyped] = useState('');
  // The box keeps up with the typing on a long site; the results follow.
  const query = useDeferredValue(typed.trim());
  const [counts, setCounts] = useState<Readonly<Record<string, number | null>>>({});
  const count = useCallback((key: string, found: number | null) => {
    setCounts((now) => (now[key] === found ? now : { ...now, [key]: found }));
  }, []);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('input')?.focus();
  }, []);

  const collections = manifest.collections.filter((c) => shownTo(cloud, c.name));
  const found = Object.values(counts);
  const loading = found.length === 0 || found.some((n) => n === null);
  const total = found.reduce<number>((sum, n) => sum + (n ?? 0), 0);

  /** Down from the box to the results and through them, and Enter opens the first. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const links = [...(box.current?.querySelectorAll<HTMLElement>('a[href]') ?? [])];
    const at = links.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'Enter' && at === -1 && query === typed.trim()) {
      if (!(event.target instanceof HTMLInputElement)) return;
      event.preventDefault();
      links[0]?.click();
    } else if (event.key === 'ArrowDown' && at < links.length - 1) {
      event.preventDefault();
      links[at + 1]?.focus();
    } else if (event.key === 'ArrowUp' && at >= 0) {
      event.preventDefault();
      (at === 0 ? box.current?.querySelector('input') : links[at - 1])?.focus();
    }
  };

  return (
    // The keys only move between what can be focused already.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div ref={box} onKeyDown={onKeyDown} className="flex min-h-96 flex-col gap-4">
      <TextField
        label="Search"
        type="search"
        icon="search"
        description="Titles, dates and the other details each list shows."
        value={typed}
        onChange={setTyped}
      />
      <InlineStatus>
        {query === ''
          ? ''
          : loading
            ? 'Searching…'
            : total === 0
              ? 'Nothing matches.'
              : `${String(total)} found`}
      </InlineStatus>
      {collections.map((collection) => (
        <CollectionHits
          key={collection.name}
          collection={collection}
          query={query}
          onCount={count}
          onGo={onGo}
        />
      ))}
      {seesForms(studio) && <FormHits query={query} onCount={count} onGo={onGo} />}
    </div>
  );
}

type HitsProps = {
  query: string;
  /** How many match, or null while it isn't known. */
  onCount: (key: string, found: number | null) => void;
  onGo: () => void;
};

function CollectionHits({
  collection,
  query,
  onCount,
  onGo,
}: HitsProps & { collection: CollectionManifest }) {
  const { api, cloud } = useStudio();
  const [load] = useLoad(async () =>
    (await api.listEntries(collection.name)).filter((entry) => entryShownTo(cloud, entry.path)),
  );
  const entries = load.state === 'ready' ? load.value : NONE;
  const list = useEntryRows(collection, entries, { query, filter: 'all', sort: null });
  const ready = load.state === 'failed' || (load.state === 'ready' && list.ready);
  const key = `c:${collection.name}`;
  const found = query === '' ? 0 : list.rows.length;
  useEffect(() => {
    onCount(key, ready ? found : null);
  }, [onCount, key, ready, found]);

  if (load.state === 'failed' && query !== '')
    return (
      <p role="alert" className="m-0 text-small text-danger">
        Couldn’t search {collection.label}.
      </p>
    );
  if (!ready || found === 0) return null;
  // Whose title has the words comes before what only mentions them.
  const words = plain(query).split(/\s+/);
  const titled = (title: string) => words.every((word) => plain(title).includes(word));
  const rows = [
    ...list.rows.filter((row) => titled(row.title)),
    ...list.rows.filter((row) => !titled(row.title)),
  ];
  const icon = <Icon {...collectionIcon(collection)} size={18} />;
  return (
    <Hits title={collection.label} icon={icon} more={rows.length - EACH}>
      {rows.slice(0, EACH).map((row) => (
        <Hit
          key={row.entry.id}
          href={hrefFor({ screen: 'edit', collection: collection.name, id: row.entry.id })}
          title={row.title}
          about={rowText({ ...row, title: '', people: undefined })}
          onGo={onGo}
        />
      ))}
    </Hits>
  );
}

const NONE: never[] = [];

function FormHits({ query, onCount, onGo }: HitsProps) {
  const { api } = useStudio();
  const [load] = useLoad<FormSummary[]>(() => api.listForms().catch(() => []));
  const words = plain(query).split(/\s+/).filter(Boolean);
  const forms =
    load.state === 'ready' && words.length > 0
      ? load.value.filter((form) => words.every((word) => plain(form.title).includes(word)))
      : NONE;
  const ready = load.state !== 'loading';
  const found = forms.length;
  useEffect(() => {
    onCount('forms', ready ? found : null);
  }, [onCount, ready, found]);
  if (found === 0) return null;
  return (
    <Hits title="Forms" icon={<Icon name="forms" size={18} />} more={found - EACH}>
      {forms.slice(0, EACH).map((form) => (
        <Hit
          key={form.name}
          href={hrefFor({ screen: 'form', name: form.name })}
          title={form.title}
          about=""
          onGo={onGo}
        />
      ))}
    </Hits>
  );
}

function Hits({
  title,
  icon,
  more,
  children,
}: {
  title: string;
  icon: ReactNode;
  /** How many matches aren't listed. */
  more: number;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h3 id={id} className="m-0 flex items-center gap-2 text-small text-content-muted">
        {icon}
        {title}
      </h3>
      <ul className="-mx-3 my-0 list-none p-0">{children}</ul>
      {more > 0 && (
        <p className="m-0 text-small text-content-muted">
          {`${String(more)} more in ${title}. Another word narrows it down.`}
        </p>
      )}
    </section>
  );
}

function Hit({
  href,
  title,
  about,
  onGo,
}: {
  href: string;
  title: string;
  about: string;
  onGo: () => void;
}) {
  return (
    <li>
      <Link variant="row" href={href} onPress={onGo} className="rounded-md px-3 py-2">
        <span className="block font-semibold">{title}</span>
        {about !== '' && <span className="block text-small text-content-muted">{about}</span>}
      </Link>
    </li>
  );
}
