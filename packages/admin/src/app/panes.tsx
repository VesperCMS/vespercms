import type { CollectionManifest } from '@vespercms/core';
import { formTitle } from '@vespercms/core/forms';
import { Button, cx, Dialog, focusRing, Icon } from '@vespercms/ui';
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { seesAdmin } from '../admin/access.ts';
import { AdminPane } from '../admin/AdminPane.tsx';
import { People } from '../admin/People.tsx';
import { SettingScreen } from '../admin/settings.tsx';
import { SETTING_LABELS } from '../admin/use-settings.ts';
import { formsOnly, shownTo } from '../cloud/access.ts';
import { FORMS, buildsForms, seesForms } from '../forms/access.ts';
import { FormEditor } from '../forms/FormEditor.tsx';
import { FormPreviewPane } from '../forms/FormPreview.tsx';
import { FormsPane } from '../forms/FormsPane.tsx';
import { useFormTab, useHasFormPreview } from '../forms/store.ts';
import { Submission } from '../forms/Submission.tsx';
import { EntryEditor } from '../screens/EntryEditor.tsx';
import { EntryList } from '../screens/EntryList.tsx';
import { Home } from '../screens/Home.tsx';
import { Start } from '../screens/Start.tsx';
import { ListPane } from '../screens/ListPane.tsx';
import { MediaBrowser } from '../screens/MediaBrowser.tsx';
import { NotFound } from '../screens/NotFound.tsx';
import { PageTree } from '../screens/PageTree.tsx';
import { Redirects } from '../screens/Redirects.tsx';
import { ScheduledLine, ScheduledView } from '../schedule/ScheduledView.tsx';
import { Boundary } from './Boundary.tsx';
import { collectionGroups } from './collection-groups.ts';
import { collectionIcon } from './collection-icon.ts';
import type { Studio } from './context.tsx';
import { useLoad } from './load.ts';
import { hrefFor, type Route } from './router.ts';
import { useKeepFocus } from './keep-focus.ts';
import { DeletedEntry } from '../history/DeletedEntry.tsx';
import { DeletedForm } from '../history/FormVersionView.tsx';
import { HistoryPane } from '../history/HistoryPane.tsx';
import { BESIDE, closeHistory, sameSubject, useHistory } from '../history/store.ts';
import { useMediaQuery } from './media.ts';
import { PaneContext, usePane, type PaneInfo } from './pane-context.ts';
import { PreviewPane } from '../preview/PreviewPane.tsx';
import { PREVIEW, usePreviewOn } from '../preview/store.ts';
import { focusWhenShown } from '../editor/reveal.ts';
import { ReviewScreen } from '../review/ReviewScreen.tsx';
import { FormPlaceContext, type FormPlace } from '../linked/place.ts';
import {
  answerAsking,
  bringForward,
  clearLinked,
  closeLinked,
  formTitle as linkedTitle,
  itemsFor,
  useLinked,
  type LinkedItem,
} from '../linked/store.ts';
import { FailedPart } from './UpdateNotice.tsx';
import { PaneFrame, Screen, StudioHeader, useLeadHeading, useMeasure } from './Screen.tsx';

/*
 * The studio on wide screens, full width: panes side by side, Sanity-style
 * (DECISIONS.md, "The studio is panes, full width"). The structure pane
 * lists the site's collections and is always there, so getting back to them
 * is one click. A collection's list is always a pane of its own, with all of
 * the list's tools, and an entry opens beside it. Each pane scrolls on its
 * own. People can collapse any pane but the deepest into a strip, and the
 * studio folds the earlier ones itself when they don't all fit; a strip
 * opens again with a click. Home opens on the start page. Narrower than 48rem the studio is one screen at a time, as
 * before.
 */

/** Wide enough for panes: below it, one screen at a time. */
export const PANES = '(min-width: 48rem)';

type Width = PaneInfo['width'];

/** Least widths in rem. A folded pane is a strip. */
const WIDTH: Record<Width, number> = { structure: 15, list: 22, flex: 30 };
const STRIP = 2.75;
/** The least a form's preview takes beside the builder. */
const FORM_PREVIEW = 24;

const widthClass: Record<Width, string> = {
  structure: 'w-60 shrink-0',
  list: 'w-88 shrink-0',
  flex: 'min-w-0 flex-1',
};

