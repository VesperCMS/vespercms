import {
  scheduleTime,
  type Draft,
  type Manifest,
  type PublishResponse,
  type Review,
  type SeenDrafts,
} from '@vespercms/core';
import { Avatar, Button, ButtonLink, Checkbox, Dialog, Drawer, Link, Menu } from '@vespercms/ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useStudio } from '../app/context.tsx';
import { formatCount, formatRelative } from '../app/format.ts';
import { namesOf, placeOf } from '../app/file-names.ts';
import { useLoad } from '../app/load.ts';
import { usePublishedPage } from '../app/page-url.ts';
import { hrefFor, navigate, parseRoute, type KnownRoute, type Route } from '../app/router.ts';
import { changeWords, readChanges } from '../review/load.ts';
import { siteZone } from '../schedule/times.ts';
import { DeployLine, useDrafts } from './editor.tsx';

/*
 * Changes (DECISIONS.md, "Drafts, reviews and Publish live behind a Changes
 * button" and "A review shows what would change"): one quiet button in the
 * top bar, its count in words, opening a drawer with what waits for this
 * person's review, the drafts that are ready and the ones that aren't yet.
 * "Publish 3 changes" is the drawer's one primary button; a review is
 * answered on its own screen, beside what it changes. Only when the studio
 * is connected to the cloud (spec §6.9).
 */

type ChangesState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** A link in the drawer was followed: it closes, and `back` returns to what was behind it. */
  leave: () => void;
  /** Back to the drawer, over the screen it was opened from, saying what came of it. */
  back: (outcome: Outcome) => void;
  outcome: Outcome;
  setOutcome: (outcome: Outcome) => void;
};

const ChangesContext = createContext<ChangesState | null>(null);

/**
 * `linked` is the `#/changes` address, where review emails send an approver:
 * it opens the drawer, and closing the drawer goes back to `#/`, so a reload
 * or Back doesn't open it again.
 */
export function ChangesProvider({ children, linked }: { children: ReactNode; linked: boolean }) {
  const [shown, setShown] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const behind = useRef<Route | null>(null);
  const open = linked || shown;
  const setOpen = useCallback((next: boolean) => {
    setShown(next);
    if (!next) setOutcome(null);
    if (!next && parseRoute(window.location.hash).screen === 'changes') {
      navigate({ screen: 'home' }, { replace: true });
    }
  }, []);
  const leave = useCallback(() => {
    const here = parseRoute(window.location.hash);
    if (here.screen !== 'review' && here.screen !== 'change') behind.current = here;
    setShown(false);
    setOutcome(null);
  }, []);
  const back = useCallback((said: Outcome) => {
    const to = behind.current;
    setOutcome(said);
    if (to && to.screen !== 'not-found' && to.screen !== 'changes') {
      navigate(to);
      setShown(true);
    } else navigate({ screen: 'changes' });
  }, []);
  const value = useMemo(
    () => ({ open, setOpen, leave, back, outcome, setOutcome }),
    [open, setOpen, leave, back, outcome],
  );
  return (
    <ChangesContext.Provider value={value}>
      {children}
      <ChangesDrawer />
    </ChangesContext.Provider>
  );
}

/** Opens and closes the drawer; null when the studio isn't connected. */
export function useChanges(): ChangesState | null {
  return useContext(ChangesContext);
}

/** What waits for this member: drafts, and reviews they can answer. */
function useWaiting() {
  const cloud = useStudio().cloud;
  const { drafts, reviews } = useDrafts();
  const toReview = cloud
    ? reviews.filter(
        (review) =>
          // Asked for changes, it waits for whoever sent it, not for the approver.
          review.state === 'open' &&
          review.requestedBy.id !== cloud.user.id &&
          review.drafts.every((id) => {
            const draft = drafts.find((d) => d.id === id);
            return draft !== undefined && cloud.draftAccess(draft).publish;
          }),
      )
    : [];
  return { drafts, reviews, toReview };
}

