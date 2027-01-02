import {
  type A11yNote,
  decodeData,
  deepEqual,
  encodeValue,
  entryKey,
  entryName,
  entryPath as treePathOf,
  formatYamlSnippet,
  hasDraftField,
  lineEndings,
  scheduleTime,
  titleOf as titleInList,
  type BodyFormat,
  type BodyIssue,
  type CollectionManifest,
  type DataObject,
  type DataValue,
  type EntryDocument,
  type FieldIssue,
  type FieldModel,
  type Draft,
  type PageTreeNode,
  type Review,
  takesFolder,
  type EntrySummary,
  type AddressChange,
  type SaveRequest,
  type SaveResponse,
  followRename,
} from '@vespercms/core';
import {
  Button,
  Dialog,
  ErrorSummary,
  IconButton,
  Link,
  Menu,
  Select,
  Tabs,
  TextArea,
  TextField,
  ToggleButton,
  type MenuItem,
} from '@vespercms/ui';
import {
  Fragment,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ApiError } from '../app/api.ts';
import { useStudio } from '../app/context.tsx';
import { useMediaQuery } from '../app/media.ts';
import { onSite, pageAddress, pageUrl, useFunctionUrl } from '../app/page-url.ts';
import {
  PREVIEW,
  setChosen,
  setPreviewEntry,
  setPreviewOn,
  usePreview,
  usePreviewOn,
} from '../preview/store.ts';
import { findInSource, textsOf } from '../preview/text.ts';
import { formatCount, formatRelative } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { PaneContext, usePane } from '../app/pane-context.ts';
import {
  entriesChanged,
  entryRenamed,
  onEntriesRewritten,
  onEntryRenamed,
} from '../app/entries-changed.ts';
import { isRefreshing } from '../app/refresh.ts';
import { hasUnsavedChanges, hrefFor, navigate, setLeaveGuard } from '../app/router.ts';
import { BackTo, BarLead, BarStatus } from '../app/EditorBar.tsx';
import { Screen, useMeasure } from '../app/Screen.tsx';
import { arrangeFields } from '../editor/arrange.ts';
import { ClashNotice, listed, someone } from '../editor/ClashNotice.tsx';
import { copiedValues } from '../editor/copy.ts';
import {
  EditorContext,
  idScope,
  useEditor,
  useEntryValues,
  ValuesContext,
  type EditorState,
} from '../editor/context.tsx';
import { Field } from '../editor/Field.tsx';
import { HeadingField } from '../editor/HeadingField.tsx';
import {
  formStateOf,
  reconcile,
  type Clash,
  type FormState,
  type Reconciled,
  type StartedFrom,
} from '../editor/reconcile.ts';
import { deleteWords } from '../app/delete-words.ts';
import { focusWhenShown, REVEAL_EVENT } from '../editor/reveal.ts';
import { issuePlace, issueTarget } from '../editor/target.ts';
import {
  fieldId,
  getIn,
  initialValues,
  keyOf,
  pathKey,
  setIn,
  type ValuePath,
} from '../editor/values.ts';
import { FormPlaceContext, formScope, useFormPlace, type FormPlace } from '../linked/place.ts';
import { PastFilesContext } from '../app/file-url.tsx';
import { useKeepsHistory } from '../history/available.ts';
import { restored as withVersion } from '../history/compare.ts';
import {
  BESIDE,
  closeHistory,
  openHistory,
  sameSubject,
  setNow,
  showVersion,
  useHistory,
} from '../history/store.ts';
import { VersionView } from '../history/VersionView.tsx';
import { restoredWords, returnedWords, versionDay } from '../history/words.ts';
import {
  closeLinked,
  formTitle as formTitleAt,
  keepLinkedFor,
  linkedSaved,
  nameForm,
  staysOpenAt,
  takePicked,
  useLinked,
  watchUnsaved,
} from '../linked/store.ts';
import { PublishTogether, unpublishedUses, type UnpublishedUse } from '../linked/publish.tsx';
import { withId } from '../widgets/reference-id.ts';
import type { BodyChecks } from '../body/checks.ts';
import type { BodyApi } from '../body/BodyEditor.tsx';
import { isMac } from '../body/shortcuts.ts';
import { useNow } from '../schedule/now.ts';
import { ScheduleDialog } from '../schedule/ScheduleDialog.tsx';
import { ScheduleSummary } from '../schedule/ScheduleSummary.tsx';
import { holdUntil } from '../schedule/cloud.ts';
import { scheduleKeys, siteZone, timesOf, withTimes } from '../schedule/times.ts';
import { StateWords, entryState, hasWaitingEdits, isNewInDraft } from './status.tsx';
import { useEntryNotes } from '../a11y/useNotes.ts';
import type { CloudConnection } from '../cloud/connection.ts';
import {
  ConflictCompare,
  DeployLine,
  RequestReviewDialog,
  keptChanges,
  keptKey,
  useDrafts,
  useEntryDraft,
  type KeptChanges,
} from '../cloud/editor.tsx';
import { FieldPeople, HereToo, shortName, useWhereIAm } from '../cloud/people.tsx';
import { NotesDrawer, notesCount, type NoteGroup } from '../a11y/NotesDrawer.tsx';

// Tiptap and the Markdown tooling are most of the studio's weight, and only
// entries with a body need them: they load the first time one is opened.
const BodyEditor = lazy(() =>
  import('../body/BodyEditor.tsx').then((module) => ({ default: module.BodyEditor })),
);

/**
 * Opens an entry (or starts a new one when `id` is null) and hands it to the
 * form. A reload after a conflict remounts the form with the new version.
 * With `copy`, the entry is the original of a new one (Duplicate).
 */
export function EntryEditor({
  collection,
  id,
  parent,
  copy = false,
}: {
  collection: CollectionManifest;
  id: string | null;
  /** New pages in a tree collection: the parent page's path (spec §6.15.2). */
  parent?: string;
  copy?: boolean;
}) {
  const { api } = useStudio();
  const { depth } = useFormPlace();
  const [load, reload] = useLoad<EntryDocument | null>(
    () => (id === null ? Promise.resolve(null) : api.readEntry(collection.name, id)),
    id ?? '',
  );
  // A move in the list beside it can write this entry's order number. Read
  // it again, or the next save would find a version it didn't start from.
  useEffect(
    () =>
      onEntriesRewritten(collection.name, (ids) => {
        if (id !== null && ids.includes(id) && !hasUnsavedChanges()) reload();
      }),
    [collection.name, id, reload],
  );
  // Opened by its file's place, an entry with a `slug` of its own takes its real address.
  const realId = load.state === 'ready' ? load.value?.id : undefined;
  useEffect(() => {
    if (id === null || copy || depth > 0 || realId === undefined || realId === id) return;
    navigate({ screen: 'edit', collection: collection.name, id: realId }, { replace: true });
  }, [collection.name, id, copy, depth, realId]);

  if (load.state === 'loading') {
    return (
      <Screen title="Loading…">
        <p className="text-content-muted">Opening the entry…</p>
      </Screen>
    );
  }
  if (load.state === 'failed') {
    return (
      <Screen title="Couldn’t open this entry">
        <p className="mb-4">{load.message}</p>
        {depth > 0 ? (
          <Button
            variant="quiet"
            icon="back"
            className="-ml-3 px-3"
            onPress={() => {
              closeLinked(depth);
            }}
          >
            Back to the entry
          </Button>
        ) : (
          <Link icon="back" href={hrefFor({ screen: 'list', collection: collection.name })}>
            Back to {collection.label}
          </Link>
        )}
      </Screen>
    );
  }
  if (copy && load.value?.status !== 'editable') {
    return (
      <Screen title="This entry can’t be duplicated">
        <p className="mb-4">
          {load.value?.message ?? 'Only entries the studio can edit as fields can be duplicated.'}
        </p>
        <Link icon="back" href={hrefFor({ screen: 'list', collection: collection.name })}>
          Back to {collection.label}
        </Link>
      </Screen>
    );
  }
  // A copy in a tree goes beside its original, under the same parent page.
  const copyParent =
    copy && load.value && collection.presentation.tree ? parentPath(treePathOf(load.value.id)) : '';
  return (
    <EntryForm
      key={load.value?.version ?? 'new'}
      collection={collection}
      doc={load.value}
      copy={copy}
      onReload={reload}
      {...(parent !== undefined ? { parent } : copyParent ? { parent: copyParent } : {})}
    />
  );
}

type Notice =
  | { kind: 'saved'; at: Date; reformatted: boolean }
  | { kind: 'conflict' | 'error' | 'expired'; text: string }
  | null;
/** What happened when the entry's draft was published, or sent for review (the cloud). */
export type CloudNotice =
  | { kind: 'published'; commit: string }
  | { kind: 'conflict'; path: string; published: string | null }
  | { kind: 'refused' | 'failed' | 'kept' | 'nothing' | 'review-requested' | 'held'; text: string }
  | null;

