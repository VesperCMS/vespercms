import type { CollectionManifest, CollectionSummary } from '@vespercms/core';
import { Icon, InlineStatus, Link } from '@vespercms/ui';
import { useId } from 'react';
import { useStudio } from '../app/context.tsx';
import { formatCount, formatRelative } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { hrefFor } from '../app/router.ts';
import { collectionGroups } from '../app/collection-groups.ts';
import { collectionIcon } from '../app/collection-icon.ts';
import { Screen } from '../app/Screen.tsx';
import { shownTo } from '../cloud/access.ts';
import { DraftsWaiting } from '../cloud/changes.tsx';
import { ScheduledLine } from '../schedule/ScheduledView.tsx';
import { AddNew, Recent } from './Start.tsx';

/**
 * The home screen (spec §10.3): a plain list of collections and singletons,
 * with entry counts and when each was last edited, then what the start page
 * offers. One screen at a time only: among panes, the structure pane lists
 * them, and Home opens on the start page (app/panes.tsx, screens/Start.tsx).
 */
export function Home() {
  const { manifest, api, cloud } = useStudio();
  const [summary] = useLoad(() => api.summary());
  const byName = new Map<string, CollectionSummary>(
    summary.state === 'ready' ? summary.value.map((s) => [s.collection, s]) : [],
  );

  // In the cloud, only what the member can edit (spec §7.5).
  const groups = collectionGroups(manifest.collections.filter((c) => shownTo(cloud, c.name)));

  return (
    <Screen title="Content" afterglow>
      {cloud && (
        <div className="mb-8 max-w-2xl">
          <DraftsWaiting />
        </div>
      )}
      <ScheduledLine className="mb-8 max-w-2xl" />
      {summary.state === 'failed' && (
        <p className="mb-6 text-danger" role="alert">
          Couldn’t load entry counts: {summary.message}
        </p>
      )}
      {manifest.collections.length === 0 ? (
        <p className="max-w-2xl text-content-muted">
          This site has no content collections yet. Add one in{' '}
          <code className="font-mono text-small">src/content.config.ts</code> and it appears here.
        </p>
      ) : (
        <div className="grid max-w-2xl gap-12">
          {groups.map((group) => (
            <CollectionList
              key={group.title}
              heading={group.title}
              collections={group.collections}
              summaries={byName}
              loading={summary.state === 'loading'}
            />
          ))}
          <AddNew />
          <Recent />
        </div>
      )}
    </Screen>
  );
}

function CollectionList({
  heading,
  collections,
  summaries,
  loading,
}: {
  heading: string;
  collections: CollectionManifest[];
  summaries: Map<string, CollectionSummary>;
  loading: boolean;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-heading-2 text-content">
        {heading}
      </h2>
      <ul className="divide-y divide-border border-y border-border">
        {collections.map((collection) => (
          <li
            key={collection.name}
            className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Icon {...collectionIcon(collection)} className="text-content-muted" />
              <Link variant="title" href={hrefFor({ screen: 'list', collection: collection.name })}>
                {collection.label}
              </Link>
            </span>
            <CollectionFacts
              collection={collection}
              summary={summaries.get(collection.name)}
              loading={loading}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CollectionFacts({
  collection,
  summary,
  loading,
}: {
  collection: CollectionManifest;
  summary: CollectionSummary | undefined;
  loading: boolean;
}) {
  const facts: string[] = [];
  if (!collection.editable) facts.push('Read only');
  if (summary) {
    if (!collection.presentation.singleton)
      facts.push(formatCount(summary.count, 'entry', 'entries'));
    if (summary.updatedAt) facts.push(`edited ${formatRelative(summary.updatedAt)}`);
  } else if (loading) {
    facts.push('Loading…');
  }
  return <InlineStatus live={false}>{facts.join(' · ')}</InlineStatus>;
}