/** The top bar's button: "3 changes", and how many wait for this member's review. */
export function ChangesButton() {
  const waiting = useChangesWaiting();
  if (!waiting) return null;
  return (
    <Button variant="quiet" onPress={waiting.open}>
      {waiting.text}
    </Button>
  );
}

/** "3 changes, 1 to review" and what opens them, or null with none: the button's, or a menu item's. */
export function useChangesWaiting(): { text: string; open: () => void } | null {
  const changes = useChanges();
  const { drafts, toReview } = useWaiting();
  if (!changes || drafts.length === 0) return null;
  const text = [
    formatCount(drafts.length, 'change', 'changes'),
    toReview.length > 0 ? `${String(toReview.length)} to review` : '',
  ]
    .filter(Boolean)
    .join(', ');
  return {
    text,
    open: () => {
      changes.setOpen(true);
    },
  };
}

/** How many drafts wait to be published: none when the studio isn't connected. */
export function useDraftsWaiting(): number {
  const changes = useChanges();
  const { drafts } = useDrafts();
  return changes ? drafts.length : 0;
}

/**
 * The line about drafts waiting to be published, which opens Changes: on
 * Home, or among panes beside the collections.
 */
export function DraftsWaiting() {
  const changes = useChanges();
  const count = useDraftsWaiting();
  if (!changes || count === 0) return null;
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>
        {count === 1
          ? '1 draft is waiting to be published.'
          : `${String(count)} drafts are waiting to be published.`}
      </span>
      <Button
        variant="quiet"
        className="-ml-4"
        onPress={() => {
          changes.setOpen(true);
        }}
      >
        See changes
      </Button>
    </p>
  );
}

/** What came of the last thing done here, said at the top of the drawer. */
export type Outcome =
  | {
      kind: 'published';
      commit: string;
      count: number;
      /** The one entry it was, to look at on the site. */
      entry: { collection: string; id: string } | null;
    }
  | { kind: 'requested'; count: number }
  | { kind: 'asked'; name: string }
  | { kind: 'refused'; text: string }
  | { kind: 'failed'; text: string }
  | null;

/** The entry these drafts change, when it's only one. */
function onlyEntry(
  manifest: Manifest,
  drafts: readonly Draft[],
): { collection: string; id: string } | null {
  const [entry, ...more] = drafts
    .flatMap((draft) => draft.files)
    .map((file) => placeOf(manifest, file.path, file.op))
    .filter((place) => place !== null);
  return entry?.screen === 'edit' && more.length === 0
    ? { collection: entry.collection, id: entry.id }
    : null;
}

/** A publish's answer, in the drawer's words. */
export function publishedOutcome(
  manifest: Manifest,
  drafts: readonly Draft[],
  result: PublishResponse,
): Outcome {
  if (result.ok)
    return {
      kind: 'published',
      commit: result.commit,
      count: drafts.length,
      entry: onlyEntry(manifest, drafts),
    };
  return {
    kind: 'refused',
    text:
      result.reason === 'conflict'
        ? `Someone published ${result.conflicts.map((c) => c.path).join(', ')} since its draft began. Open it to compare the two.`
        : result.message,
  };
}

/** What a draft is called in the drawer: the entry it changes, and what kind of thing that is. */
type Named = { title: string; kind: string; route: KnownRoute | null };

