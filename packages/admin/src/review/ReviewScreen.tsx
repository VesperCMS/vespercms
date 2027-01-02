import { draftContents, type Draft, type Review, type SeenDrafts } from '@vespercms/core';
import { Avatar, Button, ButtonLink, Link, TextArea, ToggleButton } from '@vespercms/ui';
import { useEffect, useRef, useState } from 'react';
import { BackTo } from '../app/EditorBar.tsx';
import { useStudio } from '../app/context.tsx';
import { formatCount, formatRelative } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { useMediaQuery } from '../app/media.ts';
import { onSite } from '../app/page-url.ts';
import { usePane } from '../app/pane-context.ts';
import { hrefFor, setLeaveGuard } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import { messageOf, publishedOutcome, useChanges } from '../cloud/changes.tsx';
import { useDrafts } from '../cloud/editor.tsx';
import { PREVIEW, setPreviewEntry, setPreviewOn, usePreviewOn } from '../preview/store.ts';
import { textsOf } from '../preview/text.ts';
import { FieldChange } from './FieldChange.tsx';
import { changeWords, readChanges, type ChangedItem } from './load.ts';

/*
 * What a review asks to publish, or what one draft changes, and the answer
 * to it (DECISIONS.md, "A review shows what would change"). It's reached
 * from Changes and goes back there, where what came of it is said.
 */

/** What this screen shows, held as it was first shown: what's answered is what was read. */
type Shown = { review: Review | null; drafts: readonly Draft[]; seen: SeenDrafts };

const seenOf = (drafts: readonly Draft[]): SeenDrafts =>
  Object.fromEntries(drafts.map((draft) => [draft.id, draftContents(draft)]));

export function ReviewScreen({ kind, id }: { kind: 'review' | 'change'; id: string }) {
  const { cloud } = useStudio();
  const { drafts, reviews, complete } = useDrafts();
  const changes = useChanges();
  const review = kind === 'review' ? (reviews.find((one) => one.id === id) ?? null) : null;
  const ids = kind === 'review' ? (review?.drafts ?? []) : [id];
  const now = ids
    .map((one) => drafts.find((draft) => draft.id === one))
    .filter((draft) => draft !== undefined);
  const found = ids.length > 0 && now.length === ids.length;
  const [shown, setShown] = useState<Shown | null>(null);
  if (shown === null && found) setShown({ review, drafts: now, seen: seenOf(now) });
  if (!cloud || !changes) return null;
  if (shown)
    return (
      <Answer
        // Afresh once they ask for the latest: what was typed about the last one is about that one.
        key={JSON.stringify(shown.seen)}
        shown={shown}
        state={
          !found || (shown.review !== null && review?.state !== shown.review.state)
            ? 'over'
            : JSON.stringify(seenOf(now)) === JSON.stringify(shown.seen)
              ? 'same'
              : 'changed'
        }
        onLatest={() => {
          setShown(null);
        }}
      />
    );
  return (
    <Screen title="What changed" column>
      <div className="mx-auto flex max-w-editor flex-col items-start gap-4">
        {complete ? (
          <>
            <p className="m-0">This was already published, sent back or discarded.</p>
            <Button
              onPress={() => {
                changes.back(null);
              }}
            >
              Back to Changes
            </Button>
          </>
        ) : (
          <p role="status" className="m-0 text-content-muted">
            Loading the change…
          </p>
        )}
      </div>
    </Screen>
  );
}