function useWindowRem(): number {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('resize', onChange);
      return () => {
        window.removeEventListener('resize', onChange);
      };
    },
    () => window.innerWidth / 16,
    () => 80,
  );
}

/** The panes people may collapse, by kind, so a choice holds from one collection to the next. */
type Kind = 'structure' | 'list';

type PaneSpec = {
  id: string;
  kind?: Kind;
  title: string;
  width: Width;
  content: ReactNode;
  /** An entry's form: 0 for the route's own, then the items opened from it (linked/store.ts). */
  form?: { depth: number; item?: LinkedItem };
  /** Stays in the page while it's folded: what's typed in it would be lost. */
  kept?: boolean;
};

const COLLAPSED_KEY = 'vesper:collapsed-panes';

function readCollapsed(): Set<Kind> {
  try {
    const value = localStorage.getItem(COLLAPSED_KEY) ?? '';
    return new Set(value.split(',').filter((k): k is Kind => k === 'structure' || k === 'list'));
  } catch {
    return new Set();
  }
}

/** Panes people collapsed, kept per viewer in this browser. */
function useCollapsed(): [Set<Kind>, (kind: Kind, collapsed: boolean) => void] {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const set = useCallback((kind: Kind, value: boolean) => {
    setCollapsed((now) => {
      const next = new Set(now);
      if (value) next.add(kind);
      else next.delete(kind);
      try {
        localStorage.setItem(COLLAPSED_KEY, [...next].join(','));
      } catch {
        // Kept for this visit only.
      }
      return next;
    });
  }, []);
  return [collapsed, set];
}

/**
 * Which panes fold: the ones people collapsed, then, while they don't fit,
 * the earliest, keeping the deepest and the one opened by hand.
 */
function folded(
  panes: PaneSpec[],
  room: number,
  collapsed: Set<Kind>,
  keep: string | null,
): Set<string> {
  const last = panes.at(-1);
  const out = new Set(
    panes
      .filter((pane) => pane !== last && pane.kind !== undefined && collapsed.has(pane.kind))
      .map((pane) => pane.id),
  );
  const need = () =>
    panes.reduce((sum, pane) => sum + (out.has(pane.id) ? STRIP : WIDTH[pane.width]), 0);
  for (const pane of panes.slice(0, -1)) {
    if (need() <= room) break;
    if (pane.id !== keep) out.add(pane.id);
  }
  // Still too wide with the opened pane open: fold it too, rather than the deepest.
  for (const pane of panes.slice(0, -1)) {
    if (need() <= room) break;
    out.add(pane.id);
  }
  return out;
}

/**
 * With linked items open, the lists fold away and the form in front shares
 * the row with the one it was opened from, where both fit. Every other form
 * is a strip, still in the page behind it, so nothing typed in it is lost.
 */
function foldedForms(
  panes: PaneSpec[],
  room: number,
  front: number,
  keep: string | null,
): Set<string> {
  const forms = panes.filter((pane) => pane.form);
  const fold = (list: string | null, shown: readonly number[]) =>
    new Set(
      panes
        .filter((pane) => (pane.form ? !shown.includes(pane.form.depth) : pane.id !== list))
        .map((pane) => pane.id),
    );
  const need = (out: Set<string>) =>
    panes.reduce((sum, pane) => sum + (out.has(pane.id) ? STRIP : WIDTH[pane.width]), 0);
  const beside = front > 0 ? front - 1 : 1;
  const pair = beside < forms.length ? [front, beside] : [front];
  // Both forms with the list opened by hand, both without it, then one form with and without.
  for (const [list, shown] of [
    [keep, pair],
    [keep, [front]],
  ] as const) {
    const out = fold(list, shown);
    if (need(out) <= room) return out;
  }
  return fold(null, [front]);
}

/**
 * The studio's screens. Wide, they're panes; narrow, the deepest pane alone
 * is the screen. Both are the same tree, so crossing the width keeps the
 * open entry as it is, unsaved changes included.
 */