/** The drafts' names. Until they're read, and for a deletion, a draft goes by its own summary. */
function useNames(drafts: readonly Draft[], wanted: boolean): (draft: Draft) => Named {
  const { api, manifest } = useStudio();
  const placed = new Map(
    drafts.map((draft) => {
      const entries = draft.files.filter((file) => placeOf(manifest, file.path, file.op) !== null);
      // A collection kept in one file goes by the collection's name.
      return [draft.id, entries.length > 0 ? entries : draft.files.filter((f) => f.op === 'put')];
    }),
  );
  const paths = [...placed.values()].flat().map((file) => file.path);
  const [load] = useLoad(
    () => (wanted ? namesOf(api, manifest, paths) : Promise.resolve(new Map<string, never>())),
    wanted ? JSON.stringify(drafts.map((draft) => [draft.id, draft.updatedAt])) : '',
  );
  return (draft) => {
    const files = placed.get(draft.id) ?? [];
    const [first] = files;
    const route = first ? placeOf(manifest, first.path, first.op) : null;
    const name = first && load.state === 'ready' ? load.value.get(first.path) : undefined;
    const more = files.length - 1;
    return {
      title: name
        ? more > 0
          ? `${name.title} and ${formatCount(more, 'other', 'others')}`
          : name.title
        : draft.summary,
      kind: name?.kind ?? '',
      route: name?.route ?? route,
    };
  };
}

