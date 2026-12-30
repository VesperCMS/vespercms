import { entryName, type CollectionManifest, type PublishedFile } from '@vespercms/core';
import { Button, ButtonLink, Link } from '@vespercms/ui';
import { useId, type ReactNode } from 'react';
import { collectionGroups } from '../app/collection-groups.ts';
import { useStudio } from '../app/context.tsx';
import { namesOf, placeOf, type FileName } from '../app/file-names.ts';
import { formatRelative } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { hrefFor } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import { entryShownTo, mayCreateIn, shownTo } from '../cloud/access.ts';
import { useChanges } from '../cloud/changes.tsx';
import { useDrafts } from '../cloud/editor.tsx';

/*
 * The start page (DECISIONS.md, "Home has a start page"): what someone most
 * likely came to do, beside the collections. Something new, what's waiting
 * to be published, and what was published last. Each part is absent when it
 * has nothing to say, and the last two need the cloud.
 */

/** As many as can be taken in at a glance; the rest are a click away in the collections. */
const NEW = 6;
const WAITING = 5;
const RECENT = 6;

/** Beside the collections, the page of its own that Home opens on. */
export function Start() {
  const { account } = useStudio();
  const addable = useAddable();
  const first = account && !account.name.includes('@') ? account.name.trim().split(/\s+/)[0] : '';
  return (
    <Screen title={first ? `Welcome back, ${first}` : 'Welcome back'} afterglow>
      <div className="grid max-w-3xl gap-12">
        <AddNew />
        <Waiting />
        <Recent />
        {addable.length === 0 && (
          <p className="m-0 text-content-muted">
            Everything on the site is under Content, or search for it by name.
          </p>
        )}
      </div>
    </Screen>
  );
}

/** The everyday collections this person can add to. */
function useAddable(): CollectionManifest[] {
  const { manifest, cloud } = useStudio();
  const [main] = collectionGroups(manifest.collections.filter((c) => shownTo(cloud, c.name)));
  return (main?.main ? main.collections : []).filter(
    (collection) =>
      collection.editable && !collection.presentation.singleton && mayCreateIn(cloud, collection),
  );
}

/** "New event" and the like, for the everyday collections this person can add to. */
export function AddNew() {
  const open = useAddable().slice(0, NEW);
  if (open.length === 0) return null;
  return (
    <Part title="Add something new">
      <ul className="m-0 flex list-none flex-wrap gap-3 p-0">
        {open.map((collection) => {
          const name = entryName(collection);
          return (
            <li key={collection.name}>
              <ButtonLink
                icon="add"
                href={hrefFor({ screen: 'new', collection: collection.name })}
                // "New entry" twice over wouldn't say which list it goes in.
                {...(name === 'entry' ? { 'aria-label': `New entry in ${collection.label}` } : {})}
              >
                {name === 'entry' ? `New in ${collection.label}` : `New ${name}`}
              </ButtonLink>
            </li>
          );
        })}
      </ul>
    </Part>
  );
}

/** The site's drafts, newest first, and the way to publish them. */
export function Waiting() {
  const { api, manifest, cloud } = useStudio();
  const changes = useChanges();
  const { drafts } = useDrafts();
  const shown = drafts
    .filter((draft) => draft.files.some((file) => entryShownTo(cloud, file.path)))
    .toSorted((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const some = shown.slice(0, WAITING);
  /** The one file a draft is about: a moved page's draft also holds its order and redirects. */
  const paths = some.map(
    (draft) => draft.files.find((file) => placeOf(manifest, file.path, file.op))?.path,
  );
  const known = paths.filter((path) => path !== undefined);
  const [names] = useLoad(
    () => namesOf(api, manifest, known),
    JSON.stringify(some.map((draft) => [draft.id, draft.updatedAt])),
  );
  if (!cloud || !changes || shown.length === 0) return null;
  const publishes = shown.some(
    (draft) => !draft.held && !draft.unfinished && cloud.draftAccess(draft).publish,
  );
  return (
    <Part title="Waiting to be published">
      <Rows>
        {some.map((draft, index) => {
          const path = paths[index];
          const name =
            path !== undefined && names.state === 'ready' ? names.value.get(path) : undefined;
          return (
            <Row
              key={draft.id}
              name={name}
              title={draft.summary}
              said={[
                `${draft.updatedBy.name}, ${formatRelative(draft.updatedAt)}`,
                draft.unfinished ? 'not finished' : draft.held ? 'scheduled' : '',
              ]}
            />
          );
        })}
      </Rows>
      <div className="-ml-4">
        <Button
          variant="quiet"
          onPress={() => {
            changes.setOpen(true);
          }}
        >
          {shown.length > some.length
            ? `See all ${String(shown.length)} changes`
            : publishes
              ? 'Review and publish…'
              : 'See changes'}
        </Button>
      </div>
    </Part>
  );
}

/** What was published last, by whom: read again once a publish empties a draft. */
export function Recent() {
  const { api, manifest, cloud } = useStudio();
  const { drafts } = useDrafts();
  const [load] = useLoad(
    async () => {
      if (!cloud) return [];
      const files = (await cloud.storage.published()).filter(
        (file) => entryShownTo(cloud, file.path) && placeOf(manifest, file.path) !== null,
      );
      // A few more than are shown, since some may be gone by now.
      const some = files.slice(0, RECENT * 2);
      const names = await namesOf(
        api,
        manifest,
        some.map((file) => file.path),
      );
      return some
        .map((file): [PublishedFile, FileName | undefined] => [file, names.get(file.path)])
        .filter((pair): pair is [PublishedFile, FileName] => pair[1] !== undefined)
        .slice(0, RECENT);
    },
    drafts.map((draft) => draft.id).join('\n'),
  );
  if (load.state !== 'ready' || load.value.length === 0) return null;
  return (
    <Part title="Recently published">
      <Rows>
        {load.value.map(([file, name]) => (
          <Row
            key={file.path}
            name={name}
            title={name.title}
            said={[[file.by?.name, formatRelative(file.at)].filter(Boolean).join(', ')]}
          />
        ))}
      </Rows>
    </Part>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="m-0 text-heading-3 text-content">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return (
    <ul className="m-0 list-none divide-y divide-border border-y border-border p-0">{children}</ul>
  );
}

/** A title that opens it, with what it is and who touched it when beneath. */
function Row({
  name,
  title,
  said,
}: {
  name: FileName | undefined;
  title: string;
  said: readonly string[];
}) {
  return (
    <li className="flex flex-col gap-1 py-3">
      {name ? (
        <Link variant="title" href={hrefFor(name.route)} className="self-start">
          {name.title}
        </Link>
      ) : (
        <span className="font-semibold text-content">{title}</span>
      )}
      <span className="text-small text-content-muted">
        {[name?.kind, ...said].filter(Boolean).join(' · ')}
      </span>
    </li>
  );
}