export function PaneShell({
  route,
  studio,
  wide,
}: {
  route: Route;
  studio: Studio;
  wide: boolean;
}) {
  const room = useWindowRem();
  const [collapsed, setCollapsed] = useCollapsed();
  const [opened, setOpened] = useState<{ key: string; pane: string } | null>(null);
  const routeKey = JSON.stringify(route);
  const linked = useLinked();
  const items = itemsFor(linked, route);
  const base = panesFor(route, studio, wide);
  // Items opened from the entry's relation fields, each a form beside it.
  const all = base.at(-1)?.form
    ? [...base, ...items.map((item, i) => linkedPane(item, i + 1, studio))]
    : base;
  const forms = all.filter((pane) => pane.form);
  const shared = forms.length > 1;
  const front = shared ? Math.min(linked.front ?? forms.length - 1, forms.length - 1) : 0;
  const panes = wide ? all : shared ? forms : all.slice(-1);
  // A form's Submissions tab and the submission beside it go together: on another tab the
  // submission is out of sight, and the builder's preview has its place.
  const inbox = useInboxOpen(route, studio);
  const reading = wide && route.screen === 'submission' ? all.at(-1) : undefined;
  const away = reading && !inbox ? reading : undefined;
  // A strip the studio folded, opened by hand, stays open until the next navigation.
  const keep = opened?.key === routeKey ? opened.pane : null;
  const shownPanes = panes.filter((pane) => pane !== away);
  const last = shared ? forms[front] : shownPanes.at(-1);
  // Another entry was opened: what was beside the last one is gone.
  const stale = linked.items.length > 0 && items.length === 0;
  useEffect(() => {
    if (stale) clearLinked();
  }, [stale]);
  // A linked item that closes gives focus back to the control that opened it.
  const before = useRef(items);
  useEffect(() => {
    const was = before.current;
    before.current = items;
    const closed = was[items.length];
    if (closed && items.length < was.length && items.every((item, i) => item.key === was[i]?.key))
      setTimeout(() => {
        focusWhenShown(closed.from);
      }, 0);
  }, [items]);
  // An entry's history goes beside it, or in its place where there's no room for both. A version
  // chosen in it is shown by the entry's own form (screens/EntryEditor.tsx).
  const subject = useHistory((state) => state.open);
  const choosing = useHistory((state) => state.shown === null);
  const here =
    route.screen === 'edit'
      ? { collection: route.collection, id: route.id }
      : route.screen === 'form'
        ? { collection: FORMS, id: route.name }
        : null;
  const past = subject !== null && sameSubject(subject, here) && !shared ? subject : null;
  const beside = useMediaQuery(BESIDE) && wide;
  const listing = past !== null && (beside || choosing);
  const instead = listing && !beside;
  const left = subject !== null && !sameSubject(subject, here);
  useEffect(() => {
    if (left) closeHistory();
  }, [left]);
  // The preview takes the lists' place while it's on: the form and the page (spec §10.3).
  const on = usePreviewOn(studio.cloud !== undefined);
  const roomy = useMediaQuery(PREVIEW) && wide;
  const previewing =
    roomy &&
    on &&
    studio.preview === true &&
    ((route.screen === 'edit' && !shared && past === null) ||
      // What a review would change, and the page with it changed.
      route.screen === 'review' ||
      route.screen === 'change');
  // A form's preview is always beside it where there's room: it needs no page of the site.
  const formPreview = useHasFormPreview() && roomy && !inbox && past === null;
  // Room for the submission the list opens, where the two fit.
  const toRead = wide && inbox && route.screen === 'form' && room >= 2 * WIDTH.flex + 2 * STRIP;
  const fold = previewing
    ? new Set(panes.filter((pane) => pane !== last && pane.id !== keep).map((pane) => pane.id))
    : shared
      ? wide
        ? foldedForms(panes, room, front, keep)
        : new Set(panes.filter((pane) => pane !== last).map((pane) => pane.id))
      : wide
        ? folded(
            shownPanes,
            room -
              (listing && beside
                ? WIDTH.list
                : formPreview
                  ? FORM_PREVIEW
                  : toRead
                    ? WIDTH.flex
                    : 0),
            collapsed,
            keep,
          )
        : new Set<string>();

  // Collapsing removes the button that was pressed, so focus goes to the strip in its place,
  // and back to the collapse button when the strip opens the pane again.
  const row = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    const selector = focusNext.current;
    if (selector === null) return;
    focusNext.current = null;
    row.current?.querySelector<HTMLElement>(selector)?.focus();
  });

  // The top bar floats over the panes, which scroll from the window's top beneath it, so its
  // glass has something to frost. Each pane starts its content below it (PaneFrame).
  const [bar, barHeight] = useMeasure('height', 56);

  const shell = useRef<HTMLDivElement>(null);
  const keepFocus = useKeepFocus(shell, wide);

  return (
    <div
      ref={shell}
      {...keepFocus}
      className={wide ? 'relative h-dvh overflow-clip' : undefined}
      style={wide ? ({ '--studio-bar': `${String(barHeight)}px` } as CSSProperties) : undefined}
    >
      {wide && (
        <div ref={bar} className="absolute inset-x-0 top-0 z-40">
          <StudioHeader />
        </div>
      )}
      {/* Positioned and clipped: screen-reader-only text deep in a pane's scrolling content is
          positioned absolutely, and with no positioned ancestor it lengthened the page itself.
          `clip`, not `hidden`: a page in the preview that scrolls something into view scrolls
          every scroller around its frame too, and `hidden` is still one. */}
      <div ref={row} className={wide ? 'relative flex h-full overflow-clip' : undefined}>
        {panes.map((pane) => {
          const deepest = pane === last;
          const kind = pane.kind;
          const info: PaneInfo | null = wide
            ? {
                landmark: deepest ? 'main' : pane.form || pane.width === 'flex' ? 'region' : 'nav',
                level: deepest ? 1 : 2,
                // Going back to the tabs isn't a navigation, so the form doesn't take focus.
                focusTarget: away ? pane === away : deepest,
                width: pane.width,
                ...(!deepest && kind
                  ? {
                      onCollapse: () => {
                        focusNext.current = `[data-strip="${CSS.escape(pane.id)}"]`;
                        setCollapsed(kind, true);
                      },
                    }
                  : {}),
                ...(pane.form && pane.form.depth > 0
                  ? {
                      onClose: () => {
                        closeLinked(pane.form?.depth ?? 0);
                      },
                    }
                  : {}),
              }
            : null;
          if (pane.form) {
            const { depth, item } = pane.form;
            const covered = fold.has(pane.id);
            // The history has its place: nothing to go back to but the history's own way out.
            const away = covered || (instead && deepest);
            return (
              <Fragment key={pane.id}>
                {covered && wide && (
                  <PaneStrip
                    id={pane.id}
                    title={linkedTitle(depth) ?? pane.title}
                    onOpen={() => {
                      focusNext.current = `[data-form="${String(depth)}"] h1`;
                      bringForward(depth);
                    }}
                  />
                )}
                {/* Out of sight, never out of the page: its unsaved changes are in it. */}
                <div
                  data-pane={pane.id}
                  data-form={depth}
                  hidden={away}
                  className={
                    wide && !away
                      ? cx(
                          'flex min-h-0 flex-col',
                          paneEdge,
                          previewing && deepest ? 'w-120 shrink-0' : widthClass[pane.width],
                        )
                      : undefined
                  }
                >
                  <FormPlaceContext.Provider value={placeOf(depth, item, shared, deepest, away)}>
                    <PaneContext.Provider value={info}>
                      <Boundary place={routeKey} fallback={paneFailed}>
                        {pane.content}
                      </Boundary>
                    </PaneContext.Provider>
                  </FormPlaceContext.Provider>
                </div>
              </Fragment>
            );
          }
          const covered = fold.has(pane.id);
          const strip = covered && (
            <PaneStrip
              key="strip"
              id={pane.id}
              title={pane.title}
              onOpen={() => {
                focusNext.current = `[data-pane="${CSS.escape(pane.id)}"] ${pane.kept ? 'h2' : '[data-collapse]'}`;
                if (kind && collapsed.has(kind)) setCollapsed(kind, false);
                else setOpened({ key: routeKey, pane: pane.id });
              }}
            />
          );
          if (covered && !pane.kept) return <Fragment key={pane.id}>{strip}</Fragment>;
          return (
            <Fragment key={pane.id}>
              {strip}
              <div
                key="pane"
                data-pane={pane.id}
                hidden={covered || pane === away}
                className={
                  wide && !covered && pane !== away
                    ? cx(
                        'flex min-h-0 flex-col',
                        paneEdge,
                        previewing && deepest ? 'w-120 shrink-0' : widthClass[pane.width],
                      )
                    : undefined
                }
              >
                <PaneContext.Provider value={info}>
                  <Boundary place={routeKey} fallback={paneFailed}>
                    {pane.content}
                  </Boundary>
                </PaneContext.Provider>
              </div>
            </Fragment>
          );
        })}
        {listing && (
          <Boundary place={routeKey} fallback={historyFailed}>
            <HistoryPane subject={past} wide={wide} beside={beside} />
          </Boundary>
        )}
        {previewing && (
          <Boundary place={routeKey} fallback={previewFailed}>
            <PreviewPane />
          </Boundary>
        )}
        {formPreview && (
          <Boundary place={routeKey} fallback={previewFailed}>
            <FormPreviewPane />
          </Boundary>
        )}
        {toRead && <ToRead />}
        {wide && last && last.width !== 'flex' && <Filler />}
      </div>
      <Dialog
        title="Close without saving?"
        role="alertdialog"
        isOpen={linked.asking !== null}
        onOpenChange={(open) => {
          if (!open) answerAsking(false);
        }}
      >
        <p className="mb-6">The changes to this item haven’t been saved. They’ll be lost.</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              answerAsking(false);
            }}
          >
            Keep editing
          </Button>
          <Button
            variant="danger"
            onPress={() => {
              answerAsking(true);
            }}
          >
            Close without saving
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