function ChangesDrawer() {
  const { cloud, manifest } = useStudio();
  const changes = useChanges();
  const { drafts, reviews, toReview } = useWaiting();
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [discarding, setDiscarding] = useState<Draft | null>(null);
  const outcome = changes?.outcome ?? null;
  const open = changes?.open ?? false;
  const page = usePublishedPage(outcome?.kind === 'published' ? outcome.entry : null);
  const named = useNames(drafts, open);
  // Each draft as it was when the drawer first showed it. The list follows what
  // others save, and a change landing under someone's pointer mustn't go out unread.
  const seen = useRef<SeenDrafts>({});
  useEffect(() => {
    seen.current = open && cloud ? { ...cloud.drafts.contents(), ...seen.current } : {};
  }, [open, drafts, cloud]);
  if (!cloud || !changes) return null;
  const { setOutcome } = changes;
  const mine = (by: { id: string }) => by.id === cloud.user.id;
  const who = (by: { id: string; name: string }) => (mine(by) ? 'You' : by.name);
  const reviewOf = (draft: Draft) => reviews.find((review) => review.id === draft.review);

  /** Sent back, and not changed since: it waits for whoever asked. */
  const sentBack = (draft: Draft): Review | null => {
    const review = reviewOf(draft);
    const answer = review?.comments.at(-1);
    return review?.state === 'changes-requested' && (!answer || draft.updatedAt <= answer.at)
      ? review
      : null;
  };
  // A held draft waits for its time (spec §6.17); it's cancelled or rescheduled from its entry.
  // One that isn't finished can't go anywhere until its fields are right, and one that someone
  // asked this person about is answered with the rest of its review.
  const asked = new Set(toReview.flatMap((review) => review.drafts));
  const free = drafts.filter(
    (d) => !d.held && !d.unfinished && !asked.has(d.id) && sentBack(d) === null,
  );
  const publishable = free.filter((d) => cloud.draftAccess(d).publish);
  // An editor whose every draft here needs an approver is offered the review, as a contributor is.
  const publishes = publishable.length > 0 || toReview.length > 0;
  const ready = publishes
    ? publishable
    : free.filter((d) => cloud.draftAccess(d).edit && reviewOf(d)?.state !== 'open');
  /** What an approver wants changed, for the person who asked them. */
  const wanted = reviews.filter(
    (review) =>
      mine(review.requestedBy) &&
      review.drafts.some((id) => drafts.some((d) => d.id === id && sentBack(d) === review)),
  );
  const answered = new Set(wanted.flatMap((review) => review.drafts));
  const rest = drafts.filter((d) => !asked.has(d.id) && !answered.has(d.id) && !ready.includes(d));
  const waiting = rest.filter((d) => reviewOf(d)?.state === 'open' && !d.held && !d.unfinished);
  const notReady = rest.filter((d) => !waiting.includes(d));
  const zone = siteZone(manifest).zone;
  // Everything that's ready starts chosen, until the member changes that.
  const selected = chosen ?? new Set(ready.map((d) => d.id));
  const picked = ready.filter((d) => selected.has(d.id));

  const act = async () => {
    if (picked.length === 0) return;
    setBusy(true);
    setOutcome(null);
    try {
      if (publishes) {
        const result = await cloud.drafts.publish(
          picked.map((d) => d.id),
          seen.current,
        );
        // Told what changed, they decide on what's there now.
        if (!result.ok && result.reason === 'changed') seen.current = cloud.drafts.contents();
        setOutcome(publishedOutcome(manifest, picked, result));
      } else {
        await cloud.drafts.requestReview(
          picked.map((d) => d.id),
          '',
        );
        setOutcome({ kind: 'requested', count: picked.length });
      }
      setChosen(null);
    } catch (error) {
      setOutcome({ kind: publishes ? 'refused' : 'failed', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };

  /** Why a draft can't go out yet, after what it is. */
  const held = (draft: Draft): string => {
    if (draft.unfinished) return 'Not finished';
    if (draft.held)
      return `Scheduled for ${scheduleTime(new Date(draft.held.at), zone, new Date())}`;
    const review = sentBack(draft);
    const answer = review?.comments.at(-1);
    if (review && answer)
      return `Waiting for ${review.requestedBy.name}. ${who(answer.by)} said: “${answer.body}”`;
    return publishes ? 'Needs an approver' : '';
  };
  const row = (draft: Draft, meta: string, leading?: ReactNode) => (
    <DraftRow
      key={draft.id}
      draft={draft}
      name={named(draft)}
      meta={meta}
      leading={leading}
      onDiscard={
        cloud.draftAccess(draft).edit
          ? () => {
              setDiscarding(draft);
            }
          : undefined
      }
    />
  );
  const touched = (draft: Draft) => `${who(draft.updatedBy)}, ${formatRelative(draft.updatedAt)}`;

  return (
    <Drawer title="Changes" isOpen={open} onOpenChange={changes.setOpen}>
      <div className="flex flex-col gap-8">
        <Said outcome={outcome} page={page} />
        {drafts.length === 0 && (
          <p className="m-0 text-content-muted">Nothing is waiting to be published.</p>
        )}

        {toReview.length > 0 && (
          <Section title="Waiting for your review">
            {toReview.map((review) => (
              <ReviewCard
                key={review.id}
                by={review.requestedBy.name}
                when={`Asked ${formatRelative(review.requestedAt)}`}
                label={`${review.requestedBy.name} asked ${formatRelative(review.requestedAt)}`}
                words={review.comments.at(-1)?.body}
                drafts={drafts.filter((draft) => review.drafts.includes(draft.id))}
                named={named}
              >
                <ButtonLink
                  href={hrefFor({ screen: 'review', id: review.id })}
                  onPress={changes.leave}
                  aria-label={`Review ${review.drafts.length === 1 ? 'the change' : `${String(review.drafts.length)} changes`} from ${review.requestedBy.name}`}
                  className="w-full"
                >
                  {review.drafts.length === 1
                    ? 'Review the change'
                    : `Review ${String(review.drafts.length)} changes`}
                </ButtonLink>
              </ReviewCard>
            ))}
          </Section>
        )}

        {wanted.length > 0 && (
          <Section title="Changes asked for">
            {wanted.map((review) => {
              const answer = review.comments.at(-1);
              const own = drafts.filter((draft) => review.drafts.includes(draft.id));
              return (
                <ReviewCard
                  key={review.id}
                  by={answer?.by.name ?? ''}
                  when={`Answered ${formatRelative(answer?.at ?? review.requestedAt)}`}
                  label={`${answer?.by.name ?? ''} asked for changes`}
                  words={answer?.body}
                  drafts={own}
                  named={named}
                >
                  {own.map((draft) => {
                    const { route, title } = named(draft);
                    return (
                      route && (
                        <ButtonLink
                          key={draft.id}
                          href={hrefFor(route)}
                          onPress={changes.leave}
                          aria-label={`Open ${title}`}
                          className="w-full"
                        >
                          {own.length === 1 ? 'Open it' : `Open ${title}`}
                        </ButtonLink>
                      )
                    );
                  })}
                </ReviewCard>
              );
            })}
          </Section>
        )}

        {(ready.length > 0 || toReview.length > 0) && (
          <Section title={publishes ? 'Ready to publish' : 'Ready to send'}>
            {ready.length === 0 ? (
              <p className="m-0 text-content-muted">Nothing else is ready.</p>
            ) : (
              <>
                <Rows>
                  {ready.map((draft) =>
                    row(
                      draft,
                      touched(draft),
                      <Checkbox
                        isSelected={selected.has(draft.id)}
                        onChange={(on) => {
                          const next = new Set(selected);
                          if (on) next.add(draft.id);
                          else next.delete(draft.id);
                          setChosen(next);
                        }}
                        // The whole left of the row, for a thumb.
                        className="-my-3 -ml-2 [&>label]:py-3 [&>label]:pl-2"
                      >
                        <span className="sr-only">{named(draft).title}</span>
                      </Checkbox>,
                    ),
                  )}
                </Rows>
                <Button
                  variant="primary"
                  isPending={busy}
                  onPress={() => void act()}
                  isDisabled={picked.length === 0}
                  className="w-full"
                >
                  {publishes
                    ? `Publish ${formatCount(picked.length, 'change', 'changes')}`
                    : `Request review for ${formatCount(picked.length, 'change', 'changes')}`}
                </Button>
              </>
            )}
          </Section>
        )}

        {waiting.length > 0 && (
          <Section title="Waiting for review">
            <Rows>
              {waiting.map((draft) => {
                const review = reviewOf(draft);
                return row(
                  draft,
                  review
                    ? `${who(review.requestedBy)} asked ${formatRelative(review.requestedAt)}`
                    : '',
                );
              })}
            </Rows>
          </Section>
        )}

        {notReady.length > 0 && (
          <Section title="Not ready yet">
            <Rows>
              {notReady.map((draft) =>
                row(
                  draft,
                  sentBack(draft)
                    ? held(draft)
                    : [touched(draft), held(draft)].filter(Boolean).join(' · '),
                ),
              )}
            </Rows>
          </Section>
        )}
      </div>
      <Dialog
        title={`Discard the draft of “${discarding ? named(discarding).title : ''}”?`}
        role="alertdialog"
        isOpen={discarding !== null}
        onOpenChange={(open) => {
          if (!open) setDiscarding(null);
        }}
      >
        <p className="mb-6">The changes that haven’t been published are thrown away.</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              setDiscarding(null);
            }}
          >
            Keep the draft
          </Button>
          <Button
            variant="danger"
            onPress={() => {
              const draft = discarding;
              setDiscarding(null);
              if (draft) {
                const { title } = named(draft);
                setOutcome(null);
                cloud.drafts.discard(draft.id).catch((error: unknown) => {
                  setOutcome({
                    kind: 'failed',
                    text: `The draft of “${title}” wasn’t discarded. ${messageOf(error)}`,
                  });
                });
              }
            }}
          >
            Discard draft
          </Button>
        </div>
      </Dialog>
    </Drawer>
  );
}

/** What came of the last thing done. */
function Said({ outcome, page }: { outcome: Outcome; page: string | null }) {
  if (!outcome) return null;
  if (outcome.kind === 'refused' || outcome.kind === 'failed')
    return (
      <p role="alert" className="m-0 rounded-md border border-danger bg-surface-raised p-4">
        {outcome.kind === 'refused' ? `Nothing was published. ${outcome.text}` : outcome.text}
      </p>
    );
  return (
    <div role="status" className="flex flex-col gap-1 rounded-md bg-accent-subtle px-4 py-3">
      <p className="m-0 font-semibold">
        {outcome.kind === 'published'
          ? `Published ${formatCount(outcome.count, 'change', 'changes')}.`
          : outcome.kind === 'requested'
            ? 'Sent for review.'
            : `Sent to ${outcome.name}.`}
      </p>
      {outcome.kind === 'published' ? (
        <DeployLine commit={outcome.commit} page={page} />
      ) : (
        <p className="m-0 text-small text-content-muted">
          {outcome.kind === 'requested'
            ? `An approver will publish ${outcome.count === 1 ? 'it' : 'them'} or ask for changes.`
            : 'It comes back here once it’s changed and sent again.'}
        </p>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="m-0 text-heading-3 text-content">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return (
    <ul className="m-0 list-none divide-y divide-border border-y border-border p-0">{children}</ul>
  );
}

/** One draft: its title opens what it changes, and the rest is in its menu. */
function DraftRow({
  draft,
  name: { title, kind, route },
  meta,
  leading,
  onDiscard,
}: {
  draft: Draft;
  name: Named;
  meta: string;
  leading?: ReactNode;
  onDiscard: (() => void) | undefined;
}) {
  const changes = useChanges();
  const what: KnownRoute = { screen: 'change', id: draft.id };
  const go = (to: KnownRoute) => {
    changes?.leave();
    navigate(to);
  };
  return (
    <li className="flex items-center gap-2 py-3">
      {leading}
      <div className="flex min-w-0 flex-1 flex-col">
        <Link
          variant="title"
          href={hrefFor(what)}
          onPress={changes?.leave}
          className="self-start break-words"
        >
          {title}
        </Link>
        <span className="text-small break-words text-content-muted">
          {[kind, meta].filter(Boolean).join(' · ')}
        </span>
      </div>
      <Menu
        label={`Actions for ${title}`}
        items={[
          { id: 'what', label: 'See what changed' },
          ...(route ? [{ id: 'open', label: 'Open' }] : []),
          ...(onDiscard ? [{ id: 'discard', label: 'Discard…', isDanger: true }] : []),
        ]}
        onAction={(action) => {
          if (action === 'what') go(what);
          if (action === 'open' && route) go(route);
          if (action === 'discard') onDiscard?.();
        }}
      />
    </li>
  );
}

/** A review: who wrote, what they said, which entries it's about, and the way on. */
function ReviewCard({
  by,
  when,
  label,
  words,
  drafts,
  named,
  children,
}: {
  by: string;
  when: string;
  label: string;
  words: string | undefined;
  drafts: readonly Draft[];
  named: (draft: Draft) => Named;
  children: ReactNode;
}) {
  const { api, manifest, cloud } = useStudio();
  const [load] = useLoad(
    async () =>
      cloud ? (await readChanges({ api, manifest, storage: cloud.storage }, drafts)).items : [],
    JSON.stringify(drafts.map((draft) => [draft.id, draft.updatedAt])),
  );
  // Until what changed is read, or if it can't be, the drafts' names are enough to go by.
  const entries =
    load.state === 'ready' && load.value.length > 0
      ? load.value.map((item) => ({
          key: item.key,
          title: item.title,
          meta: `${item.kind} · ${changeWords(item)}`,
        }))
      : drafts.map((draft) => {
          const { title, kind } = named(draft);
          return { key: draft.id, title, meta: kind };
        });
  return (
    <article
      aria-label={label}
      className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4"
    >
      <div className="flex items-center gap-3">
        <Avatar name={by} size={32} />
        <div className="min-w-0">
          <p className="m-0 truncate font-semibold">{by}</p>
          <p className="m-0 text-small text-content-muted">{when}</p>
        </div>
      </div>
      {words && <p className="m-0 break-words whitespace-pre-wrap">{words}</p>}
      <ul className="m-0 flex list-none flex-col gap-2 border-t border-border p-0 pt-3">
        {entries.map(({ key, title, meta }) => (
          <li key={key}>
            <p className="m-0 font-semibold break-words">{title}</p>
            <p className="m-0 text-small text-content-muted">{meta}</p>
          </li>
        ))}
      </ul>
      {children}
    </article>
  );
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