function Answer({
  shown: { review, drafts, seen },
  state,
  onLatest,
}: {
  shown: Shown;
  state: 'same' | 'changed' | 'over';
  onLatest: () => void;
}) {
  const studio = useStudio();
  const { api, manifest, cloud, siteUrl } = studio;
  const changes = useChanges();
  const pane = usePane();
  const [load, reload] = useLoad(async () =>
    cloud
      ? readChanges({ api, manifest, storage: cloud.storage }, drafts)
      : { items: [], others: [] },
  );
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Each takes the other's place, and focus goes along: to the box, and back to its button.
  const answer = useRef<HTMLDivElement>(null);
  const turned = useRef(false);
  useEffect(() => {
    if (turned.current)
      answer.current?.querySelector<HTMLElement>(asking ? 'textarea' : '[data-ask]')?.focus();
    turned.current = true;
  }, [asking]);

  // An answer half written isn't lost to a press of Back.
  const unsent = useRef(false);
  useEffect(() => {
    unsent.current = asking && text.trim() !== '';
  }, [asking, text]);
  useEffect(() => setLeaveGuard(() => unsent.current), []);

  const items = load.state === 'ready' ? load.value.items : [];
  const paged = items.filter((item) => item.page?.url);
  const [chosen, setChosen] = useState<string | null>(null);
  const beside = paged.find((item) => item.key === chosen) ?? paged[0];
  const previewable = useMediaQuery(PREVIEW) && studio.preview === true && pane !== null;
  const previewOn = usePreviewOn(cloud !== undefined);
  const page = previewable && previewOn ? beside?.page : undefined;
  useEffect(() => {
    if (!page) return;
    const words = textsOf(page.values);
    setPreviewEntry({
      collection: page.collection,
      id: page.id,
      url: page.url,
      text: words,
      saved: words,
    });
  }, [page]);
  if (!cloud || !changes) return null;

  const mine = (by: { id: string }) => by.id === cloud.user.id;
  const toAnswer = review?.state === 'open' && !mine(review.requestedBy);
  const publishes =
    state !== 'over' &&
    drafts.every((one) => cloud.draftAccess(one).publish && !one.held && !one.unfinished);
  const [only] = drafts;
  const title = review
    ? `${mine(review.requestedBy) ? 'You' : review.requestedBy.name} asked for a review`
    : 'What changed';
  const count = load.state === 'ready' ? Math.max(items.length, 1) : drafts.length;
  const words = review
    ? [capital(formatRelative(review.requestedAt)), formatCount(count, 'change', 'changes')]
    : only
      ? [`${mine(only.updatedBy) ? 'You' : only.updatedBy.name}, ${formatRelative(only.updatedAt)}`]
      : [];
  const first = review?.requestedBy.name.trim().split(/\s+/)[0] ?? '';

  const publish = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await cloud.drafts.publish(
        drafts.map((one) => one.id),
        seen,
      );
      const outcome = publishedOutcome(manifest, drafts, result);
      if (result.ok) changes.back(outcome);
      else if (outcome?.kind === 'refused') setProblem(`Nothing was published. ${outcome.text}`);
    } catch (error) {
      setProblem(`Nothing was published. ${messageOf(error)}`);
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    if (!review) return;
    setBusy(true);
    setProblem(null);
    try {
      await cloud.drafts.answer(review.id, 'request-changes', text.trim());
      unsent.current = false;
      changes.back({ kind: 'asked', name: review.requestedBy.name });
    } catch (error) {
      // What they wrote stays in the box, to send again.
      setProblem(`Your answer wasn’t sent. ${messageOf(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={title}
      hideTitle
      bar={
        <div className="flex min-h-10 min-w-0 flex-1 items-center gap-1 sm:gap-4">
          <BackTo
            onPress={() => {
              changes.back(null);
            }}
          >
            Changes
          </BackTo>
          <div className="flex min-w-0 flex-1 flex-col">
            {/* The heading says the same to a screen reader. */}
            <span aria-hidden="true" className="truncate font-semibold text-content">
              {title}
            </span>
            <span className="truncate text-small text-content-muted">{words.join(' · ')}</span>
          </div>
          {previewable && paged.length > 0 && (
            <ToggleButton isSelected={previewOn} onChange={setPreviewOn}>
              Preview
            </ToggleButton>
          )}
        </div>
      }
    >
      <div className="mx-auto flex max-w-editor flex-col gap-8">
        {review?.comments.map((comment) => (
          <div key={`${comment.at}-${comment.by.id}`} className="flex gap-3">
            <Avatar name={comment.by.name} size={32} className="mt-2" />
            <div className="min-w-0 flex-1 rounded-md border border-border bg-surface-raised px-4 py-3">
              <p className="m-0 text-small text-content-muted">
                {mine(comment.by) ? 'You' : comment.by.name}
              </p>
              <p className="m-0 break-words whitespace-pre-wrap">{comment.body}</p>
            </div>
          </div>
        ))}
        {state === 'changed' && (
          <div
            role="status"
            className="flex flex-col items-start gap-3 rounded-md border border-warning bg-surface-raised p-4"
          >
            <p className="m-0">Someone saved a newer version while you were reading this one.</p>
            <Button onPress={onLatest}>Show the latest</Button>
          </div>
        )}
        {state === 'over' && !busy && (
          <p role="status" className="m-0 rounded-md bg-accent-subtle px-4 py-3">
            This was published, sent back or discarded while you were reading it.
          </p>
        )}
        {load.state === 'loading' && (
          <p role="status" className="m-0 text-content-muted">
            Loading what changed…
          </p>
        )}
        {load.state === 'failed' && (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="m-0">What changed couldn’t be read. {load.message}</p>
            <Button onPress={reload}>Try again</Button>
          </div>
        )}
        {items.map((item) => (
          <Item
            key={item.key}
            item={item}
            siteUrl={siteUrl}
            onShow={
              page && paged.length > 1 && item !== beside && item.page?.url
                ? () => {
                    setChosen(item.key);
                  }
                : undefined
            }
          />
        ))}
        {load.state === 'ready' && load.value.others.length > 0 && (
          <section aria-labelledby="review-others" className="flex flex-col gap-2">
            <h2 id="review-others" className="m-0 text-heading-3 text-content">
              {items.length > 0 ? 'Goes along with it' : 'What changes'}
            </h2>
            <ul className="m-0 flex flex-col gap-1 pl-6">
              {load.value.others.map((other) => (
                <li key={other} className="break-words">
                  {other}
                </li>
              ))}
            </ul>
          </section>
        )}
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-surface-raised p-4">
            {problem}
          </p>
        )}
      </div>
      {publishes && load.state === 'ready' && (
        <div
          // In reach however long the change is, to the edges of the screen or the pane.
          className={`sticky bottom-0 z-10 mt-8 bg-surface border-t border-border py-3 ${pane ? '-mx-6 -mb-16 px-6' : '-mx-4 -mb-16 px-4'}`}
        >
          <div ref={answer} className="mx-auto max-w-editor">
            {asking ? (
              <div className="flex flex-col gap-3">
                <TextArea label="What should change?" value={text} onChange={setText} rows={3} />
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="primary"
                    isPending={busy}
                    isDisabled={text.trim() === ''}
                    onPress={() => void send()}
                  >
                    {`Send to ${first}`}
                  </Button>
                  <Button
                    variant="quiet"
                    onPress={() => {
                      setAsking(false);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  isPending={busy}
                  isDisabled={state === 'changed'}
                  onPress={() => void publish()}
                >
                  {count === 1
                    ? 'Publish'
                    : count === 2
                      ? 'Publish both'
                      : `Publish all ${String(count)}`}
                </Button>
                {toAnswer && (
                  <Button
                    data-ask=""
                    onPress={() => {
                      setAsking(true);
                    }}
                  >
                    Ask for changes
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </Screen>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** An entry or a form that would change, and how. */
function Item({
  item,
  siteUrl,
  onShow,
}: {
  item: ChangedItem;
  siteUrl: string | undefined;
  /** Shows its page in the preview beside this, where another's is there. */
  onShow: (() => void) | undefined;
}) {
  const { route } = item;
  const live = item.state === 'changed' && siteUrl !== undefined ? item.published : null;
  return (
    <section aria-label={item.title} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-heading-2 break-words text-content">{item.title}</h2>
          <p className="m-0 text-small text-content-muted">
            {`${item.kind} · ${changeWords(item)}`}
          </p>
        </div>
        {onShow && (
          <Button variant="quiet" aria-label={`Show ${item.title} in the preview`} onPress={onShow}>
            Show page
          </Button>
        )}
        {route && (
          <ButtonLink
            variant="quiet"
            href={hrefFor(route)}
            aria-label={`Open ${item.title} to edit it`}
          >
            Open
          </ButtonLink>
        )}
      </div>
      {item.fields.map((field) => (
        <FieldChange key={field.key} field={field} isNew={item.state === 'new'} />
      ))}
      <p className="m-0 text-small text-content-muted">
        {item.state === 'new'
          ? 'It isn’t on the site yet, so all of it is new.'
          : item.state === 'deleted'
            ? 'Publishing this deletes it from the site.'
            : item.fields.length === 0
              ? 'It was saved again, and reads the same as it does now.'
              : 'Everything else is the same.'}
        {live && (
          <>
            {' '}
            <Link href={onSite(live, siteUrl)} target="_blank" rel="noopener">
              See it on the site now
            </Link>
          </>
        )}
      </p>
    </section>
  );
}