/**
 * The hairline between panes, from the top bar's bottom edge down. The panes run up
 * beneath the bar, and a line there showed through its glass as a smudge. In forced
 * colours the bar is solid, and the plain border takes the system's colour.
 */
const paneEdge = cx(
  'border-r border-border',
  // Sliced only at the right, so the line's top lands exactly on the bar's height.
  '[border-image:linear-gradient(transparent_var(--studio-bar),var(--color-border)_var(--studio-bar))_0_1_0_0]',
  'forced-colors:[border-image:none]',
);

/** A pane that failed to draw: the others, and the way out of it, still work. */
const paneFailed = (again: () => void) => (
  <Screen title="This part stopped working">
    <div role="alert" className="flex flex-col items-start gap-4">
      <FailedPart
        words="Something went wrong in the studio. Opening it again usually helps."
        button="Open it again"
        again={again}
      />
    </div>
  </Screen>
);

const historyFailed = (again: () => void) => (
  <div className="flex w-88 shrink-0 items-center justify-center p-6">
    <div role="alert" className="flex flex-col items-start gap-4">
      <FailedPart
        words="The history stopped working. What’s open beside it is as you left it."
        button="Open the history again"
        again={again}
      />
      <Button variant="quiet" onPress={closeHistory}>
        Close it
      </Button>
    </div>
  </div>
);