function EntryForm({
  collection,
  doc,
  copy,
  onReload,
  parent,
}: {
  collection: CollectionManifest;
  /** The entry, or a copy's original. */
  doc: EntryDocument | null;
  /** A new entry that starts as a copy of `doc` (Duplicate, spec §10.3). */
  copy: boolean;
  onReload: () => void;
  parent?: string;
}) {
  const { api, siteUrl, manifest, loadMdxProps, account, cloud, preview: hasPreview } = useStudio();
  // One of several forms side by side, or the only one (linked/store.ts).
  const place = useFormPlace();
  const { depth, item: linkedItem, shared, front } = place;
  const { items: linkedItems } = useLinked();
  const scope = formScope(depth);
  const saveId = scope ? `${scope}-save` : SAVE_ID;
  const bodyId = scope ? `${scope}-body` : 'entry-body';
  // GitHub mode publishes on save: the button and its words say so (spec §6.8).
  const publishes = api.publishesOnSave();
  /** The entry being edited: none yet for a new one, a copy included. */
  const entry = copy ? null : doc;
  const isNew = entry === null;
  const status = doc?.status ?? 'editable';
  /** The entry's file: known once it's saved, guessed for a new one. */
  const [savedPath, setSavedPath] = useState<string | null>(entry?.path ?? null);
  const pathRef = useRef(savedPath);
  const folders = useFolders(collection, copy ? doc : null, isNew && savedPath === null);
  const { folder } = folders;
  const filePath = savedPath ?? likelyPath(collection, parent ?? folder);
  // In the cloud, the member's grants decide what they may change (spec §7.5).
  const access = cloud ? cloud.access(filePath) : null;
  const editable = collection.editable && status !== 'read-only' && (access?.edit ?? true);
  const sourceOnly = status === 'source-only';
  const isContent = collection.entryKind === 'content';

  // The body starts with the line break after the closing `---` (Astro's
  // `body`), usually followed by a blank line. The textarea shows the text
  // without those leading line breaks, and saves add them back.
  const bodyPrefix = /^(?:\r?\n)+/.exec(doc?.body ?? '')?.[0] ?? '';
  const bodyEol = lineEndings(doc?.body ?? '').dominant;
  // What was typed in the relation field a new item was started from.
  const startingName = linkedItem?.name;
  const initial = useMemo<FormState>(() => {
    if (!doc) {
      const values = named(collection, initialValues(collection.fields), startingName);
      return { values, body: '', raw: '' };
    }
    const form = formStateOf(doc);
    return copy ? { ...form, values: copiedValues(collection, form.values) } : form;
  }, [doc, copy, collection, startingName]);

  /** Where unsaved changes are kept: by entry, with a copy apart from its original and from new entries. */
  const keptId = copy && doc ? `${doc.id}\ncopy` : (entry?.id ?? null);
  // What a new entry's form handed over as it was given its address, taken once.
  const [handed] = useState(() => takeHanded(collection.name, keptId));
  // Changes kept across a sign-in that expired mid-edit, put back once.
  const [kept] = useState(() => handed?.typed ?? takeKept(collection.name, keptId));
  // If someone else changed the entry meanwhile, the two are put together, never one over the other.
  const [opened] = useState(() => (kept && entry ? putBack(collection, entry, kept) : null));
  const start = opened?.form ?? kept ?? initial;
  const [values, setValues] = useState<DataObject>(start.values);
  const [body, setBody] = useState(start.body);
  const [raw, setRaw] = useState(start.raw);
  const [saved, setSaved] = useState<FormState>(initial);
  /**
   * What someone else and this editor both changed. Saving waits until each
   * is settled. `from` is what the edits began from before the two met: a copy
   * kept on this device goes by it, so a reload asks again rather than
   * forgetting there was a choice.
   */
  const [clash, setClash] = useState<{
    items: Clash[];
    by: string | undefined;
    from: StartedFrom;
  } | null>(
    opened && kept?.from && opened.clashes.length > 0
      ? { items: opened.clashes, by: undefined, from: kept.from }
      : null,
  );
  const clashHeading = useRef<HTMLHeadingElement>(null);
  /** Someone else's changes that are now in the form, in words. */
  const [merged, setMerged] = useState<string | null>(null);
  /** Bumped by field when a value comes from someone else: some widgets keep their own text. */
  const [redraws, setRedraws] = useState<Record<string, number>>({});
  /** Where the cursor was in a field about to be drawn again. */
  const cursor = useRef<{
    id: string;
    text: string;
    start: number | null;
    end: number | null;
  } | null>(null);
  const [version, setVersion] = useState<string | null>(entry?.version ?? null);
  const [entryId, setEntryId] = useState<string | null>(entry?.id ?? null);
  /**
   * The entry as it was last saved, at once: a save that waited for another
   * begins before the screen is drawn again, and must start from what that
   * one saved.
   */
  const base = useRef({ saved: opened?.saved ?? initial, version, id: entryId });
  const rebase = useCallback((to: Partial<typeof base.current>) => {
    base.current = { ...base.current, ...to };
    setSaved(base.current.saved);
    setVersion(base.current.version);
    setEntryId(base.current.id);
  }, []);
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [notice, setNotice] = useState<Notice>(handed?.notice ?? null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The cloud (spec §7.4): drafts save themselves, and Publish or Request review sends them on.
  const { draft: entryDraft, review } = useEntryDraft(filePath);
  const [cloudNotice, setCloudNotice] = useState<CloudNotice>(handed?.cloudNotice ?? null);
  const [publishing, setPublishing] = useState(false);
  const sending = useRef(false);
  const [discarding, setDiscarding] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDiscardChanges, setConfirmDiscardChanges] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  /** Bumped by Discard changes, so the fields and body are drawn again from the saved values. */
  const [drawn, setDrawn] = useState(0);
  /** The last draft save was refused by the entry's own checks: the status says so, quietly. */
  const [draftBlocked, setDraftBlocked] = useState(false);
  /**
   * What the draft didn't save itself with, since it gives the entry another
   * address, or a slug that other entries may hold: that waits for a press of Save draft or Publish, and is asked
   * about then. A slug saved as it's typed would leave a redirect per letter.
   */
  const [addressHeld, setAddressHeld] = useState<FormState | null>(null);
  const heldForm = useRef<FormState | null>(null);
  /** It's only the slug: the entry has no page of its own, or its page stays. */
  const [slugHeld, setSlugHeld] = useState(false);
  const holdAddress = useCallback((form: FormState | null, change?: AddressChange) => {
    heldForm.current = form;
    setAddressHeld(form);
    setSlugHeld(change?.from === null);
  }, []);
  const [addressAsked, setAddressAsked] = useState<{
    change: AddressChange;
    answer: (go: boolean) => void;
  } | null>(null);
  const slugAsked = addressAsked?.change.from === null;
  /** Links on other pages and redirects are the whole site's, so not everyone may change them. */
  const followsAddress = !cloud || cloud.wholeSite;
  /** The cloud couldn't be reached: changes are kept on this device, and saving tries again. */
  const [offline, setOffline] = useState(false);
  const [retries, setRetries] = useState(0);
  const [restored, setRestored] = useState(false);
  /** The tab shown: Content (`main`), Details, or one the collection declares. */
  const [tab, setTab] = useState('main');
  // Among panes, the list is beside the entry already, so the bar needs no way back to it.
  const pane = usePane();
  // Earlier versions (DECISIONS.md, "History comes from git in every mode").
  const keepsHistory = useKeepsHistory();
  const subject = useHistory((state) => state.open);
  const past = depth === 0 && subject?.collection === collection.name && subject.id === entryId;
  const pastVersion = useHistory((state) =>
    past && state.shown && 'entry' in state.shown ? state.shown : null,
  );
  const besideHistory = useMediaQuery(BESIDE) && pane !== null;
  /** The version put into this form, and what it took the place of, until it's published or undone. */
  const [comeBack, setComeBack] = useState<{
    commit: string;
    day: string;
    before: FormState;
    replaced: boolean;
  } | null>(null);
  /** The version whose missing pictures the next save brings back, and those that came. */
  const bringing = useRef<string | null>(null);
  const brought = useRef<string[]>([]);
  const restoredNote = useRef<HTMLParagraphElement>(null);
  /** It was deleted, and has just been brought back (history/DeletedEntry.tsx). */
  const returned = useHistory((state) =>
    depth === 0 &&
    entryId !== null &&
    sameSubject(state.returned, { collection: collection.name, id: entryId })
      ? state.returned
      : null,
  );
  useEffect(() => {
    if (returned === null) return;
    // After the screen's own heading has taken focus, so this is what's read out.
    const timer = setTimeout(() => restoredNote.current?.focus({ preventScroll: true }), 0);
    return () => {
      clearTimeout(timer);
    };
  }, [returned]);
  /** Each successful save glows Save once (glow-accent). */
  const [savedPulse, setSavedPulse] = useState(0);

  /** Text in the form that can't be read as a value, by its control: it's in no value above, and isn't saved. */
  const [unread, setUnread] = useState<ReadonlyMap<string, ValuePath>>(new Map());
  const unreadRef = useRef(unread);
  const unreadable = useCallback((control: string, path: ValuePath | null) => {
    const next = new Map(unreadRef.current);
    if (path) next.set(control, path);
    else next.delete(control);
    unreadRef.current = next;
    setUnread(next);
    // Once it reads again there's nothing to put right.
    if (next.size === 0) setIssues((was) => was.filter((one) => one.message !== UNREADABLE));
  }, []);
  const dirty =
    unread.size > 0 ||
    !deepEqual(values, saved.values) ||
    body !== saved.body ||
    (sourceOnly && raw !== saved.raw);
  /** The form as it is now, for a save that finds someone else's changes while the editor types on. */
  const formRef = useRef<FormState>({ values, body, raw });
  useLayoutEffect(() => {
    formRef.current = { values, body, raw };
  }, [values, body, raw]);
  // An item this entry refers to has a new slug, given in a pane beside it: what's picked here follows it,
  // saved or not, or a choice not saved yet would name an entry that's gone.
  useEffect(
    () =>
      onEntryRenamed((renamed) => {
        const follow = (form: FormState): FormState => {
          const next = followRename(form.values, collection.fields ?? [], renamed);
          return next === form.values ? form : { ...form, values: next };
        };
        const next = follow(formRef.current);
        if (next !== formRef.current) {
          formRef.current = next;
          setValues(next.values);
        }
        rebase({ saved: follow(base.current.saved) });
      }),
    [collection.fields, rebase],
  );
  /** Leaving on purpose: what isn't saved is meant to go. */
  const leaving = useRef(false);
  /** Whether the form holds something unsaved at this moment, whatever was last drawn. */
  const unsaved = useCallback(() => {
    const { saved: from } = base.current;
    const now = formRef.current;
    return (
      !leaving.current &&
      (unreadRef.current.size > 0 ||
        !deepEqual(now.values, from.values) ||
        now.body !== from.body ||
        (sourceOnly && now.raw !== from.raw))
    );
  }, [sourceOnly]);
  /** The save under way, and how many are waiting for it to end. */
  const running = useRef<Promise<unknown> | null>(null);
  const waiting = useRef(0);
  const clashing = useRef(clash !== null);
  useLayoutEffect(() => {
    clashing.current = clash !== null;
  }, [clash]);
  /**
   * A new entry that's saved, and hasn't gone to its address yet. Its form is
   * made anew there, so what was typed since the save, and what the save or a
   * publish has to say, are handed to it as this one goes.
   */
  const arriving = useRef<string | null>(null);
  const said = useRef<Handed>({});
  /** A linked item that's done: it goes into the field that asked for it, and its form closes. */
  const added = useRef(false);
  /** Says what came of a publish or a review, here or in the form that takes over from this one. */
  const tell = useCallback((cloudNotice: CloudNotice) => {
    said.current = { ...said.current, cloudNotice };
    setCloudNotice(cloudNotice);
  }, []);
  const arrive = useCallback(() => {
    const id = arriving.current;
    if (id === null) return;
    if (depth > 0) {
      // Typed on while it was being added: it stays open, with those edits in it.
      if (unsaved()) added.current = false;
      linkedSaved(depth, id, { close: added.current });
      return;
    }
    const route = { screen: 'edit', collection: collection.name, id } as const;
    keepLinkedFor(route);
    navigate(route, { replace: true });
  }, [depth, collection.name, unsaved]);
  useLayoutEffect(() => {
    const at = cursor.current;
    cursor.current = null;
    const element = at && document.getElementById(at.id);
    if (!at || !element) return;
    if (element !== document.activeElement) element.focus();
    // Their words can come before the cursor, and a new value sends it to the end.
    if (
      at.start !== null &&
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)
    )
      element.setSelectionRange(
        movedOffset(at.text, element.value, at.start),
        movedOffset(at.text, element.value, at.end ?? at.start),
      );
  }, [redraws]);

  /** Tells the others which field this editor is in. */
  const setMyField = useWhereIAm(isNew ? null : filePath, editable, front);

  const arranged = useMemo(() => arrangeFields(collection), [collection]);
  // As local mode has always had it; the cloud's draft lookups use `filePath`.
  // A copy's relative paths start from its original's file, and saving
  // rewrites them if the copy lands in another folder.
  const entryPath = doc?.path ?? likelyPath(collection);
  const format = bodyFormat(doc, collection);

  // The body is checked as the site's build would check it (spec §6.5.1):
  // live, a moment after typing stops, and again on save. Problems show on
  // their blocks as they appear, and in the summary once a save is refused.
  const [partials, setPartials] = useState<string[] | null>(null);
  useEffect(() => {
    if (!isContent || format !== 'mdoc') return;
    let live = true;
    api.listPartials().then(
      (files) => {
        if (live) setPartials(files);
      },
      () => {
        // Without the list, partial files simply aren't checked here; the dev API still checks on save.
      },
    );
    return () => {
      live = false;
    };
  }, [api, isContent, format]);
  // Markdoc, micromark and Zod load with the checks, on first use, like the body editor.
  const checks = useMemo(() => {
    let loaded: Promise<BodyChecks> | null = null;
    return {
      validate: async (text: string) => {
        loaded ??= import('../body/checks.ts').then((module) =>
          module.bodyChecks({ manifest, format, loadMdxProps, partials, entryPath }),
        );
        return (await loaded).validate(text);
      },
    };
  }, [manifest, format, loadMdxProps, partials, entryPath]);
  const [bodyIssues, setBodyIssues] = useState<BodyIssue[]>([]);
  const [refusals, setRefusals] = useState(0);
  /** The last save was refused by the publish gate alone. */
  const [gateRefused, setGateRefused] = useState(false);
  useEffect(() => {
    if (!isContent) return;
    let live = true;
    const timer = setTimeout(() => {
      void checks.validate(body).then((found) => {
        if (live) setBodyIssues(found);
      });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [body, checks, isContent]);
  const bodyErrors = bodyIssues.filter((issue) => issue.level === 'error');
  const titleText =
    titleOf(values, arranged.title) ||
    // One of a kind goes by its collection's name, not its file's.
    (collection.presentation.singleton
      ? collection.label
      : entryId
        ? titleInList(collection, values, entryId)
        : `New ${entryName(collection)}`);
  // Beside another form, what a new item is matters more than its name, which is in the title field.
  const kind = linkedItem ? (linkedItem.kind ?? collection.label) : null;
  const newKind =
    linkedItem && isNew
      ? entryName(collection) !== 'entry'
        ? `New ${entryName(collection)}`
        : linkedItem.kind
          ? `New ${linkedItem.kind} entry`
          : `New entry in ${collection.label}`
      : null;
  const formTitle = newKind ?? titleText;
  useEffect(() => {
    nameForm(depth, formTitle);
  }, [depth, formTitle]);

  // Issues are shown under the deepest field that's on screen for them.
  const targets = useMemo(
    () =>
      issues.map((issue) => ({
        issue,
        target: issueTarget(collection.fields ?? [], issue.path, scope),
      })),
    [issues, collection.fields, scope],
  );
  const issueMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const { issue, target } of targets) {
      const key = pathKey(target.path);
      map.set(key, [...(map.get(key) ?? []), issue.message]);
    }
    return map;
  }, [targets]);

  // Accessibility notes (spec §6.18): field notes go under their field, the
  // body's under the body.
  const found = useEntryNotes({
    manifest,
    collection,
    values,
    body: isContent && !sourceOnly ? body : undefined,
    format,
  });
  const { notes, recheck } = found;
  // The publish gate (spec §6.18): notes on these rules refuse a save.
  const blockOn = useMemo(
    () => new Set<string>(manifest.site.a11y?.blockPublishOn ?? []),
    [manifest.site.a11y],
  );
  const blocking = useMemo(() => notes.filter((n) => blockOn.has(n.rule)), [notes, blockOn]);
  const bodyNotes = useMemo(() => notes.filter((n) => n.target.kind === 'body'), [notes]);
  const noteMap = useMemo(() => {
    const map = new Map<string, A11yNote[]>();
    for (const note of notes) {
      if (note.target.kind !== 'field') continue;
      const key = pathKey(issueTarget(collection.fields ?? [], note.target.path).path);
      map.set(key, [...(map.get(key) ?? []), note]);
    }
    return map;
  }, [notes, collection.fields]);
  const bodyApi = useRef<BodyApi | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  /** A note whose field gets focus once the drawer has closed. */
  const [goTo, setGoTo] = useState<A11yNote | null>(null);

  /** Where a note is shown: its field's focus target and name, or the body. */
  const placeOf = useCallback(
    (note: A11yNote) => {
      if (note.target.kind === 'body')
        return { key: 'body', label: 'Body', focusId: bodyId, top: '' };
      const target = issueTarget(collection.fields ?? [], note.target.path, scope);
      return {
        key: pathKey(target.path) || 'entry',
        label: issuePlace(collection.fields ?? [], note.target.path, values),
        focusId: target.focusId,
        top: String(note.target.path[0] ?? ''),
      };
    },
    [collection.fields, values, scope, bodyId],
  );
  // Grouped under each field in the order the form shows them: title, main fields, body, Details.
  const noteGroups = useMemo<NoteGroup[]>(() => {
    const order = [
      ...(arranged.title ? [keyOf(arranged.title)] : []),
      ...arranged.main.map(keyOf),
      '',
      ...arranged.details.map(keyOf),
    ];
    const groups = new Map<string, NoteGroup & { rank: number }>();
    for (const note of notes) {
      const place = placeOf(note);
      const group = groups.get(place.key) ?? {
        key: place.key,
        label: place.label,
        notes: [],
        rank: order.indexOf(place.top),
      };
      group.notes.push(note);
      groups.set(place.key, group);
    }
    return [...groups.values()].sort((a, b) => a.rank - b.rank);
  }, [notes, placeOf, arranged]);

  const goToNote = useCallback(
    (note: A11yNote) => {
      if (note.target.kind === 'body') {
        bodyApi.current?.reveal(note);
        return;
      }
      // A field on another tab, or in a closed item, is shown first (editor/reveal.ts).
      focusWhenShown(placeOf(note).focusId);
    },
    [placeOf],
  );
  // Once the drawer has closed. React Aria gives focus back to the count
  // only if focus fell to the page, so moving it first wins.
  useEffect(() => {
    if (notesOpen || !goTo) return;
    const timer = setTimeout(() => {
      goToNote(goTo);
      setGoTo(null);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [notesOpen, goTo, goToNote]);

  const setValue = useCallback((path: ValuePath, value: DataValue) => {
    setValues((current) => setIn(current, path, value));
  }, []);
  // A new item saved in the pane beside this form goes into the field that asked for it.
  const { picked } = useLinked();
  const [pickedSaid, setPickedSaid] = useState(0);
  useEffect(() => {
    // One with a place goes into a field's text, which that field does.
    const mine = picked.filter((one) => one.depth === depth && one.place === undefined);
    if (mine.length === 0 || !editable) return;
    setValues((current) =>
      mine.reduce((now, { path, many, id }) => {
        const held = getIn(now, path);
        return setIn(
          now,
          path,
          many ? [...(Array.isArray(held) ? held : []), id] : withId(held, id),
        );
      }, current),
    );
    setPickedSaid((n) => n + 1);
    takePicked(depth);
  }, [picked, depth, editable]);
  const editor = useMemo<EditorState>(
    () => ({
      collection,
      setValue,
      unreadable,
      issues: issueMap,
      notes: noteMap,
      disabled: !editable || sourceOnly,
      isNew,
      entryId,
      entryPath,
      ...(scope ? { formId: scope } : {}),
    }),
    [
      collection,
      setValue,
      unreadable,
      issueMap,
      noteMap,
      editable,
      sourceOnly,
      isNew,
      entryId,
      entryPath,
      scope,
    ],
  );

  /**
   * Puts someone else's version of the entry together with this form, and says
   * whether it can be saved: not while something both changed is unsettled.
   */
  const meet = useCallback(
    (found: Reconciled, from: StartedFrom, theirVersion: string) => {
      const active = document.activeElement;
      // Only for a field about to be drawn again: kept for later, it would pull focus back here.
      if (active?.id && (found.taken.fields.length > 0 || found.taken.body)) {
        // Reading the selection of an email or number field throws or gives null.
        const text = active instanceof HTMLTextAreaElement || isTextInput(active) ? active : null;
        cursor.current = {
          id: active.id,
          text: text?.value ?? '',
          start: text?.selectionStart ?? null,
          end: text?.selectionEnd ?? null,
        };
      }
      if (found.taken.body) bodyApi.current?.hold();
      formRef.current = found.form;
      setValues(found.form.values);
      setBody(found.form.body);
      setRaw(found.form.raw);
      rebase({ saved: found.saved, version: theirVersion });
      const keys = [...found.taken.fields, ...(found.taken.body ? [''] : [])];
      if (keys.length > 0) {
        setRedraws((now) => ({
          ...now,
          ...Object.fromEntries(keys.map((key) => [key, (now[key] ?? 0) + 1])),
        }));
      }
      // The latest draft names who saved it; a change published elsewhere names nobody here.
      const last = cloud?.drafts.draftOf(pathRef.current ?? filePath)?.updatedBy;
      const by = !last
        ? undefined
        : last.id === cloud.user.id
          ? 'You, in another window,'
          : last.name;
      const mine = last !== undefined && last.id === cloud?.user.id;
      const short = last && !mine ? shortName(last.name, []) : by;
      if (last && !mine) cloud.live.changed(pathRef.current ?? filePath, keys, last);
      const own = !deepEqual(found.form, found.saved);
      const names = [
        ...found.taken.fields.map(
          (key) => (collection.fields ?? []).find((field) => keyOf(field) === key)?.label ?? key,
        ),
        ...(found.taken.body ? ['Body'] : []),
        ...(found.taken.raw ? ['Frontmatter'] : []),
      ];
      setMerged(
        names.length > 0
          ? `${someone(short)} changed ${listed(names)}. That’s in the form now${own ? ', with your own changes' : ''}.`
          : null,
      );
      clashing.current = found.clashes.length > 0;
      setClash(found.clashes.length > 0 ? { items: found.clashes, by, from } : null);
      return found.clashes.length === 0;
    },
    [cloud, collection.fields, filePath, rebase],
  );

  /** Whether the entry's draft was kept with fields still to put right: as last saved here, or as the site's drafts say. */
  const keptUnfinished = useRef<boolean | null>(null);
  const isFileEntry = collection.source.loader === 'file';
  const marked = useCallback(
    (draft: Draft | undefined) =>
      draft?.unfinished?.includes(
        entryKey(
          pathRef.current ?? filePath,
          isFileEntry ? (base.current.id ?? undefined) : undefined,
        ),
      ) ?? false,
    [filePath, isFileEntry],
  );
  const isUnfinished = useCallback(
    () =>
      cloud !== undefined &&
      (keptUnfinished.current ?? marked(cloud.drafts.draftOf(pathRef.current ?? filePath))),
    [cloud, filePath, marked],
  );

  /**
   * Saves the entry, and says whether it was. In the cloud a save is a
   * draft: `auto` is the save a moment after typing stops, which is quiet
   * about problems (the status names them) and tries again while the cloud
   * can't be reached. A save asked for while another is under way waits for
   * it, then saves what has changed since: a press of Publish must never be
   * lost to the draft saving itself.
   */
  const save = useCallback(
    async ({
      pastGate = false,
      auto = false,
      stay = false,
      finish = false,
    }: {
      pastGate?: boolean;
      auto?: boolean;
      /**
       * It's about to be published or sent for review, so it has to be right.
       * Without this, a cloud draft is kept as it is, and says it isn't
       * finished (DECISIONS.md, "A draft can be unfinished").
       */
      finish?: boolean;
      /** A new entry stays here once it's saved: whoever asked has more to do, then calls `arrive`. */
      stay?: boolean;
    } = {}): Promise<boolean> => {
      if (!editable) return false;
      if (running.current && auto) return false;
      if (auto && heldForm.current && sameForm(heldForm.current, formRef.current)) return false;
      // Saving the rest would look like all of it was saved.
      if (unreadRef.current.size > 0) {
        if (auto) setDraftBlocked(true);
        else {
          setNotice(null);
          setIssues(
            [...unreadRef.current.values()].map((path) => ({
              path: [...path],
              message: UNREADABLE,
            })),
          );
          setRefusals((n) => n + 1);
        }
        return false;
      }
      while (running.current) {
        waiting.current += 1;
        await running.current;
        waiting.current -= 1;
        // It saved everything, so there's nothing left to do.
        if (base.current.version !== null && !unsaved() && !(finish && isUnfinished())) {
          if (!stay && waiting.current === 0) arrive();
          return true;
        }
      }
      if (clashing.current) {
        if (!auto) clashHeading.current?.focus();
        return false;
      }
      let done = () => {};
      running.current = new Promise<void>((resolve) => {
        done = resolve;
      });
      const ended = () => {
        running.current = null;
        done();
        setSaving(false);
      };
      setSaving(true);
      if (!auto) setNotice(null);
      // The publish gate, on the values as they are now (spec §6.18). Where Save
      // only writes the file on this computer, "Save anyway" goes past it
      // (DECISIONS.md, "The publish gate refuses a save"). A cloud draft isn't
      // published, so the gate waits for Publish.
      if (
        !cloud &&
        !pastGate &&
        blockOn.size > 0 &&
        (await recheck()).some((note) => blockOn.has(note.rule))
      ) {
        setGateRefused(true);
        setRefusals((n) => n + 1);
        ended();
        return false;
      }
      setGateRefused(false);
      /** What's being saved, and the saved entry it changes: both move on if someone else got there first. */
      let sent: FormState = formRef.current;
      let { saved: from, version: fromVersion } = base.current;
      const { id: entryId } = base.current;
      const isNew = fromVersion === null;
      const send = async (
        address: SaveRequest['address'] = auto || !followsAddress ? 'hold' : 'ask',
      ): Promise<SaveResponse | 'body'> => {
        const bodyChanged = sent.body !== from.body;
        // A body the site couldn't be built with isn't saved (spec §6.5.1).
        if (isContent && (bodyChanged || isNew)) {
          const found = await checks.validate(sent.body);
          setBodyIssues(found);
          if (found.some((issue) => issue.level === 'error')) return 'body';
        }
        const request: SaveRequest = {
          collection: collection.name,
          id: entryId ?? '',
          version: fromVersion,
          ...(sourceOnly
            ? { rawFrontmatter: `\n${sent.raw.endsWith('\n') ? sent.raw : `${sent.raw}\n`}` }
            : { data: encodeValue(sent.values) }),
          ...(isContent && (bodyChanged || isNew)
            ? {
                body:
                  bodyPrefix + (bodyEol === '\r\n' ? sent.body.replace(/\n/g, '\r\n') : sent.body),
              }
            : {}),
          ...(isNew && parent !== undefined ? { parent } : {}),
          ...(isNew && folder ? { folder } : {}),
          ...(copy && doc && fromVersion === null ? { copyOf: { id: doc.id } } : {}),
          ...(isNew ? {} : { address }),
          ...(cloud ? { unfinished: !finish } : {}),
          ...(bringing.current !== null ? { restoredFrom: bringing.current } : {}),
        };
        return api.saveEntry(request);
      };
      try {
        let result = await send();
        // Someone else saved it since: their changes and these are put together
        // and saved, a few times over at most, or the editor is asked.
        for (let tries = 0; tries < 3; tries++) {
          if (result === 'body' || result.ok || result.reason !== 'conflict') break;
          if (!entryId || !fromVersion) break;
          const latest = await api.readEntry(collection.name, entryId).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 404) return null;
            throw error;
          });
          // Gone, or no longer edited the same way: the notice says what to do.
          if (latest?.status !== status || latest.version === fromVersion) break;
          const began = { version: fromVersion, saved: from };
          const found = reconcile(collection.fields ?? [], from, formRef.current, latest);
          if (!meet(found, began, latest.version)) return false;
          sent = found.form;
          from = found.saved;
          fromVersion = latest.version;
          result = await send();
        }
        if (result !== 'body' && !result.ok && result.reason === 'address') {
          const { change } = result;
          // Someone who can't change the rest is told so, unless nobody has seen the old address.
          const go =
            !auto &&
            ((!followsAddress && !change.redirect && !change.id) ||
              (await new Promise<boolean>((resolve) => {
                setAddressAsked({ change, answer: resolve });
              })));
          setAddressAsked(null);
          if (!go) {
            holdAddress(sent, change);
            return false;
          }
          result = await send(followsAddress ? 'follow' : 'leave');
        }
        setOffline(false);
        if (result === 'body') {
          if (auto) setDraftBlocked(true);
          else setRefusals((n) => n + 1);
          return false;
        }
        if (result.ok) {
          // What was typed while it was saving isn't saved yet, so it still counts as unsaved.
          rebase({ saved: sent, version: result.version, id: result.id });
          holdAddress(null);
          if (result.rewritten) {
            // What it says of itself has the new address or slug too, so the form takes the file as it is now.
            const latest = await api.readEntry(collection.name, result.id).catch(() => null);
            if (latest?.version === result.version && sameForm(sent, formRef.current)) {
              const next = formStateOf(latest);
              if (next.body !== sent.body) bodyApi.current?.hold();
              const keys = [
                ...Object.keys(next.values).filter(
                  (key) => !deepEqual(next.values[key], sent.values[key]),
                ),
                ...(next.body === sent.body ? [] : ['']),
              ];
              formRef.current = next;
              setValues(next.values);
              setBody(next.body);
              setRaw(next.raw);
              rebase({ saved: next, version: result.version, id: result.id });
              setRedraws((now) => ({
                ...now,
                ...Object.fromEntries(keys.map((key) => [key, (now[key] ?? 0) + 1])),
              }));
            }
          }
          if (entryId !== null && result.id !== entryId && followsAddress)
            entryRenamed({ collection: collection.name, from: entryId, to: result.id });
          bringing.current = null;
          brought.current = [...brought.current, ...(result.brought ?? [])];
          setSavedPath(result.path);
          pathRef.current = result.path;
          const left = result.unfinished ?? [];
          keptUnfinished.current = left.length > 0;
          // What a refused publish listed stays listed until it's put right.
          setIssues((was) => (was.length > 0 ? left : []));
          if (left.length === 0) setRefusals(0);
          setDraftBlocked(false);
          setRetries(0);
          const notice = {
            kind: 'saved',
            at: new Date(),
            reformatted: result.reformatted,
          } as const;
          said.current = { ...said.current, notice };
          setNotice(notice);
          // The list beside the editor shows the new title or status.
          entriesChanged(collection.name);
          // Published or on disk, there's nothing left to read over. A draft is still to go out.
          if (!cloud) setComeBack(null);
          if (!auto) setSavedPulse((n) => n + 1);
          // "Save anyway" goes with the summary, so focus moves to Save.
          if (pastGate) focusWhenShown(saveId);
          if (isNew || result.id !== entryId) arriving.current = result.id;
          if (!stay && waiting.current === 0) arrive();
        } else if (result.reason === 'invalid' && auto) {
          // A body the build would fail on stays on this device until it's right.
          setDraftBlocked(true);
        } else if (result.reason === 'invalid') {
          setIssues(result.issues);
          // The dev API checks the body again with the site's real config.
          if (result.bodyIssues) setBodyIssues(result.bodyIssues);
          setRefusals((n) => n + 1);
        } else {
          setNotice({
            kind: result.reason === 'conflict' ? 'conflict' : 'error',
            text: result.message,
          });
        }
        return result.ok;
      } catch (error) {
        if (cloud && error instanceof ApiError && error.status === 0) {
          // The cloud can't be reached: the changes are kept on this device, and saving tries again.
          setOffline(true);
          setRetries((n) => n + 1);
          if (!auto) setNotice({ kind: 'error', text: error.message });
        } else if (error instanceof ApiError && error.status === 401 && account) {
          // Kept for after the sign-in redirect, which would otherwise lose them.
          keep(collection.name, entryId ?? keptId, {
            ...formRef.current,
            ...(fromVersion ? { from: { version: fromVersion, saved: from } } : {}),
          });
          setNotice({ kind: 'expired', text: error.message });
        } else {
          setNotice({
            kind: 'error',
            text: error instanceof Error ? error.message : String(error),
          });
        }
        return false;
      } finally {
        ended();
      }
    },
    [
      cloud,
      editable,
      unsaved,
      isUnfinished,
      rebase,
      arrive,
      collection.name,
      collection.fields,
      sourceOnly,
      isContent,
      bodyPrefix,
      bodyEol,
      api,
      checks,
      parent,
      folder,
      blockOn,
      recheck,
      account,
      copy,
      doc,
      keptId,
      saveId,
      meet,
      status,
      followsAddress,
      holdAddress,
    ],
  );

  /** Settles something both people changed. Saving goes on once nothing is left to settle. */
  const settle = (item: Clash, take: boolean) => {
    if (!clash) return;
    if (take) {
      if (item.kind === 'body') setBody(item.theirs);
      else if (item.kind === 'raw') setRaw(item.theirs);
      else setValues((now) => setIn(now, item.path, item.theirs));
      const key = item.kind === 'field' ? (item.path[0] ?? '') : '';
      setRedraws((now) => ({ ...now, [key]: (now[key] ?? 0) + 1 }));
    }
    const left = clash.items.filter((other) => other !== item);
    setClash(left.length > 0 ? { ...clash, items: left } : null);
    // The buttons just pressed are gone: on to the next choice, or to the field itself.
    if (left.length > 0) clashHeading.current?.focus();
    else if (item.kind === 'field')
      focusWhenShown(issueTarget(collection.fields ?? [], item.path, scope).focusId);
    else if (item.kind === 'body') focusWhenShown(bodyId);
  };

  // The key acts as the form's own button does; `addItem` is made anew with each drawing.
  const add = useRef<() => Promise<void>>(async () => {});
  // Ctrl+S / ⌘S saves; unsaved changes are protected from navigation and reloads.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        // With forms side by side, it saves the one the keyboard is in.
        const within = event.target instanceof Element ? event.target.closest('[data-form]') : null;
        if (within ? within.getAttribute('data-form') !== String(depth) : !front) return;
        event.preventDefault();
        void (linkedItem && isNew ? add.current() : save());
      }
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (unsaved() && !isRefreshing()) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [save, unsaved, depth, front, linkedItem, isNew]);
  /** Keeps what's unsaved on this device at once, for a refresh. Made anew with each drawing. */
  const keepNow = useRef<() => Promise<boolean>>(() => Promise.resolve(false));
  useEffect(() => {
    if (depth === 0) {
      return setLeaveGuard(
        (next) => {
          // A new entry going to its own address takes what's unsaved with it.
          const own =
            next?.screen === 'edit' &&
            next.collection === collection.name &&
            next.id === arriving.current;
          return !own && unsaved();
        },
        () => keepNow.current(),
      );
    }
    const unwatch = watchUnsaved(depth, unsaved);
    // The entry's first save changes the address, and leaves this form open beside it.
    const unguard = setLeaveGuard((next) => unsaved() && !(next && staysOpenAt(next)));
    return () => {
      unwatch();
      unguard();
    };
  }, [depth, collection.name, unsaved]);
  // A linked item opens without a navigation, so it takes focus itself: in a new
  // item's title, where typing starts, or on an existing one's heading.
  const firstField = arranged.title ? fieldId([keyOf(arranged.title)], scope) : null;
  useEffect(() => {
    if (depth === 0) return;
    const timer = setTimeout(() => {
      if (isNew && firstField) focusWhenShown(firstField);
      else
        document
          .querySelector<HTMLElement>(`[data-form="${String(depth)}"] h1`)
          ?.focus({ preventScroll: true });
    }, 0);
    return () => {
      clearTimeout(timer);
    };
    // Once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Held for its address, a draft is tried again only once something else is typed.
  const heldValues = addressHeld ? values : null;
  const heldBody = addressHeld ? body : null;
  const heldRaw = addressHeld ? raw : null;
  // The cloud: a draft saves itself a moment after typing stops (spec §7.4).
  // A new entry waits for its first save by hand, since its file name comes
  // from the title, and a half-typed title would make a poor one. While the
  // cloud can't be reached, saving tries again, waiting longer each time.
  useEffect(() => {
    if (!cloud || isNew || !editable || !dirty || saving || discarding || clash) return;
    const wait = offline ? Math.min(60_000, 5_000 * 2 ** Math.max(0, retries - 1)) : 1_000;
    const timer = setTimeout(() => void save({ auto: true }), wait);
    return () => {
      clearTimeout(timer);
    };
    // `unread`: letting go of text that can't be read changes no value, and the rest was waiting on it.
  }, [
    cloud,
    isNew,
    editable,
    dirty,
    saving,
    discarding,
    save,
    offline,
    retries,
    clash,
    unread,
    heldValues,
    heldBody,
    heldRaw,
  ]);

  // Unsaved changes are kept on this device as they're typed (spec §6.9), and
  // put back if the page reloads before they reach the cloud.
  // Not for a new linked item: a reload comes back to the entry alone, and the next new one starts empty.
  const keptAt =
    cloud && !(depth > 0 && isNew)
      ? keptKey(cloud.client.settings.project, collection.name, keptId)
      : null;
  // Until the kept copy has been looked for, nothing is written or cleared:
  // the editor opens clean, and clearing then would lose what it's about to restore.
  const [keptChecked, setKeptChecked] = useState(false);

  // Someone else's save comes into the open form as it lands, so two people
  // rarely have to choose between versions. The drafts' version changes with
  // any draft, and this entry's own says whether it's this one.
  const draftsVersion = useDrafts().version;
  useEffect(() => {
    if (!cloud || isNew || !entryId || !version || saving || publishing || discarding) return;
    if (clash || !keptChecked) return;
    let current = true;
    void api
      .readEntry(collection.name, entryId)
      .then((latest) => {
        if (!current || latest.version === version || latest.status !== status) return;
        const began = { version, saved };
        meet(
          reconcile(collection.fields ?? [], saved, formRef.current, latest),
          began,
          latest.version,
        );
      })
      // Deleted, or out of reach: a save says so, if there is one.
      .catch(() => undefined);
    return () => {
      current = false;
    };
    // Asked when the drafts change or a save ends, not as the form does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftsVersion, version, saving, publishing, discarding, clash, keptChecked]);

  useEffect(() => {
    if (!keptAt || !keptChecked) return;
    if (!dirty) {
      void keptChanges().delete(keptAt);
      return;
    }
    // With what they began from: put back later, they mustn't undo what someone else saved since.
    const from = clash?.from ?? (version ? { version, saved } : null);
    const timer = setTimeout(() => {
      void keptChanges().put(keptAt, encodeKept({ values, body, raw, ...(from ? { from } : {}) }));
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [keptAt, keptChecked, dirty, values, body, raw, saved, version, clash]);
  useEffect(() => {
    keepNow.current = async () => {
      // Text that can't be read is in no value, so it couldn't be put back.
      if (!keptAt || !keptChecked || unreadRef.current.size > 0) return false;
      const began = base.current;
      const from =
        clash?.from ??
        (began.version === null ? null : { version: began.version, saved: began.saved });
      await keptChanges().put(
        keptAt,
        encodeKept({ ...formRef.current, ...(from ? { from } : {}) }),
      );
      return keptChanges().lasts(keptAt);
    };
  });
  useEffect(() => {
    if (!keptAt) return;
    let live = true;
    void keptChanges()
      .get(keptAt)
      .then((found) => {
        if (!live) return;
        if (found && !kept) {
          const mine = decodeKept(found);
          const both = entry ? putBack(collection, entry, mine) : null;
          if (both && mine.from && entry) meet(both, mine.from, entry.version);
          else {
            setValues(mine.values);
            setBody(mine.body);
            setRaw(mine.raw);
          }
          setRestored(true);
        }
        setKeptChecked(true);
      });
    return () => {
      live = false;
    };
    // Once, when the entry opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keptAt]);

  // As a new entry's form gives way to the one at its address.
  useEffect(
    () => () => {
      const { version: savedVersion, saved: from } = base.current;
      // An added item's form has closed for good: there's nobody to hand anything to.
      if (arriving.current === null || savedVersion === null || added.current) return;
      handOver(collection.name, arriving.current, {
        ...said.current,
        ...(unsaved()
          ? { typed: { ...formRef.current, from: { version: savedVersion, saved: from } } }
          : {}),
      });
      // Its copy on this device was kept as a new entry's, and would fill the next one.
      if (keptAt) void keptChanges().delete(keptAt);
    },
    [collection.name, keptAt, unsaved],
  );

  /**
   * Puts the entry back as it was last saved, without leaving it. The fields
   * and body are drawn again: the body and Markdown editors read their text
   * only when they're made. A copy kept on this device goes too.
   */
  const discardChanges = () => {
    const { saved: to } = base.current;
    setConfirmDiscardChanges(false);
    // What was restored but never saved goes with them.
    if (bringing.current !== null) setComeBack(null);
    bringing.current = null;
    formRef.current = to;
    setValues(to.values);
    setBody(to.body);
    setRaw(to.raw);
    setIssues([]);
    setNotice(null);
    setClash(null);
    setMerged(null);
    setGateRefused(false);
    setDrawn((n) => n + 1);
    if (keptAt) void keptChanges().delete(keptAt);
  };

  /** Puts another text and values in the form, and draws its fields and body again. */
  const fill = (to: FormState) => {
    formRef.current = to;
    unreadRef.current = new Map();
    setUnread(unreadRef.current);
    setValues(to.values);
    setBody(to.body);
    setRaw(to.raw);
    setIssues([]);
    setNotice(null);
    setCloudNotice(null);
    setMerged(null);
    setGateRefused(false);
    setDrawn((n) => n + 1);
  };
  /**
   * An earlier version goes into the form, as changes to be read over and
   * published like any others: a draft in the cloud, unsaved elsewhere.
   */
  const restoreVersion = (then: FormState) => {
    if (!pastVersion) return;
    const before = formRef.current;
    const replaced = cloud ? entryDraft !== undefined || dirty : dirty;
    const { commit, at } = pastVersion;
    // Its YAML is kept only where that's how it was edited; the values say the same.
    const whole =
      sourceOnly && then.raw === ''
        ? { ...then, raw: `${formatYamlSnippet(then.values).trimEnd()}\n` }
        : then;
    fill(withVersion(collection, whole, before));
    bringing.current = commit;
    setComeBack({ commit, day: versionDay(at), before, replaced });
    showVersion(null);
    setTimeout(() => restoredNote.current?.focus({ preventScroll: true }), 0);
  };
  const undoRestore = async () => {
    if (!comeBack) return;
    fill(comeBack.before);
    bringing.current = null;
    setComeBack(null);
    setMerged('The restore was undone.');
    setTimeout(() => {
      document
        .querySelector<HTMLElement>(`[data-form="${String(depth)}"] h1`)
        ?.focus({ preventScroll: true });
    }, 0);
    // Saved already, it's saved again as it was, and what came back with it goes.
    while (running.current) await running.current;
    const files = brought.current;
    if (files.length === 0) return;
    brought.current = [];
    if (unsaved() && !(await save())) return;
    // One that stays is only a picture nothing uses, which the Media screen can delete.
    for (const path of files) await api.deleteMedia(path).catch(() => undefined);
  };

  /** Items this entry uses that aren't published yet, while Publish asks about them. */
  const [together, setTogether] = useState<{
    uses: readonly UnpublishedUse[];
  } | null>(null);
  const findUses = async (current: DataObject): Promise<readonly UnpublishedUse[]> => {
    if (!cloud) return [];
    // Not knowing must not stop a publish: it then goes as it did before.
    return unpublishedUses({
      cloud,
      api,
      manifest,
      fields: collection.fields ?? [],
      values: current,
      except: pathRef.current,
    }).catch(() => []);
  };

  /** Publishes the entry's draft, saving it first (spec §7.4). The publish gate applies here. */
  const publishDraft = async (along?: readonly string[]) => {
    // A second press, before the first has got as far as looking busy.
    if (!cloud || sending.current) return;
    sending.current = true;
    setPublishing(true);
    tell(null);
    try {
      await sendDraft(cloud, along);
    } catch (error) {
      tell({ kind: 'refused', text: error instanceof Error ? error.message : String(error) });
    } finally {
      sending.current = false;
      setPublishing(false);
      arrive();
    }
  };
  const sendDraft = async (cloud: CloudConnection, along?: readonly string[]) => {
    if (blockOn.size > 0 && (await recheck()).some((note) => blockOn.has(note.rule))) {
      setGateRefused(true);
      setRefusals((n) => n + 1);
      return;
    }
    // What it uses that isn't on the site yet is offered with it, before anything is saved or sent.
    if (along === undefined) {
      const uses = await findUses(formRef.current.values);
      if (uses.length > 0) {
        setTogether({ uses });
        return;
      }
    }
    if (
      (unsaved() || running.current || isNew || isUnfinished()) &&
      !(await save({ stay: true, finish: true }))
    )
      return;
    const { values: sent } = base.current.saved;
    await cloud.drafts.refresh();
    const path = pathRef.current ?? filePath;
    const draft = cloud.drafts.draftOf(path);
    if (!draft) {
      tell({ kind: 'nothing', text: 'There’s nothing new to publish.' });
      return;
    }
    // Someone else's save since this form last took one in: it comes into the
    // form once this ends, and goes out only after it's been here to read.
    // Asked by the entry: several share one file in a `file()` collection.
    const { id: at, version: shown } = base.current;
    const latest = at ? await api.readEntry(collection.name, at).catch(() => null) : null;
    if (latest && latest.version !== shown) {
      tell({
        kind: 'refused',
        text: `${draft.updatedBy.name} changed this entry just now. Look it over, then publish.`,
      });
      return;
    }
    const ids = [...new Set([draft.id, ...(along ?? [])])];
    // A site that holds scheduled drafts keeps this one until its time (spec §6.17).
    const until = holdUntil(cloud.drafts.get().schedule, timesOf(collection, sent).publishAt);
    if (until) {
      const held = await cloud.drafts.hold(ids, until);
      tell(
        held.ok
          ? {
              kind: 'held',
              text: `Scheduled. Vesper keeps it as a draft until ${scheduleTime(until, siteZone(manifest).zone, new Date())}, then publishes it.`,
            }
          : { kind: 'refused', text: held.message },
      );
      return;
    }
    const result = await cloud.drafts.publish(ids);
    if (result.ok) {
      if (linkedItem && isNew) added.current = true;
      setComeBack(null);
      brought.current = [];
      tell({ kind: 'published', commit: result.commit });
    } else if (result.reason === 'conflict') {
      const conflict = result.conflicts.find((c) => c.path === path) ?? result.conflicts[0];
      tell({
        kind: 'conflict',
        path: conflict?.path ?? path,
        published: conflict?.actual ?? null,
      });
    } else tell({ kind: 'refused', text: result.message });
  };

  /** Saves the draft, then asks for review: for those who edit but don't publish (spec §7.4). */
  const startReview = async () => {
    if (!cloud) return;
    tell(null);
    if (
      (unsaved() || running.current || isNew || isUnfinished()) &&
      !(await save({ stay: true, finish: true }))
    )
      return;
    setReviewOpen(true);
  };
  const sendForReview = async (note: string) => {
    if (!cloud) return;
    try {
      await cloud.drafts.refresh();
      const draft = cloud.drafts.draftOf(pathRef.current ?? filePath);
      if (!draft) {
        tell({ kind: 'nothing', text: 'There’s nothing new to review.' });
        return;
      }
      const uses = (await findUses(base.current.saved.values)).filter((use) => use.sendable);
      await cloud.drafts.requestReview(
        [...new Set([draft.id, ...uses.map((use) => use.draft)])],
        note,
      );
      tell({
        kind: 'review-requested',
        text:
          uses.length === 0
            ? 'Sent for review. An approver will publish it or ask for changes.'
            : `Sent for review, with ${uses.map((use) => `“${use.title}”`).join(' and ')}. An approver will publish them or ask for changes.`,
      });
    } catch (error) {
      tell({
        kind: 'refused',
        text: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setReviewOpen(false);
      arrive();
    }
  };
  /**
   * A new linked item's one button: saved, published where this member may,
   * chosen in the field it was opened from, and closed. A draft that only
   * someone else may publish goes for review with the entry (`sendForReview`).
   */
  const addItem = async () => {
    if (cloud && access?.publish) {
      await publishDraft();
      return;
    }
    added.current = true;
    // Refused, it stays open with what's wrong.
    if (!(await save({ finish: true }))) added.current = false;
  };
  useLayoutEffect(() => {
    add.current = addItem;
  });
  const discardDraft = async () => {
    setConfirmDiscard(false);
    if (!cloud || !entryDraft) return;
    const neverPublished = isNewInDraft([entryDraft], filePath);
    // Until the form is what's published, its going back mustn't read as someone else's change.
    setDiscarding(true);
    try {
      await cloud.drafts.discard(entryDraft.id);
      if (keptAt) await keptChanges().delete(keptAt);
      if (neverPublished || !entryId) {
        // Gone with its draft.
        leaving.current = true;
        entriesChanged(collection.name);
        if (depth > 0) closeLinked(depth);
        else navigate({ screen: 'list', collection: collection.name }, { replace: true });
        return;
      }
      const published = await api.readEntry(collection.name, entryId);
      rebase({ saved: formStateOf(published), version: published.version });
      setComeBack(null);
      brought.current = [];
      entriesChanged(collection.name);
      tell(null);
      discardChanges();
      // What isn't in the form, such as whether it can be edited as fields, is read again too.
      onReload();
    } catch (error) {
      tell({ kind: 'failed', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setDiscarding(false);
    }
  };

  const deleteEntry = async () => {
    if (!entryId || !version) return;
    let result: Awaited<ReturnType<typeof api.deleteEntry>>;
    try {
      result = await api.deleteEntry(collection.name, entryId, version);
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : String(error) });
      return;
    } finally {
      setConfirmDelete(false);
    }
    if (result.ok) {
      leaving.current = true;
      if (depth > 0) {
        entriesChanged(collection.name);
        closeLinked(depth);
      } else navigate({ screen: 'list', collection: collection.name }, { replace: true });
    } else {
      setNotice({
        kind: result.reason === 'conflict' ? 'conflict' : 'error',
        text: 'message' in result ? result.message : 'The entry couldn’t be deleted.',
      });
    }
  };

  // A function-form URL runs only where vesper.config.ts is loaded: in the
  // browser in GitHub mode and the cloud, in the dev API in local mode. The
  // site's page list has every entry's address worked out either way.
  const functionUrl = useFunctionUrl(collection, isNew ? null : entryId, version);
  const viewUrl =
    !isNew && entryId && siteUrl !== undefined
      ? typeof collection.presentation.url === 'string'
        ? pageUrl(collection, entryId, saved.values, manifest)
        : functionUrl
      : null;

  // The site's page beside the form (spec §6.12): what it shows, and what's chosen on it.
  const previewOn = usePreviewOn(cloud !== undefined);
  const chosen = usePreview((state) => state.chosen);
  const previewable =
    useMediaQuery(PREVIEW) && hasPreview === true && !isNew && pane !== null && !shared;
  useEffect(() => {
    if (!previewable || !previewOn || entryId === null) return;
    setPreviewEntry({
      collection: collection.name,
      id: entryId,
      url: viewUrl,
      text: textsOf(values),
      saved: textsOf(saved.values),
    });
  }, [previewable, previewOn, entryId, collection.name, viewUrl, values, saved.values]);
  const bodyRef = useRef(body);
  useEffect(() => {
    bodyRef.current = body;
  }, [body]);
  useEffect(() => {
    if (
      depth > 0 ||
      !chosen ||
      chosen.field.collection !== collection.name ||
      chosen.field.id !== entryId
    )
      return;
    let tries = 40;
    let timer = setTimeout(function go() {
      // The page's frame has the keyboard until the studio's window takes it back.
      window.focus();
      if (chosen.field.path.length > 0) {
        focusWhenShown(issueTarget(collection.fields ?? [], chosen.field.path, scope).focusId);
      } else if (bodyApi.current && document.getElementById(bodyId)) {
        bodyApi.current.revealAt(findInSource(bodyRef.current, chosen.text ?? '') ?? 0);
      } else if (tries-- > 0) {
        // The body editor loads the first time an entry with a body is opened.
        timer = setTimeout(go, 50);
        return;
      }
      setChosen(null);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [chosen, collection, entryId, depth, bodyId, scope]);
  const editingLink = !isNew && entryId ? editingLinkOf(collection.name, entryId) : null;
  /** A link to copy that the clipboard refused: shown, selected, to copy by hand. */
  const [copyByHand, setCopyByHand] = useState<{ label: string; text: string } | null>(null);
  /** "Link copied" stands in the status for a few seconds after a copy. */
  const [linkCopied, setLinkCopied] = useState(0);
  useEffect(() => {
    if (linkCopied === 0) return;
    const timer = setTimeout(() => {
      setLinkCopied(0);
    }, 4000);
    return () => {
      clearTimeout(timer);
    };
  }, [linkCopied]);
  const copyLink = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setLinkCopied((n) => n + 1);
    } catch {
      // No clipboard over plain http, or permission refused.
      setCopyByHand({ label, text });
    }
  };
  const now = useNow();
  // A published entry whose time to go live is still to come: in the cloud it
  // can go back to a draft (call 9). With no draft there's no Publish ▾, so it's here.
  const publishPending =
    Boolean(cloud) &&
    !isNew &&
    !entryDraft &&
    editable &&
    access?.publish === true &&
    collection.presentation.schedule !== undefined &&
    (timesOf(collection, saved.values).publishAt?.getTime() ?? 0) > now.getTime();
  /**
   * Unpublishing is `draft: true` (DECISIONS.md, "Unpublishing is `draft: true`"):
   * offered where the collection has the field, to whoever may publish.
   */
  const unpublishable =
    !isNew &&
    editable &&
    status === 'editable' &&
    hasDraftField(collection) &&
    (!cloud || access?.publish === true);
  const menuItems: MenuItem[] = [
    ...(publishPending
      ? [{ id: 'cancel-publish', label: 'Cancel schedule', icon: 'unschedule' as const }]
      : []),
    ...(viewUrl
      ? [
          { id: 'view', label: 'View on site', icon: 'view-on-site' as const },
          { id: 'copy-page', label: 'Copy page address', icon: 'link' as const },
        ]
      : []),
    ...(editingLink
      ? [{ id: 'copy-link', label: 'Copy editing link', icon: 'link' as const }]
      : []),
    ...(!isNew &&
    entryId &&
    editable &&
    status === 'editable' &&
    depth === 0 &&
    !collection.presentation.singleton
      ? [{ id: 'duplicate', label: 'Duplicate', icon: 'duplicate' as const }]
      : []),
    ...(keepsHistory && !isNew && entryId && depth === 0 && !past
      ? [{ id: 'history', label: 'History', icon: 'history' as const }]
      : []),
    ...(unpublishable
      ? [
          saved.values.draft === true
            ? { id: 'make-live', label: 'Make it live', icon: 'publish-now' as const }
            : { id: 'unpublish', label: 'Unpublish…', icon: 'unpublish' as const },
        ]
      : []),
    ...(dirty && editable
      ? [
          {
            id: 'discard-changes',
            label: 'Discard changes…',
            isDanger: true,
            icon: 'discard-changes' as const,
          },
        ]
      : []),
    ...(cloud && entryDraft && editable
      ? [{ id: 'discard', label: 'Discard draft…', isDanger: true, icon: 'delete' as const }]
      : []),
    ...(!isNew && editable && !collection.presentation.singleton
      ? [{ id: 'delete', label: 'Delete…', isDanger: true, icon: 'delete' as const }]
      : []),
  ];

  // A new linked item says what it's for, until there's something else to say.
  const purpose =
    linkedItem && isNew
      ? `For ${[formTitleAt(depth - 1), linkedItem.field].filter(Boolean).join(', ')}`
      : null;
  /** Published already, with edits in a draft: the site still shows the old words. */
  const waitingEdits =
    Boolean(cloud) &&
    !isNew &&
    entryDraft !== undefined &&
    hasWaitingEdits(collection, [entryDraft], filePath);
  const statusText = cloud
    ? cloudStatus({
        saving,
        publishing,
        offline,
        dirty,
        clash: clash !== null,
        draftBlocked,
        addressHeld: addressHeld !== null,
        slugHeld,
        isNew,
        draft: entryDraft,
        reviewState: review?.state,
        published: cloudNotice?.kind === 'published',
        waitingEdits,
        unfinished: marked(entryDraft),
      })
    : saving
      ? publishes
        ? 'Publishing…'
        : 'Saving…'
      : dirty
        ? 'Unsaved changes'
        : notice?.kind === 'saved'
          ? `${publishes ? 'Published' : 'Saved'} ${formatRelative(notice.at.toISOString())}`
          : isNew
            ? 'Not saved yet'
            : '';
  const draft = values.draft === true;
  const back = collection.presentation.singleton
    ? { href: hrefFor({ screen: 'home' }), label: 'Content' }
    : { href: hrefFor({ screen: 'list', collection: collection.name }), label: collection.label };

  // Scheduling (spec §6.17): the schedule's words in the bar, Publish ▾ and the schedule in Details.
  const schedule = collection.presentation.schedule;
  const { zone } = siteZone(manifest);
  const savedTimes = schedule ? timesOf(collection, saved.values) : {};
  const later = (date: Date | undefined) => date !== undefined && date.getTime() > now.getTime();
  /** Live already, so Schedule… sets only when it comes down (call 8). */
  const live = !isNew && !later(savedTimes.publishAt);
  const nowLabel = publishes ? 'Publish now' : 'Make it live now';
  /** Sets the values and saves them, or publishes them where saves are drafts. */
  const saveWith = async (next: DataObject) => {
    formRef.current = { ...formRef.current, values: next };
    setValues(next);
    if (cloud) await publishDraft();
    else await save();
  };
  const withoutPublishTime = () => {
    const { publishAt: _gone, ...rest } = timesOf(collection, values);
    return withTimes(collection, values, rest);
  };
  // Publish ▾'s menu, for whoever presses the primary button to publish (or save).
  const scheduleItems: MenuItem[] =
    schedule && editable && (!cloud || access?.publish)
      ? [
          ...(!live || schedule.unpublish
            ? [{ id: 'schedule', label: 'Schedule…', icon: 'schedule' as const }]
            : []),
          ...(later(savedTimes.publishAt)
            ? [{ id: 'now', label: nowLabel, icon: 'publish-now' as const }]
            : []),
          // Without the cloud, a publish time stays until it's rescheduled: there's no draft to go back to (call 9).
          ...(live && later(savedTimes.unpublishAt)
            ? [{ id: 'cancel', label: 'Cancel schedule', icon: 'unschedule' as const }]
            : []),
          // In the cloud, a held draft stops waiting; a published entry's is in the "…" menu.
          ...(cloud && !isNew && !live && entryDraft?.held
            ? [{ id: 'cancel-publish', label: 'Cancel schedule', icon: 'unschedule' as const }]
            : []),
        ]
      : [];
  const cancelPublish = async () => {
    if (!cloud) return;
    setCloudNotice(null);
    try {
      if (entryDraft?.held) {
        await cloud.drafts.release(entryDraft.held.event);
        setCloudNotice({ kind: 'kept', text: 'It’s no longer scheduled, and stays a draft.' });
        return;
      }
      const result = await cloud.drafts.backToDraft(pathRef.current ?? filePath, {
        summary: `Take “${titleText}” off the schedule in ${collection.label}`,
        trailers: { 'Vesper-Collection': collection.name },
      });
      setCloudNotice(
        result.ok
          ? { kind: 'kept', text: 'It’s off the schedule, and back to a draft.' }
          : { kind: 'refused', text: result.message },
      );
    } catch (error) {
      setCloudNotice({
        kind: 'refused',
        text: error instanceof Error ? error.message : String(error),
      });
    }
  };
  const [scheduling, setScheduling] = useState<'publish' | 'set' | null>(null);
  const scheduleMenu =
    scheduleItems.length > 0 ? (
      <Menu
        label="More ways to publish"
        trigger={<IconButton icon="chevron" label="More ways to publish" />}
        items={scheduleItems}
        onAction={(action) => {
          if (action === 'schedule') setScheduling('publish');
          if (action === 'now') void saveWith(withoutPublishTime());
          if (action === 'cancel') {
            const { publishAt } = timesOf(collection, values);
            void saveWith(withTimes(collection, values, publishAt ? { publishAt } : {}));
          }
          if (action === 'cancel-publish') void cancelPublish();
        }}
      />
    ) : null;
  /** The others are told which field the cursor is in: the wrapper hears focus, from a field's dialogs too. */
  const inField = (key: string, children: ReactNode) =>
    cloud ? (
      <div
        key={`in:${key}`}
        role="presentation"
        className="contents"
        onFocus={() => {
          setMyField(key);
        }}
        onBlur={() => {
          setMyField(null);
        }}
      >
        {children}
      </div>
    ) : (
      children
    );
  /** The schedule's fields give way to its summary, where the first of them would be. */
  const scheduledKeys = new Set(scheduleKeys(collection));
  const fieldsOf = (fields: FieldModel[]) => {
    let summarized = false;
    return fields.flatMap((field) => {
      if (!scheduledKeys.has(keyOf(field))) {
        // Drawn again when its value came from someone else's save.
        const key = `${keyOf(field)}:${String(redraws[keyOf(field)] ?? 0)}`;
        return [
          <Fragment key={keyOf(field)}>
            {inField(keyOf(field), <Field key={key} field={field} path={[keyOf(field)]} />)}
          </Fragment>,
        ];
      }
      if (summarized) return [];
      summarized = true;
      return [
        <ScheduleSummary
          key="schedule"
          collection={collection}
          values={values}
          zone={zone}
          onChange={() => {
            setScheduling('set');
          }}
        />,
      ];
    });
  };

  // What the entry is, its word coloured, then how its changes stand: never
  // empty, so the way back (or the title) above it always sits in the same place.
  const known =
    linkCopied > 0 || (isNew && !draft)
      ? null
      : entryState(
          collection,
          {
            draft,
            times: isNew ? null : saved.values,
            newDraft: isNewInDraft(entryDraft ? [entryDraft] : [], filePath),
          },
          { zone, cloud: Boolean(cloud), now },
        );
  const state =
    known?.word === 'Live' && waitingEdits
      ? { ...known, rest: `${known.rest} with unpublished edits` }
      : known;
  // The history beside it says what's newer than its versions, and which the site shows.
  const newer = !past ? null : entryDraft ? 'Draft' : dirty ? 'Unsaved changes' : null;
  // Saving on this computer puts nothing on the site.
  const visible = (Boolean(cloud) || publishes) && (known === null || known.word === 'Live');
  useEffect(() => {
    if (!past) return;
    setNow({
      collection: collection.name,
      id: entryId,
      title: titleText,
      unpublished: newer ? { word: newer, rest: 'Not published yet' } : null,
      live: visible,
      version,
      saved,
    });
  }, [past, collection.name, entryId, titleText, newer, visible, version, saved]);
  const present = useMemo<FormState>(() => ({ values, body, raw }), [values, body, raw]);
  const statusLine =
    linkCopied > 0
      ? 'Link copied'
      : purpose !== null && !offline && clash === null
        ? saving || publishing
          ? 'Adding…'
          : purpose
        : statusText || (editable ? 'No changes' : 'Read only');
  // Unpublish and Make it live are in the "…" menu, so the `draft` switch would say it twice, in
  // the word this studio keeps for unpublished edits. A site that places the field keeps it, and
  // so does whoever has no such menu.
  const switchedInMenu = unpublishable || (isNew && access?.publish === true);
  const details = arranged.details.filter(
    (field) => !(switchedInMenu && keyOf(field) === 'draft' && field.placement === undefined),
  );
  // Content, the collection's own tabs, then Details; no tab list when Content is all there is.
  const panels = sourceOnly
    ? []
    : [
        { id: 'main', label: 'Content', fields: arranged.main },
        ...arranged.tabs,
        ...(details.length > 0 ? [{ id: 'details', label: 'Details', fields: details }] : []),
      ];
  const tabbed = panels.length > 1;
  const shownTab = panels.some((panel) => panel.id === tab) ? tab : 'main';
  /** A tab's name, with its problems in words so they're known before it's chosen. */
  const tabLabel = (panel: { label: string; fields: FieldModel[] }) => {
    const keys = new Set(panel.fields.map(keyOf));
    const count = issues.filter((issue) => keys.has(String(issue.path[0]))).length;
    return count > 0
      ? `${panel.label} (${formatCount(count, 'problem', 'problems')})`
      : panel.label;
  };
  /*
   * The bar keeps one height and one row whatever the status says (spec
   * §10.3). The status is beside the way back (one screen at a time) or on a
   * line of its own under the title (among panes), never empty, and cut short
   * before it could make the bar taller. The buttons never wrap or shift.
   */
  const [barRef, barWidth] = useMeasure('width', Number.POSITIVE_INFINITY);
  // The notes' count takes a button's room; where the bar has none, it's the "…" menu's first item.
  // A width of 0 is a bar not laid out (jsdom), so nothing is known about its room.
  const notesInMenu = notes.length > 0 && (!pane || (barWidth > 0 && barWidth < NOTES_ROOM));
  // Where the bar has no room, who's here is the form's first line.
  const hereInBar = pane !== null && (barWidth === 0 || barWidth >= HERE_ROOM);
  const moreItems: MenuItem[] = notesInMenu
    ? [
        {
          id: 'notes',
          label: notesCount(notes.length, blocking.length),
          icon: 'accessibility' as const,
        },
        ...menuItems,
      ]
    : menuItems;
  const adding = linkedItem !== undefined && isNew;
  // "Add this place" for an "event place": the pane's title has the whole name.
  const addNoun =
    entryName(collection) !== 'entry'
      ? entryName(collection).split(' ').at(-1)
      : (linkedItem?.kind?.toLowerCase() ?? 'entry');
  // While something it uses is being added beside it, publishing waits: one thing to finish at a time.
  const addingBeside = shared && linkedItems[depth]?.id === null;
  const sendable =
    editable &&
    Boolean(cloud) &&
    (dirty || isNew || entryDraft !== undefined) &&
    // Sent back with something to change, it goes out again from here.
    review?.state !== 'open' &&
    !adding &&
    !addingBeside;
  const bar = (
    <div ref={barRef} className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
      <BarLead
        lead={
          !pane ? (
            depth > 0 ? (
              <BackToEntry depth={depth} />
            ) : (
              <BackTo href={back.href}>{back.label}</BackTo>
            )
          ) : (
            // Among panes, the title field is the pane's heading; with no field, the heading shows.
            Boolean(arranged.title) &&
            !sourceOnly && (
              <span className="truncate font-semibold text-content">
                {kind && !newKind && (
                  <span className="font-normal text-content-muted">{kind} · </span>
                )}
                {formTitle}
              </span>
            )
          )
        }
        status={
          <BarStatus busy={saving || publishing}>
            {/* One screen at a time, the way back takes the title's place. */}
            {!pane && kind && `${newKind ?? kind} · `}
            <StateWords state={state} />
            {state ? ' · ' : ''}
            <span>{statusLine}</span>
          </BarStatus>
        }
      />
      {cloud && !isNew && hereInBar && <HereToo path={filePath} className="shrink-0" />}
      {notes.length > 0 && !notesInMenu && (
        // Outside the live status, so typing doesn't announce every change in the count.
        <Button
          variant="quiet"
          onPress={() => {
            setNotesOpen(true);
          }}
          className="shrink-0"
        >
          {notesCount(notes.length, blocking.length)}
        </Button>
      )}
      <div className="flex shrink-0 items-center gap-2">
        {previewable && (
          <ToggleButton
            isSelected={previewOn && !past}
            onChange={(on) => {
              // They'd share one place: the one asked for last has it.
              closeHistory();
              setPreviewOn(on);
            }}
          >
            Preview
          </ToggleButton>
        )}
        {editable && adding && (
          <Button
            id={saveId}
            variant={front ? 'primary' : 'secondary'}
            onPress={() => void addItem()}
            isPending={saving || publishing}
          >
            Add this {addNoun}
          </Button>
        )}
        {editable && !cloud && !adding && (
          <Button
            id={saveId}
            variant={front ? 'primary' : 'secondary'}
            onPress={() => void save()}
            isPending={saving}
            pulse={savedPulse}
          >
            {publishes ? 'Publish' : 'Save'}
          </Button>
        )}
        {editable && !cloud && !adding && scheduleMenu}
        {/* The cloud: a new entry's first save is by hand, and so is one that changes its address;
            otherwise drafts save themselves. */}
        {editable && cloud && (isNew || (dirty && addressHeld !== null)) && !adding && (
          <Button onPress={() => void save()} isPending={saving}>
            Save draft
          </Button>
        )}
        {sendable && (
          <Button
            id={saveId}
            variant={front ? 'primary' : 'secondary'}
            onPress={() => void (access?.publish ? publishDraft() : startReview())}
            isPending={publishing}
            pulse={savedPulse}
          >
            {access?.publish ? 'Publish' : 'Request review'}
          </Button>
        )}
        {sendable && scheduleMenu}
        {moreItems.length > 0 && (
          <span data-more-actions="" className="contents">
            <Menu
              label={`More actions for ${formTitle}`}
              items={moreItems}
              onAction={(action) => {
                if (action === 'notes') setNotesOpen(true);
                if (action === 'view' && viewUrl) {
                  window.open(onSite(viewUrl, siteUrl), '_blank', 'noopener');
                }
                if (action === 'copy-page' && viewUrl) {
                  void copyLink('Page address', pageAddress(viewUrl, siteUrl, manifest));
                }
                if (action === 'copy-link' && editingLink) {
                  void copyLink('Editing link', editingLink);
                }
                if (action === 'duplicate' && entryId) {
                  navigate({ screen: 'copy', collection: collection.name, id: entryId });
                }
                if (action === 'history' && entryId) {
                  openHistory({ collection: collection.name, id: entryId });
                }
                if (action === 'delete') setConfirmDelete(true);
                if (action === 'discard') setConfirmDiscard(true);
                if (action === 'discard-changes') setConfirmDiscardChanges(true);
                if (action === 'unpublish') setConfirmUnpublish(true);
                if (action === 'make-live') void saveWith(setIn(values, ['draft'], false));
                if (action === 'cancel-publish') void cancelPublish();
              }}
            />
          </span>
        )}
      </div>
    </div>
  );

  const errors = [
    ...targets.map(({ issue, target }) => ({
      fieldId: target.focusId,
      message: `${target.label}: ${issue.message}`,
    })),
    // Body problems join the summary once a save is refused, and update as they're fixed.
    ...(refusals > 0
      ? bodyErrors.map((issue) => ({
          fieldId: bodyId,
          message: `Body, line ${String(issue.line)}: ${issue.message}`,
        }))
      : []),
    // So do notes the site's publish gate blocks on.
    ...(refusals > 0
      ? blocking.map((note) => {
          const place = placeOf(note);
          return {
            fieldId: place.focusId,
            message: `${place.label}, accessibility: ${note.subject ? `${note.subject}: ` : ''}${note.message}`,
          };
        })
      : []),
  ];

  const bodyEditor = isContent ? (
    <Suspense
      fallback={
        <p role="status" className="text-small text-content-muted">
          Loading the body editor…
        </p>
      }
    >
      <BodyEditor
        id={bodyId}
        drawn={redraws[''] ?? 0}
        value={body}
        onChange={setBody}
        format={format}
        partials={partials}
        issues={bodyIssues}
        notes={bodyNotes}
        apiRef={bodyApi}
        disabled={!editable}
        entryPath={entryPath}
        imageFolder={`${manifest.site.srcDir}/assets/${collection.name}`}
        headingStart={collection.presentation.headingStart ?? 2}
        asides={collection.asides === true}
      />
    </Suspense>
  ) : null;

  // A copy's heading says what it is until it's saved (the title field below already says " (copy)").
  const heading =
    copy && doc
      ? `New ${entryName(collection)}, a copy of ${titleOf(decodeData(doc.data), arranged.title) || doc.id}`
      : formTitle;
  const form = (
    <Screen title={heading} hideTitle={Boolean(arranged.title) && !sourceOnly} bar={bar} column>
      <EditorContext.Provider value={editor}>
        <ValuesContext.Provider value={values}>
          <div className="mx-auto flex max-w-editor flex-col gap-6">
            <p aria-live="polite" className="sr-only">
              {pickedSaid > 0 ? 'The new item is chosen in this entry.' : ''}
            </p>
            {doc?.message && (
              <p className="rounded-md border border-warning bg-surface-raised p-4">
                {doc.message}
              </p>
            )}
            {clash && (
              <ClashNotice
                by={clash.by}
                items={clash.items.map((item) =>
                  item.kind === 'field'
                    ? {
                        key: pathKey(item.path),
                        label: issuePlace(collection.fields ?? [], item.path, values),
                        clash: item,
                        mine: getIn(values, item.path),
                      }
                    : item.kind === 'body'
                      ? { key: ':body', label: 'Body', clash: item, mine: body }
                      : { key: ':raw', label: 'Frontmatter', clash: item, mine: raw },
                )}
                headingRef={clashHeading}
                onKeep={(item) => {
                  settle(item, false);
                }}
                onTake={(item) => {
                  settle(item, true);
                }}
              />
            )}
            {cloud && !isNew && !hereInBar && (
              <HereToo
                path={filePath}
                fieldLabel={(key) =>
                  key === ''
                    ? 'Body'
                    : (collection.fields ?? []).find((field) => keyOf(field) === key)?.label
                }
              />
            )}
            {/* Here before its words are, so a screen reader says them when they come. */}
            <div role="status" className={merged ? undefined : 'sr-only'}>
              {merged && <p className="m-0 text-small text-content-muted">{merged}</p>}
            </div>
            {notice?.kind === 'conflict' && (
              <div role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
                <p className="mb-3">{notice.text}</p>
                <Button onPress={onReload}>Reload this entry</Button>
              </div>
            )}
            {notice?.kind === 'error' && (
              <p role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
                {publishes ? 'Nothing was published.' : 'Nothing was saved.'} {notice.text}
              </p>
            )}
            {notice?.kind === 'expired' && account && (
              <div role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
                <p className="mb-3">{notice.text} Your changes are kept.</p>
                <Button
                  onPress={() => {
                    leaving.current = true;
                    account.signInAgain();
                  }}
                >
                  Sign in again
                </Button>
              </div>
            )}
            {returned && !comeBack && (!cloud || entryDraft) && (
              <p
                ref={restoredNote}
                tabIndex={-1}
                className="m-0 rounded-md bg-accent-subtle px-4 py-3 outline-none"
              >
                {returnedWords(entryName(collection), returned.day, {
                  cloud: Boolean(cloud),
                  publishes,
                })}
              </p>
            )}
            {comeBack && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-accent-subtle px-4 py-2">
                <p
                  ref={restoredNote}
                  tabIndex={-1}
                  className="m-0 min-w-0 flex-1 basis-64 outline-none"
                >
                  {restoredWords(comeBack, { cloud: Boolean(cloud), publishes })}
                </p>
                <Button variant="quiet" className="-mx-3" onPress={() => void undoRestore()}>
                  Undo
                </Button>
              </div>
            )}
            {kept && !handed && dirty && !notice && (
              <p className="text-small text-content-muted">
                Your unsaved changes were kept while you signed in again.
              </p>
            )}
            {cloud && (
              <CloudNotices
                notice={cloudNotice}
                // Only a page that's there to see: not one that's a draft, or waiting for its time.
                page={viewUrl && known?.word === 'Live' ? onSite(viewUrl, siteUrl) : null}
                restored={restored && dirty}
                offline={offline}
                canEdit={editable}
                review={review}
                onKeep={async () => {
                  if (!entryDraft || cloudNotice?.kind !== 'conflict') return;
                  await cloud.drafts.keepMine(entryDraft.id, [cloudNotice.path]);
                  setCloudNotice({
                    kind: 'kept',
                    text: 'Your draft is kept, now based on the published version. Publish it when you’re ready.',
                  });
                }}
                onDiscard={() => void discardDraft()}
                draft={entryDraft}
              />
            )}
            {notice?.kind === 'saved' && publishes && (
              <p className="text-small text-content-muted">
                Published. It will be live after the site is next built.
              </p>
            )}
            {notice?.kind === 'saved' && notice.reformatted && (
              <p className="text-small text-content-muted">
                Saved. This file uses YAML features Vesper can’t edit in place, so its frontmatter
                was rewritten in a standard layout.
              </p>
            )}
            <ErrorSummary
              title={
                publishes
                  ? 'The entry wasn’t published'
                  : cloud && bodyErrors.length === 0
                    ? 'The entry isn’t finished'
                    : 'The entry wasn’t saved'
              }
              errors={errors}
              focusKey={refusals}
              onGo={(fieldId) => {
                // A field on another tab is shown first (editor/reveal.ts).
                focusWhenShown(fieldId);
              }}
            />
            {gateRefused && blocking.length > 0 && !api.publishesOnSave() && !cloud && (
              <div className="flex flex-col items-start gap-3">
                <p>
                  This site doesn’t publish an entry with these notes. Saving here only changes the
                  file on this computer, so you can save anyway and fix them before it’s published.
                </p>
                <Button onPress={() => void save({ pastGate: true })}>Save anyway</Button>
              </div>
            )}
            {isNew && parent !== undefined && (
              <ParentNote collection={collection} parent={parent} />
            )}
            {isNew && folders.options.length > 1 && (
              <Select
                label="Folder"
                options={folders.options}
                value={folder}
                onChange={(next) => {
                  folders.choose(next ?? '');
                }}
                isDisabled={!editable}
              />
            )}

            {/* Drawn again from the saved values by Discard changes. */}
            <Fragment key={drawn}>
              {sourceOnly ? (
                <TextArea
                  label="Frontmatter (YAML)"
                  description="Vesper can’t show this frontmatter as fields, so it’s edited as text. It’s checked against the site’s schema when you save."
                  value={raw}
                  onChange={setRaw}
                  rows={Math.min(24, raw.split('\n').length + 2)}
                  isDisabled={!editable}
                  className="font-mono"
                />
              ) : (
                arranged.title &&
                inField(keyOf(arranged.title), <TitleField field={arranged.title} />)
              )}

              {tabbed ? (
                // Going to a field on another tab (the error summary, Go to field) chooses that tab first.
                <TabsRevealing onReveal={setTab}>
                  <Tabs
                    label={titleText}
                    selected={shownTab}
                    onSelectedChange={setTab}
                    tabs={panels.map((panel) => ({
                      id: panel.id,
                      label: tabLabel(panel),
                      children: (
                        <>
                          {fieldsOf(panel.fields)}
                          {panel.id === 'main' && bodyEditor && inField('', bodyEditor)}
                        </>
                      ),
                    }))}
                  />
                </TabsRevealing>
              ) : (
                <>
                  {!sourceOnly && fieldsOf(arranged.main)}
                  {bodyEditor && inField('', bodyEditor)}
                </>
              )}
            </Fragment>
          </div>
        </ValuesContext.Provider>
      </EditorContext.Provider>

      <NotesDrawer
        isOpen={notesOpen}
        onOpenChange={setNotesOpen}
        groups={noteGroups}
        isBlocking={(note) => blockOn.has(note.rule)}
        onGo={(note) => {
          setGoTo(note);
          setNotesOpen(false);
        }}
      />

      {schedule && scheduling && (
        <ScheduleDialog
          isOpen
          onOpenChange={(open) => {
            if (!open) setScheduling(null);
          }}
          collection={collection}
          initial={timesOf(collection, values)}
          live={live}
          purpose={scheduling}
          nowLabel={nowLabel}
          onSubmit={(times) => {
            const next = withTimes(collection, values, times);
            if (scheduling === 'publish') void saveWith(next);
            else setValues(next);
          }}
          onNow={() => void saveWith(withoutPublishTime())}
        />
      )}
      <Dialog
        title={`Copy the ${copyByHand?.label.toLowerCase() ?? 'link'}`}
        isOpen={copyByHand !== null}
        onOpenChange={(open) => {
          if (!open) setCopyByHand(null);
        }}
      >
        {(close) => (
          <CopyByHand
            label={copyByHand?.label ?? 'Link'}
            text={copyByHand?.text ?? ''}
            onDone={close}
          />
        )}
      </Dialog>
      <Dialog
        title={slugAsked ? 'Change this entry’s slug?' : 'Change this page’s address?'}
        role="alertdialog"
        isOpen={addressAsked !== null}
        onOpenChange={(open) => {
          if (!open) addressAsked?.answer(false);
        }}
      >
        <p className="mb-6">{addressAsked && addressWords(addressAsked.change, followsAddress)}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button onPress={() => addressAsked?.answer(false)}>Keep editing</Button>
          <Button variant="primary" onPress={() => addressAsked?.answer(true)}>
            {slugAsked ? 'Change slug' : 'Change address'}
          </Button>
        </div>
      </Dialog>
      <Dialog
        title={`Delete “${titleText}”?`}
        role="alertdialog"
        isOpen={confirmDelete}
        onOpenChange={setConfirmDelete}
      >
        <p className="mb-6">{deleteWords({ api, cloud }, doc?.path ?? 'the file', keepsHistory)}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              setConfirmDelete(false);
            }}
          >
            Cancel
          </Button>
          <Button variant="danger" onPress={() => void deleteEntry()}>
            Delete
          </Button>
        </div>
      </Dialog>
      <Dialog
        title={`Unpublish “${titleText}”?`}
        role="alertdialog"
        isOpen={confirmUnpublish}
        onOpenChange={setConfirmUnpublish}
      >
        <p className="mb-6">
          {`It’s marked as a draft and ${cloud || publishes ? 'published' : 'saved'}, and the site leaves it out the next time it’s built: its address is gone until it’s live again. Make it live from this menu.`}
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              setConfirmUnpublish(false);
            }}
          >
            Keep it live
          </Button>
          <Button
            variant="danger"
            onPress={() => {
              setConfirmUnpublish(false);
              void saveWith(setIn(values, ['draft'], true));
            }}
          >
            Unpublish
          </Button>
        </div>
      </Dialog>
      <Dialog
        title="Discard your changes?"
        role="alertdialog"
        isOpen={confirmDiscardChanges}
        onOpenChange={setConfirmDiscardChanges}
      >
        <p className="mb-6">
          {isNew
            ? 'The new entry goes back to how it started, and nothing is saved.'
            : cloud
              ? 'The changes since its draft was last saved are thrown away, and the entry goes back to that draft.'
              : publishes
                ? 'The changes since it was last published are thrown away, and the entry goes back to that version.'
                : 'The changes since it was last saved are thrown away, and the entry goes back to that version.'}
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              setConfirmDiscardChanges(false);
            }}
          >
            Keep editing
          </Button>
          <Button variant="danger" onPress={discardChanges}>
            Discard changes
          </Button>
        </div>
      </Dialog>
      {cloud && (
        <>
          <PublishTogether
            title={titleText}
            uses={together?.uses ?? null}
            onClose={() => {
              setTogether(null);
            }}
            onPublish={(ids) => {
              setTogether(null);
              void publishDraft(ids);
            }}
          />
          <Dialog
            title="Discard this draft?"
            role="alertdialog"
            isOpen={confirmDiscard}
            onOpenChange={setConfirmDiscard}
          >
            <p className="mb-6">
              The changes that haven’t been published are thrown away, and the entry goes back to
              the published version.
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                onPress={() => {
                  setConfirmDiscard(false);
                }}
              >
                Keep the draft
              </Button>
              <Button variant="danger" onPress={() => void discardDraft()}>
                Discard draft
              </Button>
            </div>
          </Dialog>
          <RequestReviewDialog
            isOpen={reviewOpen}
            onOpenChange={(open) => {
              setReviewOpen(open);
              if (!open) arrive();
            }}
            onSend={sendForReview}
          />
        </>
      )}
    </Screen>
  );
  if (depth > 0) return form;
  return (
    <>
      {/* Behind an earlier version the form stays in the page, with what's typed in it. */}
      <div hidden={pastVersion !== null} className={pastVersion ? undefined : 'contents'}>
        <FormPlaceContext.Provider value={behind(place, pastVersion !== null && pane === null)}>
          <PaneContext.Provider
            value={pane && pastVersion ? { ...pane, landmark: 'region', level: 2 } : pane}
          >
            <PastFilesContext.Provider value={comeBack?.commit ?? null}>
              {form}
            </PastFilesContext.Provider>
          </PaneContext.Provider>
        </FormPlaceContext.Provider>
      </div>
      {pastVersion && (
        // The entry still names the tab, and focus stays in the list of versions.
        <PaneContext.Provider value={pane ? { ...pane, focusTarget: false } : null}>
          <VersionView
            collection={collection}
            version={pastVersion}
            title={titleText}
            now={present}
            sourceOnly={sourceOnly}
            beside={besideHistory}
            onRestore={editable && clash === null ? restoreVersion : undefined}
          />
        </PaneContext.Provider>
      )}
    </>
  );
}

/** A form's place while something stands in front of it. One object each, so nothing is drawn for it. */
const covering = new WeakMap<FormPlace, FormPlace>();
function behind(place: FormPlace, covered: boolean): FormPlace {
  if (!covered || place.covered) return place;
  const found = covering.get(place) ?? { ...place, covered: true };
  covering.set(place, found);
  return found;
}

/** A link the clipboard refused, focused and selected so the shortcut copies it at once. */
function CopyByHand({ label, text, onDone }: { label: string; text: string; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  // Before React Aria's dialog effect, which then finds focus inside and
  // leaves it, as the crop dialog does.
  useLayoutEffect(() => {
    const input = box.current?.querySelector('input');
    input?.focus();
    input?.select();
  }, []);
  return (
    <div ref={box} className="flex flex-col gap-6">
      <TextField
        label={label}
        description={`Press ${isMac ? '⌘C' : 'Ctrl+C'} to copy.`}
        value={text}
        isReadOnly
        onFocus={(event) => {
          event.target.select();
        }}
        inputClassName="font-mono"
      />
      <div className="flex justify-end">
        <Button onPress={onDone}>Done</Button>
      </div>
    </div>
  );
}

/** What a save that changes the entry's address or slug also does, in words, before it's made. */
export function addressWords(change: AddressChange, follows: boolean): string {
  const page = change.from !== null && change.to !== null;
  const what = page
    ? `Its address changes from ${change.from} to ${change.to}.`
    : `Its slug changes from “${change.id?.from ?? ''}” to “${change.id?.to ?? ''}”.`;
  if (!follows) {
    const lost = !page
      ? 'Entries that use this one will lose it'
      : change.id
        ? 'Links to the old address will stop working and entries that use this one will lose it'
        : 'Links to the old address will stop working';
    return `${what} ${lost}, because only someone who can edit the whole site can update them${page ? ' and send visitors on' : ''}. Ask one of them to make this change if ${page ? 'other pages link here' : 'other entries use this one'}.`;
  }
  const links = change.links ?? 0;
  const references = change.references ?? 0;
  return [
    what,
    links > 0 &&
      `${String(links)} ${links === 1 ? 'link' : 'links'} on other pages will be updated.`,
    references > 0 &&
      `${String(references)} ${references === 1 ? 'entry that uses' : 'entries that use'} it will be updated.`,
    change.redirect && 'Visitors to the old address will be sent to the new one.',
  ]
    .filter(Boolean)
    .join(' ');
}

const sameForm = (a: FormState, b: FormState) =>
  a.body === b.body && a.raw === b.raw && deepEqual(a.values, b.values);

/** The editor's status in the cloud, in words (spec §10.4: status is text). */
export function cloudStatus(state: {
  saving: boolean;
  publishing: boolean;
  offline: boolean;
  dirty: boolean;
  clash: boolean;
  draftBlocked: boolean;
  /** Its address would change, which waits for a save by hand. */
  addressHeld?: boolean;
  /** Only its slug would, as `addressHeld`: it has no page that moves. */
  slugHeld?: boolean;
  isNew: boolean;
  draft: Draft | undefined;
  reviewState: Review['state'] | undefined;
  published: boolean;
  /** The words before these already say there are unpublished edits. */
  waitingEdits?: boolean;
  /** Kept with fields still to fill in or put right. */
  unfinished?: boolean;
}): string {
  if (state.publishing) return 'Publishing…';
  if (state.saving) return 'Saving draft…';
  if (state.offline) return 'Can’t reach Vesper. Kept on this device';
  if (state.clash) return 'Not saved yet: choose which changes to keep';
  if (state.dirty && state.draftBlocked) return 'Not saved yet: some fields need attention';
  if (state.dirty && state.addressHeld)
    return `Not saved yet: its ${state.slugHeld ? 'slug' : 'address'} changes`;
  if (state.dirty) return state.isNew ? 'Not saved yet' : 'Unsaved changes';
  if (state.reviewState === 'open') return 'Waiting for review';
  if (state.reviewState === 'changes-requested') return 'Changes requested';
  if (state.draft)
    return `${state.waitingEdits ? 'Saved' : 'Draft saved'} ${formatRelative(state.draft.updatedAt)}${state.unfinished ? ', not finished' : ''}`;
  if (state.published) return 'Published';
  return state.isNew ? 'Not saved yet' : '';
}

/** What happened with the entry's draft, under the bar (the cloud). */
export function CloudNotices({
  notice,
  restored,
  offline,
  canEdit,
  review,
  draft,
  onKeep,
  onDiscard,
  what = 'entry',
  page = null,
}: {
  notice: CloudNotice;
  /** The entry's page on the site, to look at once it's live. */
  page?: string | null;
  restored: boolean;
  offline: boolean;
  canEdit: boolean;
  review: Review | undefined;
  draft: Draft | undefined;
  onKeep: () => Promise<void>;
  onDiscard: () => void;
  /** What's being edited, in the notices' words. */
  what?: 'entry' | 'form';
}) {
  const asked = review?.state === 'changes-requested' ? review.comments.at(-1) : undefined;
  return (
    <>
      {!canEdit && (
        <p className="text-small text-content-muted">You can view this {what}, not change it.</p>
      )}
      {restored && (
        <p className="text-small text-content-muted">
          Your unsaved changes were kept on this device, and are back.
        </p>
      )}
      {offline && (
        <p className="text-small text-content-muted">
          Vesper can’t be reached. Your changes are kept on this device, and they’ll be saved when
          it’s back.
        </p>
      )}
      {asked && (
        <div className="rounded-md border border-warning bg-surface-raised p-4">
          <p className="m-0">
            {asked.by.name} asked for changes: {asked.body}
          </p>
        </div>
      )}
      {notice?.kind === 'published' && <DeployLine commit={notice.commit} page={page} />}
      {notice?.kind === 'conflict' && draft && (
        <ConflictCompare
          path={notice.path}
          draft={draft}
          publishedVersion={notice.published}
          onKeep={() => void onKeep()}
          onDiscard={onDiscard}
          what={what}
        />
      )}
      {notice?.kind === 'refused' && (
        <p role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
          Nothing was published. {notice.text}
        </p>
      )}
      {notice?.kind === 'failed' && (
        <p role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
          {notice.text}
        </p>
      )}
      {(notice?.kind === 'kept' ||
        notice?.kind === 'nothing' ||
        notice?.kind === 'review-requested' ||
        notice?.kind === 'held') && <p className="text-small text-content-muted">{notice.text}</p>}
    </>
  );
}

const SAVE_ID = 'entry-save';
/** Said of a control whose text can't be read. The control itself says what's wrong with it. */
const UNREADABLE = 'This can’t be read, so nothing was saved. Fix it, then save again.';
/** The bar's least width, in pixels, with room for the notes' count as a button (36rem). */
const NOTES_ROOM = 576;
/** And with room for who else is here (40rem). */
const HERE_ROOM = 640;

/** Where an offset in `before` is in `after`: past whatever changed ahead of it. */
function movedOffset(before: string, after: string, at: number): number {
  if (before === after) return at;
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  if (at <= start) return at;
  let end = 0;
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  return at >= before.length - end ? at + after.length - before.length : start;
}

/** One screen at a time: closes a linked item, back to the entry it was opened from. */
function BackToEntry({ depth }: { depth: number }) {
  return (
    <BackTo
      onPress={() => {
        closeLinked(depth);
      }}
    >
      Back to the entry
    </BackTo>
  );
}

/** A new item's values, with what was typed in the relation field as its title. */
function named(
  collection: CollectionManifest,
  values: DataObject,
  name: string | undefined,
): DataObject {
  const { title } = arrangeFields(collection);
  return name !== undefined && title ? { ...values, [keyOf(title)]: name } : values;
}

/**
 * The folders a new entry can go in, where the collection's entries already
 * sit in some and nothing else decides (DECISIONS.md, "A new entry can go in
 * a folder that's there"). A copy starts in its original's, and everyone is
 * offered only the folders they may add to.
 */
function useFolders(collection: CollectionManifest, original: EntryDocument | null, on: boolean) {
  const { api, cloud } = useStudio();
  const asks = on && takesFolder(collection);
  const [load] = useLoad<string[]>(
    async () => (asks ? foldersOf(collection, await api.listEntries(collection.name)) : []),
    `${collection.name}:folders:${String(asks)}`,
  );
  const [chosen, choose] = useState<string | null>(null);
  const found = load.state === 'ready' ? load.value : [];
  const allowed = (found.length > 0 ? ['', ...found] : []).filter(
    (one) => cloud?.access(likelyPath(collection, one)).edit ?? true,
  );
  const beside = asks && original ? folderOf(collection, original.path) : '';
  const wanted = chosen ?? beside;
  return {
    options: allowed.map((one) => ({ value: one, label: one || 'Top level' })),
    folder: allowed.length === 0 || allowed.includes(wanted) ? wanted : (allowed[0] ?? ''),
    choose,
  };
}

/**
 * The folder an entry is in, inside its collection ('' for the collection's
 * own). An `index` file's folder is the entry itself, so it's in the one above.
 */
function folderOf(collection: CollectionManifest, path: string): string {
  const base = collection.source.loader === 'glob' ? collection.source.base : '.';
  const inside = base === '.' ? path : path.slice(base.length + 1);
  const folder = parentPath(inside);
  return /(^|\/)index\.[^/]+$/.test(inside) ? parentPath(folder) : folder;
}

/** Every folder that holds an entry, and those above it. */
function foldersOf(collection: CollectionManifest, entries: readonly EntrySummary[]): string[] {
  const found = new Set<string>();
  for (const entry of entries) {
    let folder = folderOf(collection, entry.path);
    while (folder) {
      found.add(folder);
      folder = parentPath(folder);
    }
  }
  return [...found].sort((a, b) => a.localeCompare(b));
}

/** Where a new page will go in the tree: under its parent, named by title. */
function ParentNote({ collection, parent }: { collection: CollectionManifest; parent: string }) {
  const { api } = useStudio();
  const [load] = useLoad(() => api.pageTree(collection.name), `${collection.name}:${parent}`);
  const find = (nodes: PageTreeNode[]): PageTreeNode | undefined => {
    for (const node of nodes) {
      if (node.path === parent) return node;
      const found = find(node.children);
      if (found) return found;
    }
    return undefined;
  };
  const title = load.state === 'ready' ? find(load.value.nodes)?.title : undefined;
  return (
    <p className="text-content-muted">
      This page will go under “{title ?? parent}”. Its address comes from its title.
    </p>
  );
}

/** The title field, styled as the document's heading (spec §10.3). */
function TitleField({ field }: { field: FieldModel }) {
  const editor = useEditor();
  const values = useEntryValues();
  const path = [keyOf(field)];
  const value = getIn(values, path);
  return (
    <HeadingField
      id={fieldId(path, idScope(editor))}
      label={field.label}
      required={field.required}
      aside={<FieldPeople path={editor.entryPath} field={keyOf(field)} />}
      value={typeof value === 'string' ? value : ''}
      onChange={(next) => {
        editor.setValue(path, next === '' && !field.required ? undefined : next);
      }}
      errors={editor.issues.get(pathKey(path)) ?? []}
      disabled={editor.disabled || field.readOnly === true}
      placeholder={field.placeholder ?? 'Untitled'}
    />
  );
}

function titleOf(values: DataObject, title: FieldModel | undefined): string {
  if (!title) return '';
  const value = values[keyOf(title)];
  return typeof value === 'string' ? value.trim() : '';
}

/** The studio's address for an entry, which survives a reload on any host (hash routing). */
function editingLinkOf(collection: string, id: string): string {
  return new URL(hrefFor({ screen: 'edit', collection, id }), window.location.href).href;
}

/** A tree path's parent ('' for the top level). */
function parentPath(path: string): string {
  return path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
}

/**
 * Where a new entry will most likely be saved, so uploads can be referenced
 * relative to it before it exists: the collection's folder, or its file.
 */
function likelyPath(collection: CollectionManifest, parent?: string): string {
  const { source } = collection;
  if (source.loader === 'file') return source.path;
  if (source.loader === 'glob') {
    // A new page in a tree goes in its parent's folder (spec §6.15.2), which a folder grant can cover.
    const folder = [source.base === '.' ? '' : source.base, parent ?? ''].filter(Boolean).join('/');
    return `${folder ? `${folder}/` : ''}new-entry.${source.formats[0] ?? 'md'}`;
  }
  return 'new-entry.md';
}

/** The body's syntax: the file's own, or for a new entry the collection's first content format. */
function bodyFormat(doc: EntryDocument | null, collection: CollectionManifest): BodyFormat {
  if (doc && (doc.format === 'md' || doc.format === 'mdx' || doc.format === 'mdoc'))
    return doc.format;
  const formats = collection.source.loader === 'glob' ? collection.source.formats : [];
  const first = formats.find((f) => f === 'md' || f === 'markdown' || f === 'mdx' || f === 'mdoc');
  return first === 'mdx' ? 'mdx' : first === 'mdoc' ? 'mdoc' : 'md';
}

/** What a new entry's form leaves for the one that takes over at its address. */
type Handed = { typed?: Kept; notice?: Notice; cloudNotice?: CloudNotice };
let handed: ({ key: string } & Handed) | null = null;
const handedKey = (collection: string, id: string | null) => JSON.stringify([collection, id]);

function handOver(collection: string, id: string, what: Handed): void {
  handed = { key: handedKey(collection, id), ...what };
}

function takeHanded(collection: string, id: string | null): Handed | null {
  if (handed?.key !== handedKey(collection, id)) return null;
  const found = handed;
  handed = null;
  return found;
}

const KEPT_KEY = 'vesper.kept';

/** Unsaved changes, with what they began from (nothing, for a new entry). */
type Kept = FormState & { from?: StartedFrom };

/** Kept changes as they're stored: dates and the like don't survive JSON on their own. */
function encodeKept({ values, body, raw, from }: Kept): KeptChanges {
  const form = (state: FormState) => ({ ...state, values: encodeValue(state.values) });
  return {
    ...form({ values, body, raw }),
    ...(from ? { from: { version: from.version, saved: form(from.saved) } } : {}),
  };
}

function decodeKept({ values, body, raw, from }: KeptChanges): Kept {
  const form = (state: KeptChanges) => ({
    values: decodeData(state.values),
    body: state.body,
    raw: state.raw,
  });
  return {
    ...form({ values, body, raw }),
    ...(from ? { from: { version: from.version, saved: form(from.saved) } } : {}),
  };
}

/**
 * Kept changes put together with the entry, when someone else has changed it
 * since they began. Null when nobody has, and they go back as they were.
 */
function putBack(
  collection: CollectionManifest,
  entry: EntryDocument,
  kept: Kept,
): Reconciled | null {
  if (!kept.from || kept.from.version === entry.version) return null;
  return reconcile(collection.fields ?? [], kept.from.saved, kept, entry);
}

/** An input whose selection can be read and set: not an email, number or date. */
function isTextInput(element: Element): element is HTMLInputElement {
  return (
    element instanceof HTMLInputElement && ['text', 'search', 'url', 'tel'].includes(element.type)
  );
}

/** Keeps an entry's unsaved changes in this tab while the editor signs in again. */
function keep(collection: string, id: string | null, changes: Kept): void {
  try {
    sessionStorage.setItem(KEPT_KEY, JSON.stringify({ collection, id, ...encodeKept(changes) }));
  } catch {
    // Without sessionStorage they can't be kept; the notice still explains.
  }
}

/** The kept changes for this entry, if any, removed as they're taken. */
function takeKept(collection: string, id: string | null): Kept | null {
  try {
    const raw = sessionStorage.getItem(KEPT_KEY);
    if (!raw) return null;
    const found = JSON.parse(raw) as KeptChanges & { collection: string; id: string | null };
    if (found.collection !== collection || found.id !== id) return null;
    sessionStorage.removeItem(KEPT_KEY);
    return decodeKept(found);
  } catch {
    return null;
  }
}

/** Chooses the tab that holds a field going to be focused (editor/reveal.ts). */
export function TabsRevealing({
  onReveal,
  children,
}: {
  onReveal: (tab: string) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const reveal = (event: Event) => {
      const tab = (event.target as Element).closest('[data-tab]')?.getAttribute('data-tab');
      if (tab) onReveal(tab);
    };
    element.addEventListener(REVEAL_EVENT, reveal);
    return () => {
      element.removeEventListener(REVEAL_EVENT, reveal);
    };
  }, [onReveal]);
  return <div ref={ref}>{children}</div>;
}