const previewFailed = (again: () => void) => (
  <div className="flex min-w-0 flex-1 items-center justify-center bg-surface-sunken p-6">
    <div role="alert" className="flex flex-col items-start gap-4">
      <FailedPart
        words="The preview stopped working. Your changes in the form are still there."
        button="Open the preview again"
        again={again}
      />
    </div>
  </div>
);

/** Room for the entry a list opens: empty until one is chosen. */
function Filler() {
  return <div aria-hidden="true" data-filler="" className="min-w-0 flex-1 bg-surface-sunken" />;
}

/** Room for the submission a form's list opens. */
function ToRead() {
  return (
    <div
      data-pane="to-read"
      className="flex min-w-0 flex-1 items-center justify-center bg-surface-sunken p-6 text-content-muted"
    >
      <p>Choose a submission to read it.</p>
    </div>
  );
}

/**
 * Whether the open form shows what people sent. Until its editor has said
 * which tab it's on, only a link to a submission says so, or that there's
 * nothing else to show: someone who doesn't build forms has no tabs.
 */
function useInboxOpen(route: Route, studio: Studio): boolean {
  const form =
    route.screen === 'form' ? route.name : route.screen === 'submission' ? route.form : null;
  const tab = useFormTab(form);
  if (form === null || !studio.cloud?.submissions) return false;
  if (!buildsForms(studio)) return true;
  return tab === undefined ? route.screen === 'submission' : tab === 'submissions';
}

/** A folded pane: its name, sideways, and a button that opens it again. */
function PaneStrip({ id, title, onOpen }: { id: string; title: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      data-strip={id}
      onClick={onOpen}
      aria-label={`Show ${title}`}
      title={`Show ${title}`}
      className={cx(
        'flex w-11 shrink-0 flex-col items-center gap-3 text-small text-content-muted hover:bg-surface-sunken hover:text-content',
        paneEdge,
        focusRing,
      )}
      // Below the floating top bar, as a pane's content is.
      style={{ paddingTop: 'calc(var(--studio-bar, 0px) + var(--spacing) * 4)' }}
    >
      <Icon name="pane-expand" size={18} />
      <span aria-hidden="true" className="max-h-80 truncate [writing-mode:vertical-rl]">
        {title}
      </span>
    </button>
  );
}

/** One object per state, so a form is drawn again only when its place changes. */
const places = new Map<string, FormPlace>();
function placeOf(
  depth: number,
  item: LinkedItem | undefined,
  shared: boolean,
  front: boolean,
  covered: boolean,
): FormPlace {
  const key = JSON.stringify([depth, item, shared, front, covered]);
  const place = places.get(key) ?? {
    depth,
    ...(item ? { item } : {}),
    shared,
    front,
    covered,
  };
  if (!places.has(key)) places.set(key, place);
  return place;
}

/** An item opened from a relation field, as a pane. Its form is drawn anew once a new item has an ID. */
function linkedPane(item: LinkedItem, depth: number, studio: Studio): PaneSpec {
  const collection = studio.collection(item.collection);
  return {
    id: `linked:${String(depth)}`,
    title: collection?.label ?? item.collection,
    width: 'flex',
    form: { depth, item },
    content: collection ? (
      <EntryEditor
        key={`${String(item.key)}:${item.id ?? ''}`}
        collection={collection}
        id={item.id}
      />
    ) : (
      <NotFound message={`This site has no collection called “${item.collection}”.`} />
    ),
  };
}

/** The panes a route shows, from the structure pane to the deepest. */
function panesFor(route: Route, studio: Studio, wide: boolean): PaneSpec[] {
  // Someone who only handles forms has their forms, whatever the address says.
  if (formsOnly(studio.cloud)) {
    return formPanes(route, studio) ?? formPanes({ screen: 'forms' }, studio) ?? [];
  }
  const structure: PaneSpec = {
    id: 'structure',
    kind: 'structure',
    title: 'Content',
    width: 'structure',
    content: <StructurePane route={route} studio={studio} />,
  };
  const flex = (id: string, title: string, content: ReactNode): PaneSpec => ({
    id,
    title,
    width: 'flex',
    content,
  });
  if (route.screen === 'home' || route.screen === 'changes') {
    // Wide, the collections are beside it, so Home is what else someone came for.
    // Narrow, Home is the one place that lists them with their counts.
    return [
      structure,
      wide ? flex('start', 'Start', <Start />) : flex('home', 'Content', <Home />),
    ];
  }
  if ((route.screen === 'review' || route.screen === 'change') && studio.cloud) {
    const view = <ReviewScreen key={route.id} kind={route.screen} id={route.id} />;
    return [structure, flex('review', 'Changes', view)];
  }
  if (route.screen === 'media') return [structure, flex('media', 'Media', <MediaBrowser />)];
  if (route.screen === 'redirects') {
    return [structure, flex('redirects', 'Redirects', <Redirects />)];
  }
  const admin = adminPanes(route, studio, wide);
  if (admin) return [structure, ...admin];
  const forms = formPanes(route, studio);
  if (forms) return [structure, ...forms];
  if (route.screen === 'scheduled') {
    return [structure, flex('scheduled', 'Scheduled', <ScheduledView />)];
  }
  if (
    route.screen === 'list' ||
    route.screen === 'edit' ||
    route.screen === 'new' ||
    route.screen === 'copy' ||
    route.screen === 'deleted'
  ) {
    const collection = studio.collection(route.collection);
    if (!collection) {
      return [
        structure,
        flex(
          'missing',
          'Not found',
          <NotFound message={`This site has no collection called “${route.collection}”.`} />,
        ),
      ];
    }
    const deleted = route.screen === 'deleted';
    const currentId = route.screen === 'edit' || deleted ? (route.id ?? null) : null;
    const editor =
      route.screen === 'list' || deleted ? null : (
        <EntryEditor
          key={JSON.stringify(route)}
          collection={collection}
          id={route.screen === 'copy' ? route.id : currentId}
          copy={route.screen === 'copy'}
          {...(route.screen === 'new' && route.parent !== undefined
            ? { parent: route.parent }
            : {})}
        />
      );
    const tree = collection.presentation.tree === true && collection.source.loader === 'glob';
    // A singleton's list only leads to its one entry, so it opens beside the collections.
    if (collection.presentation.singleton) {
      const pane = flex('entry', collection.label, editor ?? <EntryList collection={collection} />);
      return [structure, editor ? { ...pane, form: { depth: 0 } } : pane];
    }
    // The list is a pane of its own, with all its tools, whether or not an entry is open
    // beside it. One screen at a time, a flat collection's list is its table.
    const list: PaneSpec = {
      id: `list:${collection.name}`,
      kind: 'list',
      title: collection.label,
      width: 'list',
      content: tree ? (
        <PageTree collection={collection} currentId={currentId} deleted={deleted} />
      ) : wide ? (
        <ListPane collection={collection} currentId={currentId} deleted={deleted} />
      ) : (
        <EntryList collection={collection} deleted={deleted} />
      ),
    };
    if (deleted && currentId !== null) {
      const view = <DeletedEntry key={currentId} collection={collection} id={currentId} />;
      return [structure, list, flex('deleted', 'Deleted', view)];
    }
    return editor
      ? [structure, list, { ...flex('entry', collection.label, editor), form: { depth: 0 } }]
      : [structure, list];
  }
  return [structure, flex('missing', 'Not found', <NotFound />)];
}

/** Admin's panes: what's in it, and the one that's open. Null for any other route, or person. */
function adminPanes(route: Route, studio: Studio, wide: boolean): PaneSpec[] | null {
  if (!seesAdmin(studio) || !inAdmin(route)) return null;
  // Wide, Admin opens on its first part; one screen at a time, on what's in it.
  const shown: Route = route.screen === 'admin' && wide ? { screen: 'people' } : route;
  const list: PaneSpec = {
    id: 'list:admin',
    kind: 'list',
    title: 'Admin',
    width: 'list',
    content: <AdminPane current={shown.screen === 'setting' ? shown.name : 'people'} />,
  };
  if (shown.screen === 'admin') return [list];
  const part = (title: string, content: ReactNode): PaneSpec => ({
    id: 'admin',
    title,
    width: 'flex',
    content,
  });
  if (shown.screen === 'setting') {
    const { name } = shown;
    return [list, part(SETTING_LABELS[name], <SettingScreen key={name} name={name} />)];
  }
  const at = shown.screen === 'people' ? 'list' : shown.screen === 'person' ? shown.id : null;
  return [list, part('People', <People key={JSON.stringify(shown)} at={at} />)];
}

/** The Forms screens' panes, or null for a route that isn't theirs or this person's. */
function formPanes(route: Route, studio: Studio): PaneSpec[] | null {
  if (!seesForms(studio)) return null;
  const name =
    route.screen === 'form' ? route.name : route.screen === 'submission' ? route.form : null;
  const list: PaneSpec = {
    id: `list:${FORMS.trim()}`,
    kind: 'list',
    title: 'Forms',
    width: 'list',
    content: (
      <FormsPane
        current={route.screen === 'forms-deleted' ? (route.name ?? null) : name}
        deleted={route.screen === 'forms-deleted'}
      />
    ),
  };
  if (route.screen === 'forms') return [list];
  if (route.screen === 'forms-deleted') {
    if (!buildsForms(studio)) return null;
    const gone = route.name;
    return gone === undefined
      ? [list]
      : [
          list,
          {
            id: 'deleted',
            title: 'Deleted',
            width: 'flex',
            content: <DeletedForm key={gone} name={gone} />,
          },
        ];
  }
  if (route.screen === 'submission' && !studio.cloud?.submissions) return null;
  if (name === null && !(route.screen === 'form-new' && buildsForms(studio))) return null;
  const found = studio.manifest.forms.find((form) => form.name === name);
  const form: PaneSpec = {
    id: 'entry',
    title: found ? formTitle(found) : 'Form',
    width: 'flex',
    kept: true,
    // The same form, with or without a submission open beside it.
    content: <FormEditor key={name ?? ' new'} name={name} />,
  };
  return route.screen === 'submission'
    ? [
        list,
        form,
        {
          id: 'submission',
          title: 'Submission',
          width: 'flex',
          content: <Submission key={`${route.form}:${route.id}`} form={route.form} id={route.id} />,
        },
      ]
    : [list, form];
}

const inAdmin = ({ screen }: Route): boolean =>
  screen === 'admin' ||
  screen === 'setting' ||
  screen === 'people' ||
  screen === 'person' ||
  screen === 'person-new';

/** Where a route is, for the structure pane's current item. */
function hereOf(route: Route): string | null {
  if ('collection' in route) return `c:${route.collection}`;
  if (route.screen === 'media') return 'media';
  if (route.screen === 'redirects') return 'redirects';
  if (inAdmin(route)) return 'admin';
  if (
    route.screen === 'forms' ||
    route.screen === 'form' ||
    route.screen === 'form-new' ||
    route.screen === 'forms-deleted' ||
    route.screen === 'submission'
  )
    return 'forms';
  return null;
}

/**
 * A row of the structure pane: square and edge to edge, with the pane's
 * padding inside it, as the list pane's rows are. Plain links get no
 * `data-focus-visible`, so their outline is `focus-visible`'s, drawn inside
 * the row where the pane's scrolling can't clip it.
 */
const structureRow = cx(
  'flex min-h-10 items-center gap-2 px-4 text-body text-content no-underline',
  'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus',
);

/**
 * The structure pane: every collection, then settings, then the site's own
 * places. Always on screen, so the site's content is one click away. With
 * nothing chosen it's the deepest pane, so its heading is the page's `h1`.
 */
function StructurePane({ route, studio }: { route: Route; studio: Studio }) {
  const { manifest, api, cloud, siteUrl } = studio;
  const [summary] = useLoad(() => api.summary(), 'structure');
  const heading = useRef<HTMLHeadingElement>(null);
  useLeadHeading('Content', heading);
  const Subheading = usePane()?.level === 1 ? 'h2' : 'h3';
  const counts = new Map(
    summary.state === 'ready' ? summary.value.map((s) => [s.collection, s.count]) : [],
  );
  const groups = collectionGroups(manifest.collections.filter((c) => shownTo(cloud, c.name)));
  const here = hereOf(route);

  const item = (
    key: string,
    href: string,
    label: string,
    icon: ReactNode,
    detail?: string,
  ): ReactNode => {
    const current = here === key;
    return (
      <li key={key}>
        <a
          href={href}
          aria-current={current ? 'page' : undefined}
          className={cx(
            structureRow,
            current
              ? 'bg-accent-subtle font-semibold hover:bg-accent-subtle-hover'
              : 'hover:bg-surface-sunken',
          )}
        >
          <span className="shrink-0 text-content-muted">{icon}</span>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {detail && <span className="shrink-0 text-caption text-content-muted">{detail}</span>}
        </a>
      </li>
    );
  };
  const collectionItem = (collection: CollectionManifest) => {
    const icon = collectionIcon(collection);
    const count = counts.get(collection.name);
    return item(
      `c:${collection.name}`,
      hrefFor({ screen: 'list', collection: collection.name }),
      collection.label,
      <Icon {...icon} size={18} />,
      count !== undefined && !collection.presentation.singleton
        ? new Intl.NumberFormat().format(count)
        : undefined,
    );
  };

  return (
    <PaneFrame title="Content" headingRef={heading}>
      <div className="py-3">
        <ScheduledLine className="mb-3 px-4" />
        {groups.map((group) => (
          <Fragment key={group.title}>
            {!group.main && (
              <Subheading className="mt-6 mb-1 px-4 text-small text-content-muted">
                {group.title}
              </Subheading>
            )}
            <ul className="flex flex-col gap-0.5">{group.collections.map(collectionItem)}</ul>
          </Fragment>
        ))}
        <Subheading className="mt-6 mb-1 px-4 text-small text-content-muted">Site</Subheading>
        <ul className="flex flex-col gap-0.5">
          {item('media', hrefFor({ screen: 'media' }), 'Media', <Icon name="media" size={18} />)}
          {seesForms(studio) &&
            item('forms', hrefFor({ screen: 'forms' }), 'Forms', <Icon name="forms" size={18} />)}
          {/* Redirects belong to the whole site (spec §7.5): a folder grant doesn't reach them. */}
          {(!cloud || cloud.wholeSite) &&
            item(
              'redirects',
              hrefFor({ screen: 'redirects' }),
              'Redirects',
              <Icon name="redirects" size={18} />,
            )}
          {seesAdmin(studio) &&
            item('admin', hrefFor({ screen: 'admin' }), 'Admin', <Icon name="admin" size={18} />)}
          {siteUrl && (
            <li>
              <a
                href={siteUrl}
                target="_blank"
                rel="noopener"
                className={cx(structureRow, 'hover:bg-surface-sunken')}
              >
                <Icon name="view-on-site" size={18} className="text-content-muted" />
                View site
              </a>
            </li>
          )}
        </ul>
      </div>
    </PaneFrame>
  );
}
