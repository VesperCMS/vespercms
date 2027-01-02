import {
  deepEqual,
  offersForms,
  type FormDocument,
  type FormManifest,
  type FormUse,
  type FormVersion,
} from '@vespercms/core';
import {
  answerRequired,
  fieldName,
  formControl,
  formFileData,
  formFileIssues,
  formLeaves,
  formOfFile,
  formTitle,
  kindLabel,
  readFormFile,
} from '@vespercms/core/forms';
import {
  Button,
  Dialog,
  ErrorSummary,
  Link,
  Menu,
  OptionalMark,
  Select,
  Tabs,
  TextArea,
  TextField,
  type MenuItem,
} from '@vespercms/ui';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../app/api.ts';
import { useStudio } from '../app/context.tsx';
import { deleteWords } from '../app/delete-words.ts';
import { entriesChanged } from '../app/entries-changed.ts';
import { formatRelative } from '../app/format.ts';
import { useLoad } from '../app/load.ts';
import { useMediaQuery } from '../app/media.ts';
import { usePane } from '../app/pane-context.ts';
import { isRefreshing } from '../app/refresh.ts';
import { hrefFor, navigate, parseRoute, setLeaveGuard, type Route } from '../app/router.ts';
import { BackTo, BarLead, BarStatus } from '../app/EditorBar.tsx';
import { Screen } from '../app/Screen.tsx';
import { keptChanges, keptKey, useEntryDraft, type KeptChanges } from '../cloud/editor.tsx';
import { HeadingField } from '../editor/HeadingField.tsx';
import { focusWhenShown } from '../editor/reveal.ts';
import { PREVIEW } from '../preview/store.ts';
import {
  CloudNotices,
  TabsRevealing,
  cloudStatus,
  type CloudNotice,
} from '../screens/EntryEditor.tsx';
import { StateWords, isNewInDraft } from '../screens/status.tsx';
import { useKeepsHistory } from '../history/available.ts';
import { FormVersionView } from '../history/FormVersionView.tsx';
import {
  BESIDE,
  openHistory,
  sameSubject,
  setNow,
  showVersion,
  useHistory,
} from '../history/store.ts';
import { restoredWords, returnedWords, versionDay } from '../history/words.ts';
import { FORMS, buildsForms } from './access.ts';
import { Emails } from './Emails.tsx';
import { MailWithMode, PreviewWithMode } from './FormPreview.tsx';
import {
  DEFAULT_BUTTON,
  DEFAULT_MESSAGE,
  fromFile,
  namesOf,
  newForm,
  published,
  settled,
  shownLabel,
  toFile,
  type Form,
} from './model.ts';
import { Inbox } from './Inbox.tsx';
import { inboxMenu, runInboxMenu, useSubmissions, waitingWords } from './inbox-list.ts';
import { useFormEmails, type FormEmailsState } from './use-emails.ts';
import { Questions, questionId, type QuestionIssues } from './Questions.tsx';
import { PAUSED_WORDS, Paused, useFormTools, type FormTools } from './tools.tsx';
import { setFormPreview, setFormTab, useFormTab, type FormPreviewState } from './store.ts';

/*
 * The form builder (DECISIONS.md, "The Forms screen"). It saves, drafts and
 * publishes as the entry editor does, with the same words and the same
 * cloud pieces, over a form's own file. A form in the site's code opens
 * read only.
 */

/** Opens a form, or starts a new one when `name` is null. */
export function FormEditor({ name }: { name: string | null }) {
  const builds = buildsForms(useStudio());
  // The panes forget which tab a form was on once it's closed.
  useEffect(
    () => () => {
      if (name !== null) setFormTab(name, null);
    },
    [name],
  );
  // Someone who handles forms and doesn't build them sees what people sent, and nothing else.
  if (!builds && name !== null) return <InboxOnly name={name} />;
  return <FormOf name={name} />;
}

function FormOf({ name }: { name: string | null }) {
  const { api, manifest } = useStudio();
  const inCode = manifest.forms.find((form) => form.name === name && form.fromFile !== true);
  const [load, reload] = useLoad<FormDocument | null>(
    () => (name === null || inCode ? Promise.resolve(null) : api.readForm(name)),
    name ?? '',
  );
  const [reloads, setReloads] = useState(0);
  const { snapshot } = useSubmissions();
  const counted = snapshot.forms?.find((form) => form.name === name);
  if (inCode) return <CodeForm form={inCode} />;
  if (load.state === 'loading') {
    return (
      <Screen title="Loading…">
        <p className="text-content-muted">Opening the form…</p>
      </Screen>
    );
  }
  // A form that's gone leaves what people sent with it, which someone still has to read or delete.
  if (load.state === 'failed' && name !== null && counted && counted.total > 0) {
    return (
      <InboxOnly
        name={name}
        note="This form was deleted, or its file needs a developer. What people sent is still here."
      />
    );
  }
  if (load.state === 'failed') {
    return (
      <Screen title="Couldn’t open this form">
        <p className="mb-4">
          {load.message} It may have been deleted, or its file may need a developer.
        </p>
        <BackLink />
      </Screen>
    );
  }
  if (name === null && manifest.site.formsFolder === undefined) {
    return (
      <Screen title="New form">
        <p className="mb-4">
          To make forms here, this site needs a newer version of Vesper. A developer can update it.
        </p>
        <BackLink />
      </Screen>
    );
  }
  return (
    <Builder
      // The version alone can be the same: put-back edits may be older than what's been read.
      key={`${load.value?.version ?? 'new'}:${String(reloads)}`}
      doc={load.value}
      onReload={() => {
        setReloads((n) => n + 1);
        reload();
      }}
    />
  );
}

function BackLink({ className }: { className?: string }) {
  return (
    <Link icon="back" href={hrefFor({ screen: 'forms' })} className={className ?? ''}>
      Forms
    </Link>
  );
}

type Notice =
  { kind: 'saved'; at: Date } | { kind: 'conflict' | 'error' | 'expired'; text: string } | null;

/** What was typed while a new form's first save ran, by the name it got, for the editor that opens it there. */
const handedOver = new Map<string, Form>();

const TITLE_ID = 'form-title';
const EMPTY_ISSUES: ReadonlyMap<string, QuestionIssues> = new Map();

function Builder({ doc, onReload }: { doc: FormDocument | null; onReload: () => void }) {
  const { api, cloud, account, manifest } = useStudio();
  const pane = usePane();
  const isNew = doc === null;
  const name = doc?.name ?? null;
  const path = doc?.path ?? '';
  const { draft, review } = useEntryDraft(path);
  /** In a draft that would create it: nobody has been asked its questions. */
  const unpublished = Boolean(cloud) && draft !== undefined && isNewInDraft([draft], path);

  // Its first publish: from then on people are asked these questions.
  const [wasUnpublished, setWasUnpublished] = useState(unpublished);
  const [opened] = useState<Form>(() => (doc ? fromFile(doc.file, unpublished) : newForm()));
  const [form, setForm] = useState(() => {
    const typed = name === null ? undefined : handedOver.get(name);
    if (!typed) return opened;
    return unpublished ? typed : settled(typed);
  });
  useEffect(() => {
    if (name !== null) handedOver.delete(name);
  }, [name]);
  const [saved, setSaved] = useState(() => formFileData(toFile(opened)));
  const [version, setVersion] = useState(doc?.version ?? null);
  const { store } = useSubmissions();
  const [tab, setTab] = useTab(name, store && !isNew && !unpublished ? 'submissions' : 'questions');
  const [exportProblem, setExportProblem] = useState<string | null>(null);
  const tools = useFormTools(name, form.title.trim() || 'this form');
  const emailing = tab === 'emails';
  const mail = useEmailsOf(name !== null && store && !unpublished ? name : null, emailing);
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [cloudNotice, setCloudNotice] = useState<CloudNotice>(null);
  /** Counts the saves refused for what's wrong with the form: the summary takes focus at each. */
  const [refusals, setRefusals] = useState(0);
  const [offline, setOffline] = useState(false);
  const [retries, setRetries] = useState(0);
  const [restored, setRestored] = useState(false);
  const [savedPulse, setSavedPulse] = useState(0);
  // Earlier versions (DECISIONS.md, "History comes from git in every mode").
  const keepsHistory = useKeepsHistory();
  const past = useHistory(
    (state) => name !== null && state.open?.collection === FORMS && state.open.id === name,
  );
  const shown = useHistory((state) => (past ? state.shown : null));
  const chosen = shown && 'file' in shown ? shown : null;
  const besideHistory = useMediaQuery(BESIDE) && pane !== null;
  const returned = useHistory((state) =>
    sameSubject(state.returned, { collection: FORMS, id: name ?? '' }) ? state.returned : null,
  );
  /** The version put into the builder, and what it took the place of, until it's published or undone. */
  const [comeBack, setComeBack] = useState<{
    day: string;
    before: Form;
    replaced: boolean;
  } | null>(null);
  const restoredNote = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (returned === null) return;
    const timer = setTimeout(() => restoredNote.current?.focus({ preventScroll: true }), 0);
    return () => {
      clearTimeout(timer);
    };
  }, [returned]);
  const [confirming, setConfirming] = useState<'delete' | 'discard' | 'discard-draft' | null>(null);

  if (wasUnpublished !== unpublished) {
    setWasUnpublished(unpublished);
    if (!unpublished) setForm(published);
  }

  const { save: saveMail } = mail.state;
  const mailDirty = mail.dirtyRef;
  const file = useMemo(() => toFile(form), [form]);
  const dirty = useMemo(() => !deepEqual(formFileData(file), saved), [file, saved]);
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  const wrong = useMemo(() => formFileIssues(file), [file]);
  // A new form isn't scolded as it's written: problems show once a save was refused.
  const issues = useMemo(() => (refusals > 0 ? wrong : []), [refusals, wrong]);
  const questionIssues = useMemo(() => {
    if (issues.length === 0) return EMPTY_ISSUES;
    const map = new Map<string, QuestionIssues>();
    for (const { path: at, message } of issues) {
      const question = at[0] === 'questions' ? form.questions[Number(at[1])] : undefined;
      if (!question) continue;
      const part =
        at[2] === 'choices' || at[2] === 'check' || at[2] === 'upload'
          ? at[2]
          : at[2] === 'showWhen'
            ? 'when'
            : 'label';
      map.set(question.key, { [part]: message, ...map.get(question.key) });
    }
    return map;
  }, [issues, form.questions]);
  // The form as it is now, for a save that waited for another, and for what a new form hands over.
  const latest = useRef({ form, file, wrong, version });
  useLayoutEffect(() => {
    latest.current = { form, file, wrong, version };
  }, [form, file, wrong, version]);
  const underWay = useRef<Promise<string | null> | null>(null);
  const movedTo = useRef<string | null>(null);
  const savedFile = useRef<ReturnType<typeof formFileData> | null>(null);
  useEffect(
    () => () => {
      const { form: typed, file: now } = latest.current;
      if (movedTo.current !== null && !deepEqual(formFileData(now), savedFile.current))
        handedOver.set(movedTo.current, typed);
    },
    [],
  );
  const titleIssue = issues.find((issue) => issue.path[0] === 'title')?.message;
  const questionsIssue = issues.find(
    (issue) => issue.path[0] === 'questions' && issue.path.length === 1,
  )?.message;
  const title = form.title.trim() || (isNew ? 'New form' : 'Untitled form');

  // Where unsaved changes are kept on this device (spec §6.9).
  const keptAt = cloud ? keptKey(cloud.client.settings.project, FORMS, name) : null;

  /** One save, of the form as it is now. */
  const saveNow = useCallback(
    async (auto: boolean): Promise<string | null> => {
      const { file, wrong, version } = latest.current;
      if (wrong.length > 0) {
        if (!auto) setRefusals((n) => n + 1);
        return null;
      }
      setSaving(true);
      if (!auto) setNotice(null);
      try {
        const result = await api.saveForm({ name, version, file });
        setOffline(false);
        if (result.ok) {
          setSaved(formFileData(file));
          setVersion(result.version);
          savedFile.current = formFileData(file);
          latest.current = { ...latest.current, version: result.version };
          if (!cloud) setComeBack(null);
          // What was typed while it saved is still unsaved.
          dirtyRef.current = !deepEqual(formFileData(latest.current.file), savedFile.current);
          setRefusals(0);
          setRetries(0);
          setNotice({ kind: 'saved', at: new Date() });
          // Saved by hand, its questions are written: their names stay from here on.
          if (!auto) setForm((now) => settled(now));
          if (!auto) setSavedPulse((n) => n + 1);
          entriesChanged(FORMS);
          if (isNew) {
            if (keptAt) void keptChanges().delete(keptAt);
            movedTo.current = result.name;
            dirtyRef.current = false;
            navigate({ screen: 'form', name: result.name }, { replace: true });
          }
          return result.path;
        }
        if (result.reason === 'invalid') setRefusals((n) => n + 1);
        else setNotice({ kind: result.reason, text: result.message });
        return null;
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error);
        if (cloud && error instanceof ApiError && error.status === 0) {
          setOffline(true);
          setRetries((n) => n + 1);
          if (!auto) setNotice({ kind: 'error', text });
        } else if (error instanceof ApiError && error.status === 401 && account) {
          setNotice({ kind: 'expired', text });
        } else setNotice({ kind: 'error', text });
        return null;
      } finally {
        setSaving(false);
      }
    },
    [api, account, cloud, name, isNew, keptAt],
  );
  /**
   * Saves the form and returns its file, or null if it wasn't. `auto` is the
   * cloud's save a moment after typing stops. One pressed while another runs
   * waits for it, then saves what that one missed.
   */
  const save = useCallback(
    async (auto = false): Promise<string | null> => {
      while (underWay.current) {
        if (auto) return null;
        const at = await underWay.current;
        if (at !== null && !dirtyRef.current) return at;
      }
      const run = saveNow(auto);
      underWay.current = run;
      try {
        return await run;
      } finally {
        underWay.current = null;
      }
    },
    [saveNow],
  );

  // Ctrl+S / ⌘S saves; unsaved changes are protected from navigation and reloads.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (emailing) void saveMail();
        else void save();
      }
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if ((dirtyRef.current || mailDirty.current) && !isRefreshing()) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [save, saveMail, emailing, mailDirty]);
  // Beside the list, a submission opens and closes with the form still here, unsaved changes and all.
  const stays = pane !== null;
  /** Keeps what's unsaved on this device at once, for a refresh. Made anew with each drawing. */
  const keepNow = useRef<() => Promise<boolean>>(() => Promise.resolve(false));
  useEffect(
    () =>
      setLeaveGuard(
        (next) =>
          (dirtyRef.current || mailDirty.current) &&
          !(stays && next !== undefined && formOf(next) === name),
        () => keepNow.current(),
      ),
    [stays, name, mailDirty],
  );

  // The cloud: a draft saves itself a moment after typing stops, once the form has
  // its first save by hand, since its name comes from its title (as a new entry's does).
  const blocked = wrong.length > 0;
  const stuck = notice?.kind === 'conflict' || notice?.kind === 'expired';
  useEffect(() => {
    if (!cloud || isNew || !dirty || saving || blocked || stuck) return;
    const wait = offline ? Math.min(60_000, 5_000 * 2 ** Math.max(0, retries - 1)) : 1_000;
    const timer = setTimeout(() => void save(true), wait);
    return () => {
      clearTimeout(timer);
    };
  }, [cloud, isNew, dirty, saving, blocked, stuck, save, offline, retries]);

  // Unsaved changes are kept on this device as they're typed, and put back if the page
  // reloads or the sign-in ends before they reach the cloud (spec §6.9).
  const [keptChecked, setKeptChecked] = useState(false);
  useEffect(() => {
    if (!keptAt || !keptChecked) return;
    if (!dirty) {
      void keptChanges().delete(keptAt);
      return;
    }
    const timer = setTimeout(() => {
      void keptChanges().put(keptAt, keptForm(form, saved, version));
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [keptAt, keptChecked, dirty, form, saved, version]);
  useEffect(() => {
    keepNow.current = async () => {
      // The Emails tab's changes are kept nowhere.
      if (!keptAt || !keptChecked || mailDirty.current) return false;
      await keptChanges().put(keptAt, keptForm(form, saved, version));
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
        if (found) {
          setForm(found.values as Form);
          // Someone may have saved the form since: a save then says so, rather than replacing theirs.
          if (found.from) setVersion(found.from.version);
          setRestored(true);
        }
        setKeptChecked(true);
      });
    return () => {
      live = false;
    };
  }, [keptAt]);

  const publish = async () => {
    if (!cloud || publishing) return;
    setCloudNotice(null);
    let at = doc?.path ?? null;
    // What the form shows, when there's nothing here to save: a save is checked by the cloud.
    let shown = version;
    if (dirtyRef.current || isNew) {
      at = await save();
      if (at === null) return;
      shown = null;
    }
    setPublishing(true);
    try {
      await cloud.drafts.refresh();
      const waiting = at === null ? undefined : cloud.drafts.draftOf(at);
      if (!waiting || at === null) {
        setCloudNotice({ kind: 'nothing', text: 'There’s nothing new to publish.' });
        return;
      }
      const drafted = waiting.files.find((f) => f.path === at);
      if (shown !== null && !(drafted?.op === 'put' && drafted.version === shown)) {
        setCloudNotice({
          kind: 'refused',
          text: `${waiting.updatedBy.name} changed this form since you opened it. Reload to see it, then publish.`,
        });
        return;
      }
      const result = await cloud.drafts.publish([waiting.id]);
      if (result.ok) {
        setCloudNotice({ kind: 'published', commit: result.commit });
        setComeBack(null);
        entriesChanged(FORMS);
      } else if (result.reason === 'conflict') {
        const conflict = result.conflicts.find((c) => c.path === at) ?? result.conflicts[0];
        setCloudNotice({
          kind: 'conflict',
          path: conflict?.path ?? at,
          published: conflict?.actual ?? null,
        });
      } else setCloudNotice({ kind: 'refused', text: result.message });
    } catch (error) {
      setCloudNotice({
        kind: 'refused',
        text: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setPublishing(false);
    }
  };
  const forget = () => {
    dirtyRef.current = false;
    if (keptAt) void keptChanges().delete(keptAt);
  };
  const discardChanges = () => {
    setConfirming(null);
    setComeBack(null);
    forget();
    if (isNew) {
      navigate({ screen: 'forms' }, { replace: true });
      return;
    }
    setForm(fromFile(readFormFile(saved), unpublished));
    setOpen(null);
    setNotice(null);
    setRefusals(0);
  };
  /** An earlier version goes into the builder, as changes to be read over and published. */
  const restoreVersion = (from: FormVersion) => {
    setComeBack({
      day: versionDay(from.at),
      before: form,
      replaced: dirty || draft !== undefined,
    });
    // A question that's in both is the same one, so what's open and what answers are stored under stay with it.
    setForm(fromFile(from.file));
    setOpen(null);
    setTab('questions');
    showVersion(null);
    setTimeout(() => restoredNote.current?.focus({ preventScroll: true }), 0);
  };
  const undoRestore = () => {
    if (!comeBack) return;
    setForm(comeBack.before);
    setComeBack(null);
    focusWhenShown(TITLE_ID);
  };
  const live = Boolean(cloud) && !unpublished;
  const waiting = cloud ? ((draft ?? dirty) ? 'Draft' : null) : dirty ? 'Unsaved changes' : null;
  useEffect(() => {
    if (!past || name === null) return;
    setNow({
      collection: FORMS,
      id: name,
      title,
      unpublished: waiting === null ? null : { word: waiting, rest: 'Not published yet' },
      live,
      version,
      saved: readFormFile(saved),
    });
  }, [past, name, title, waiting, live, version, saved]);
  const discardDraft = async () => {
    setConfirming(null);
    if (!cloud || !draft) return;
    try {
      await cloud.drafts.discard(draft.id);
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : String(error) });
      return;
    }
    forget();
    entriesChanged(FORMS);
    // One that was never published is gone with its draft.
    if (unpublished) navigate({ screen: 'forms' }, { replace: true });
    else onReload();
  };
  const [usedBy, setUsedBy] = useState<FormUse[]>(doc?.usedBy ?? []);
  const deleteForm = async () => {
    if (!doc || version === null) return;
    try {
      const result = await api.deleteForm(doc.name, version);
      if (result.ok) {
        setConfirming(null);
        forget();
        entriesChanged(FORMS);
        navigate({ screen: 'forms' }, { replace: true });
      } else if (result.reason === 'used') setUsedBy(result.usedBy);
      else {
        setConfirming(null);
        setNotice({ kind: result.reason, text: result.message });
      }
    } catch (error) {
      setConfirming(null);
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : String(error) });
    }
  };

  // The preview: beside the form where there's room, otherwise a tab of its own.
  const names = useMemo(() => namesOf(form), [form]);
  const beside = useMediaQuery(PREVIEW) && pane !== null;
  const choose = useCallback(
    (name: string) => {
      const key = [...names].find(([, one]) => one === name)?.[0];
      if (key === undefined) return;
      setTab('questions');
      setOpen(key);
      focusWhenShown(questionId(key, 'label'));
    },
    [names, setTab],
  );
  const { read, draft: mailDraft } = mail.state;
  const preview = useMemo<FormPreviewState>(
    () => ({
      form: formOfFile(doc?.name ?? 'new-form', {
        ...file,
        questions: file.questions.map((question, index) => ({
          ...question,
          label: form.questions[index] ? shownLabel(form.questions[index]) : question.label,
        })),
      }),
      sent: tab === 'details',
      open: open === null ? null : (names.get(open) ?? null),
      onChoose: choose,
      ...(tab === 'emails' ? { mail: { read, draft: mailDraft } } : {}),
    }),
    [doc?.name, file, form.questions, tab, open, names, choose, read, mailDraft],
  );
  usePreviewOf(preview);
  const shownTab = beside && tab === 'preview' ? 'questions' : tab;
  const inbox = shownTab === 'submissions';

  const emails = form.questions.filter((one) => one.kind === 'email');
  const editable = !review;
  const menuItems: MenuItem[] = inbox
    ? unpublished
      ? []
      : inboxMenu(true, tools.paused)
    : [
        ...(dirty
          ? [
              {
                id: 'discard',
                label: 'Discard changes…',
                icon: 'discard-changes' as const,
                isDanger: true,
              },
            ]
          : []),
        ...(cloud && draft
          ? [
              {
                id: 'discard-draft',
                label: 'Discard draft…',
                icon: 'delete' as const,
                isDanger: true,
              },
            ]
          : []),
        ...(keepsHistory && name !== null && !past
          ? [{ id: 'history', label: 'History', icon: 'history' as const }]
          : []),
        ...(!isNew
          ? [{ id: 'delete', label: 'Delete…', icon: 'delete' as const, isDanger: true }]
          : []),
      ];
  const status = cloud
    ? cloudStatus({
        saving,
        publishing,
        offline,
        dirty,
        clash: false,
        draftBlocked: blocked,
        isNew,
        draft,
        reviewState: review?.state,
        published: cloudNotice?.kind === 'published',
      })
    : saving
      ? 'Saving…'
      : dirty && !isNew
        ? 'Unsaved changes'
        : notice?.kind === 'saved'
          ? `Saved ${formatRelative(notice.at.toISOString())}`
          : isNew
            ? 'Not saved yet'
            : '';
  const state =
    cloud && !isNew
      ? unpublished
        ? ({ tone: 'neutral', word: 'Draft', rest: '' } as const)
        : ({ tone: 'live', word: 'Live', rest: '' } as const)
      : null;

  const bar = (
    <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
      <BarLead
        lead={
          pane ? (
            <span className="truncate font-semibold text-content">{title}</span>
          ) : (
            <BackTo href={hrefFor({ screen: 'forms' })}>Forms</BackTo>
          )
        }
        status={
          emailing ? (
            <EmailsStatus state={mail.state} />
          ) : inbox && !dirty ? (
            <Waiting name={name} />
          ) : (
            <BarStatus busy={saving || publishing}>
              <StateWords state={state} />
              {state ? ' · ' : ''}
              <span>{status || 'No changes'}</span>
            </BarStatus>
          )
        }
      />
      <div className="flex shrink-0 items-center gap-2">
        {emailing && <SaveEmails state={mail.state} />}
        {!cloud && (
          <Button
            variant="primary"
            onPress={() => void save()}
            isPending={saving}
            pulse={savedPulse}
          >
            Save
          </Button>
        )}
        {cloud && isNew && (
          <Button onPress={() => void save()} isPending={saving}>
            Save draft
          </Button>
        )}
        {cloud && editable && !inbox && !emailing && (dirty || isNew || draft) && (
          <Button
            variant="primary"
            onPress={() => void publish()}
            isPending={publishing}
            pulse={savedPulse}
          >
            Publish
          </Button>
        )}
        {menuItems.length > 0 && (
          <span data-builder-actions="" className="contents">
            <Menu
              label={`More actions for ${title}`}
              items={menuItems}
              onAction={(action) => {
                if (action === 'history' && name !== null) {
                  openHistory({ collection: FORMS, id: name });
                  return;
                }
                if (tools.run(action)) return;
                if (
                  store &&
                  cloud &&
                  name !== null &&
                  runInboxMenu(action, {
                    store,
                    form: name,
                    title,
                    onProblem: setExportProblem,
                  })
                )
                  return;
                setConfirming(action as 'delete' | 'discard' | 'discard-draft');
              }}
            />
          </span>
        )}
      </div>
    </div>
  );

  const errors = issues.map((issue) => {
    const [part, index, field] = issue.path;
    const question = part === 'questions' ? form.questions[Number(index)] : undefined;
    if (part === 'title') return { fieldId: TITLE_ID, message: `Form name: ${issue.message}` };
    if (!question) return { fieldId: 'add-question', message: `Questions: ${issue.message}` };
    return {
      fieldId:
        field === 'choices'
          ? `${questionId(question.key, 'choices')}-add`
          : field === 'check'
            ? `${questionId(question.key, 'check')}-first`
            : field === 'upload'
              ? `${questionId(question.key, 'upload')}-first`
              : field === 'showWhen'
                ? `${questionId(question.key, 'when')}-first`
                : questionId(question.key, 'label'),
      message: `${shownLabel(question)}: ${issue.message}`,
    };
  });

  const tabs = [
    ...(store && name !== null
      ? [
          {
            id: 'submissions',
            label: 'Submissions',
            // Read only while it shows: each reading of the list is on the site's record.
            children: !inbox ? null : unpublished ? (
              <p className="text-content-muted">
                Submissions show here once the form is published and on a page.
              </p>
            ) : (
              <>
                <Paused tools={tools} />
                <Inbox form={name} current={openIn()} problem={exportProblem} />
              </>
            ),
          },
        ]
      : []),
    {
      id: 'questions',
      label: 'Questions',
      children: (
        <>
          <Questions
            questions={form.questions}
            issues={questionIssues}
            features={manifest.site.formFeatures ?? []}
            open={open}
            onOpen={setOpen}
            onChange={(questions) => {
              setForm((now) => ({ ...now, questions }));
            }}
            onNamed={(key) => {
              setForm((now) => settled(now, key));
            }}
          />
          {questionsIssue && <p className="text-small text-danger">{questionsIssue}</p>}
        </>
      ),
    },
    ...(store && cloud && name !== null
      ? [
          {
            id: 'emails',
            label: 'Emails',
            children: unpublished ? (
              <p className="text-content-muted">Emails are set here once the form is published.</p>
            ) : (
              <EmailsPart state={mail.state} beside={beside} />
            ),
          },
        ]
      : []),
    {
      id: 'details',
      label: 'Details',
      children: (
        <>
          <TextArea
            label={
              <>
                Message after sending
                <OptionalMark />
              </>
            }
            description="What people see once their answers have gone."
            placeholder={DEFAULT_MESSAGE}
            rows={3}
            value={form.successMessage}
            onChange={(successMessage) => {
              setForm((now) => ({ ...now, successMessage }));
            }}
          />
          <TextField
            label={
              <>
                Button text
                <OptionalMark />
              </>
            }
            placeholder={DEFAULT_BUTTON}
            value={form.submitLabel}
            onChange={(submitLabel) => {
              setForm((now) => ({ ...now, submitLabel }));
            }}
            className="max-w-xs"
          />
          {!cloud && (
            <Select
              label="Confirmation email"
              description={
                emails.length === 0
                  ? 'To send one, add an “Email address” question first.'
                  : 'Its words are set in the hosted studio, on the form’s Emails tab.'
              }
              options={[
                ...emails.map((one) => ({
                  value: one.key,
                  label: `Send to the answer to “${shownLabel(one)}”`,
                })),
                { value: 'none', label: 'Don’t send one' },
              ]}
              value={emails.some((one) => one.key === form.confirm) ? form.confirm : 'none'}
              onChange={(value) => {
                setForm((now) => ({ ...now, confirm: value === 'none' ? null : value }));
              }}
            />
          )}
          {cloud && (
            <section className="flex flex-col items-start gap-2 border-t border-border pt-6">
              <h2 className="m-0 text-heading-3 text-content">Who sees what people send</h2>
              <p className="text-content-muted">
                Who sees submissions and how long they’re kept don’t need a publish. They change at
                once.
              </p>
              <Link href={hrefFor({ screen: 'people' })}>Who sees submissions</Link>
              {name !== null && !unpublished && (
                <Button
                  onPress={() => {
                    tools.run('storage');
                  }}
                >
                  Storage and spam…
                </Button>
              )}
            </section>
          )}
          <OnPages usedBy={usedBy} name={doc?.name ?? null} />
        </>
      ),
    },
    ...(beside
      ? []
      : [{ id: 'preview', label: 'Preview', children: <PreviewWithMode state={preview} /> }]),
  ];

  if (chosen && name !== null)
    return (
      <FormVersionView
        name={name}
        version={chosen}
        title={title}
        now={file}
        beside={besideHistory}
        onRestore={
          editable && !stuck
            ? () => {
                restoreVersion(chosen);
              }
            : undefined
        }
      />
    );
  return (
    <Screen title={title} hideTitle bar={bar} column>
      <div className="mx-auto flex max-w-editor flex-col gap-6">
        {returned && !comeBack && (!cloud || draft) && (
          <p
            ref={restoredNote}
            tabIndex={-1}
            className="m-0 rounded-md bg-accent-subtle px-4 py-3 outline-none"
          >
            {returnedWords('form', returned.day, { cloud: Boolean(cloud), publishes: false })}
          </p>
        )}
        {comeBack && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-accent-subtle px-4 py-2">
            <p
              ref={restoredNote}
              tabIndex={-1}
              className="m-0 min-w-0 flex-1 basis-64 outline-none"
            >
              {restoredWords(comeBack, { cloud: Boolean(cloud), publishes: false })}
            </p>
            <Button variant="quiet" className="-mx-3" onPress={undoRestore}>
              Undo
            </Button>
          </div>
        )}
        {notice?.kind === 'conflict' && (
          <div role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
            <p className="mb-3">{notice.text}</p>
            <Button
              onPress={() => {
                forget();
                onReload();
              }}
            >
              Reload this form
            </Button>
          </div>
        )}
        {notice?.kind === 'error' && (
          <p role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
            Nothing was saved. {notice.text}
          </p>
        )}
        {notice?.kind === 'expired' && account && (
          <div role="alert" className="rounded-md border border-danger bg-surface-raised p-4">
            <p className="mb-3">{notice.text} Your changes are kept.</p>
            <Button
              onPress={() => {
                dirtyRef.current = false;
                account.signInAgain();
              }}
            >
              Sign in again
            </Button>
          </div>
        )}
        {cloud && (
          <CloudNotices
            what="form"
            notice={cloudNotice}
            restored={restored && dirty}
            offline={offline}
            canEdit
            review={review}
            draft={draft}
            onKeep={async () => {
              if (!draft || cloudNotice?.kind !== 'conflict') return;
              await cloud.drafts.keepMine(draft.id, [cloudNotice.path]);
              setCloudNotice({
                kind: 'kept',
                text: 'Your draft is kept, now based on the published version. Publish it when you’re ready.',
              });
            }}
            onDiscard={() => void discardDraft()}
          />
        )}
        <ErrorSummary
          title="The form wasn’t saved"
          errors={errors}
          focusKey={refusals}
          onGo={(id) => {
            focusWhenShown(id);
          }}
        />
        {inbox ? (
          <p className="py-1 text-title text-content">{title}</p>
        ) : (
          <HeadingField
            id={TITLE_ID}
            label="Form name"
            required
            value={form.title}
            onChange={(next) => {
              setForm((now) => ({ ...now, title: next }));
            }}
            errors={titleIssue ? [titleIssue] : []}
            placeholder={isNew ? 'New form' : 'Untitled form'}
          />
        )}
        <TabsRevealing onReveal={setTab}>
          <Tabs
            label="Parts of the form"
            tabs={tabs}
            selected={shownTab}
            onSelectedChange={setTab}
          />
        </TabsRevealing>
      </div>

      {tools.dialogs}
      <Dialog
        title={usedBy.length > 0 ? `“${title}” is still on a page` : `Delete “${title}”?`}
        role="alertdialog"
        isOpen={confirming === 'delete'}
        onOpenChange={(isOpen) => {
          if (!isOpen) setConfirming(null);
        }}
      >
        {usedBy.length > 0 ? (
          <>
            <p className="mb-3">
              The site couldn’t be built without it. Take it off these pages first, then delete it.
            </p>
            <UseList usedBy={usedBy} />
            <div className="mt-6 flex justify-end">
              <Button
                onPress={() => {
                  setConfirming(null);
                }}
              >
                Close
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-6">
              {cloud
                ? 'This deletes the form in a draft. It leaves the site when the draft is published, and people can’t send it any more. What they’ve sent stays in Forms until you delete it. If a developer put it on a page in the site’s code, ask them to take it off first.'
                : `${deleteWords({ api, cloud }, 'the form’s file', keepsHistory)} If a page in the site’s code shows it, take it off that page too.`}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button
                onPress={() => {
                  setConfirming(null);
                }}
              >
                Cancel
              </Button>
              <Button variant="danger" onPress={() => void deleteForm()}>
                Delete
              </Button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog
        title={confirming === 'discard-draft' ? 'Discard this draft?' : 'Discard your changes?'}
        role="alertdialog"
        isOpen={confirming === 'discard' || confirming === 'discard-draft'}
        onOpenChange={(isOpen) => {
          if (!isOpen) setConfirming(null);
        }}
      >
        <p className="mb-6">
          {confirming === 'discard-draft'
            ? unpublished
              ? 'This form was never published, so it’s thrown away with its draft.'
              : 'The changes that haven’t been published are thrown away, and the form goes back to the published version.'
            : isNew
              ? 'The new form is thrown away, and nothing is saved.'
              : 'The changes since it was last saved are thrown away.'}
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              setConfirming(null);
            }}
          >
            Keep editing
          </Button>
          <Button
            variant="danger"
            onPress={() => {
              if (confirming === 'discard-draft') void discardDraft();
              else discardChanges();
            }}
          >
            {confirming === 'discard-draft' ? 'Discard draft' : 'Discard changes'}
          </Button>
        </div>
      </Dialog>
    </Screen>
  );
}

/** Shares what the preview beside the form draws, while the form is open. */
function usePreviewOf(state: FormPreviewState) {
  useEffect(() => {
    setFormPreview(state);
  }, [state]);
  useEffect(
    () => () => {
      setFormPreview(null);
    },
    [],
  );
}

function UseList({ usedBy }: { usedBy: readonly FormUse[] }) {
  const { collection } = useStudio();
  return (
    <ul className="flex flex-col gap-2">
      {usedBy.map((use) => (
        <li key={`${use.collection}:${use.id}`}>
          <Link href={hrefFor({ screen: 'edit', collection: use.collection, id: use.id })}>
            {use.title}
          </Link>{' '}
          <span className="text-small text-content-muted">
            {collection(use.collection)?.label ?? use.collection}
          </span>
        </li>
      ))}
    </ul>
  );
}

function OnPages({ usedBy, name }: { usedBy: readonly FormUse[]; name: string | null }) {
  const { manifest } = useStudio();
  const inSite = manifest.forms.some((form) => form.name === name);
  return (
    <section className="flex flex-col items-start gap-2 border-t border-border pt-6">
      <h2 className="m-0 text-heading-3 text-content">On these pages</h2>
      {usedBy.length > 0 ? (
        <UseList usedBy={usedBy} />
      ) : (
        <p className="text-content-muted">
          {!offersForms(manifest)
            ? 'This site has nowhere to choose a form yet. A developer can add one, or put the form on a page in the site’s code.'
            : inSite
              ? 'Not on a page yet. In a page, choose Insert, then Form.'
              : 'Not on a page yet. Once it’s published and the site has been rebuilt, you can choose Insert, then Form, in a page.'}
        </p>
      )}
      {usedBy.length > 0 && (
        <p className="text-small text-content-muted">
          Pages in the site’s code that show it aren’t listed.
        </p>
      )}
    </section>
  );
}

/** The form a route is about, if it's about one. */
function formOf(route: Route): string | null {
  return route.screen === 'form' ? route.name : route.screen === 'submission' ? route.form : null;
}

/** The submission open beside the form. The shell draws the form again as that changes. */
function openIn(): string | null {
  const route = parseRoute(window.location.hash);
  return route.screen === 'submission' ? route.id : null;
}

/**
 * The form's tab, shared with the panes beside it. `first` is only where it
 * opens: a form published while its questions are open stays on them.
 */
function useTab(name: string | null, first: string): [string, (tab: string) => void] {
  const [own, setOwn] = useState(first);
  const shared = useFormTab(name);
  const tab = shared ?? own;
  const set = useCallback(
    (next: string) => {
      setOwn(next);
      if (name !== null) setFormTab(name, next);
    },
    [name],
  );
  useLayoutEffect(() => {
    if (name !== null && shared === undefined) setFormTab(name, own);
  }, [name, shared, own]);
  return [tab, set];
}

/** Beneath the form's name: how many of its submissions are still to handle. */
function Waiting({ name }: { name: string | null }) {
  const { snapshot } = useSubmissions();
  return (
    <BarStatus live={false}>
      {waitingWords(snapshot.forms?.find((form) => form.name === name))}
    </BarStatus>
  );
}

/** What people sent with a form, for someone who handles it and doesn't build it, or once it's gone. */
function InboxOnly({ name, note = null }: { name: string; note?: string | null }) {
  const { manifest } = useStudio();
  const { store, snapshot } = useSubmissions();
  const pane = usePane();
  const [problem, setProblem] = useState<string | null>(null);
  const inSite = manifest.forms.find((form) => form.name === name);
  const counted = snapshot.forms?.find((form) => form.name === name);
  const title = counted?.title ?? (inSite ? formTitle(inSite) : 'Form');
  const gone = counted?.removed
    ? 'The site no longer has this form. What people sent stays here until it’s deleted.'
    : note;
  const bar = <InboxBar name={name} title={title} tools={null} onProblem={setProblem} />;
  return (
    <Screen title={title} hideTitle={pane !== null} bar={bar} column>
      <div className="mx-auto flex max-w-editor flex-col gap-6">
        {gone && <p className="m-0 text-content-muted">{gone}</p>}
        {!counted?.removed && counted?.paused && (
          <p className="m-0 text-content-muted">{PAUSED_WORDS}</p>
        )}
        {store && <Inbox form={name} current={openIn()} problem={problem} />}
      </div>
    </Screen>
  );
}

/** A form's emails, read once their tab has been opened and kept while the form is. */
function useEmailsOf(name: string | null, open: boolean) {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  const state = useFormEmails(opened ? name : null);
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = state.dirty;
  }, [state.dirty]);
  return { state, dirtyRef };
}

function EmailsPart({ state, beside }: { state: FormEmailsState; beside: boolean }) {
  return (
    <div className="flex flex-col gap-8">
      <Emails state={state} keysHref={hrefFor({ screen: 'setting', name: 'email' })} />
      {!beside && state.draft && <MailWithMode mail={state} />}
    </div>
  );
}

function SaveEmails({ state }: { state: FormEmailsState }) {
  if (!state.draft || (!state.dirty && !state.saving)) return null;
  return (
    <Button variant="primary" onPress={() => void state.save()} isPending={state.saving}>
      Save
    </Button>
  );
}

function EmailsStatus({ state }: { state: FormEmailsState }) {
  const { saving, dirty, savedAt } = state;
  return (
    <BarStatus busy={saving}>
      {saving
        ? 'Saving…'
        : dirty
          ? 'Unsaved changes'
          : savedAt
            ? `Saved ${formatRelative(savedAt.toISOString())}`
            : 'No changes'}
    </BarStatus>
  );
}

/** The bar of a form with nothing in it to save but its emails. */
function InboxBar({
  name,
  title,
  tools,
  emails,
  onProblem,
}: {
  name: string;
  title: string;
  /** What a site's admins can do with the form, or null for anyone else. */
  tools: FormTools | null;
  /** While its Emails tab shows. */
  emails?: FormEmailsState | undefined;
  onProblem: (message: string) => void;
}) {
  const { store } = useSubmissions();
  const pane = usePane();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
      <BarLead
        lead={
          pane ? (
            <span className="truncate font-semibold text-content">{title}</span>
          ) : (
            <BackTo href={hrefFor({ screen: 'forms' })}>Forms</BackTo>
          )
        }
        status={emails ? <EmailsStatus state={emails} /> : <Waiting name={name} />}
      />
      {emails && <SaveEmails state={emails} />}
      <Menu
        label={`More actions for ${title}`}
        items={inboxMenu(tools !== null, tools?.paused)}
        onAction={(action) => {
          if (tools?.run(action)) return;
          if (store) runInboxMenu(action, { store, form: name, title, onProblem });
        }}
      />
    </div>
  );
}

/** A form in the site's code: what it asks, read only. */
function CodeForm({ form }: { form: FormManifest }) {
  const pane = usePane();
  const beside = useMediaQuery(PREVIEW) && pane !== null;
  const title = formTitle(form);
  const { cloud } = useStudio();
  const { store } = useSubmissions();
  const [tab, setTab] = useTab(form.name, store ? 'submissions' : 'questions');
  const emailing = tab === 'emails';
  const mail = useEmailsOf(store ? form.name : null, emailing);
  const { read, draft, save } = mail.state;
  const mailDirty = mail.dirtyRef;
  const preview = useMemo<FormPreviewState>(
    () => ({ form, sent: false, open: null, ...(emailing ? { mail: { read, draft } } : {}) }),
    [form, emailing, read, draft],
  );
  usePreviewOf(preview);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!emailing || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      void save();
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (mailDirty.current && !isRefreshing()) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [emailing, save, mailDirty]);
  useEffect(
    () =>
      setLeaveGuard(
        (next) =>
          mailDirty.current && !(pane !== null && next !== undefined && formOf(next) === form.name),
      ),
    [mailDirty, pane, form.name],
  );
  const [problem, setProblem] = useState<string | null>(null);
  const tools = useFormTools(store ? form.name : null, title);
  const questions = (
    <>
      <p className="text-content-muted">
        A developer wrote this form in the site’s code, so its questions can’t be changed here. You
        can still add it to pages and see what people send.
      </p>
      <ol className="flex flex-col gap-2">
        {formLeaves(form.fields).map((leaf) => (
          <li
            key={fieldName(leaf)}
            className="rounded-md border border-border bg-surface-raised px-4 py-2"
          >
            <span className="block font-semibold">{leaf.label}</span>
            <span className="block text-small text-content-muted">
              {kindLabel(formControl(leaf))}
              {leaf.kind !== 'boolean' && !answerRequired(leaf) && ' · optional'}
            </span>
          </li>
        ))}
      </ol>
      {!beside && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-heading-3 text-content">Preview</h2>
          <PreviewWithMode state={preview} />
        </section>
      )}
    </>
  );
  if (!store || !cloud) {
    return (
      <Screen title={title} column>
        <div className="mx-auto flex max-w-editor flex-col gap-6">
          {!pane && <BackLink className="self-start text-small" />}
          {questions}
        </div>
      </Screen>
    );
  }
  return (
    <Screen
      title={title}
      hideTitle={pane !== null}
      column
      bar={
        <InboxBar
          name={form.name}
          title={title}
          tools={tools}
          emails={emailing ? mail.state : undefined}
          onProblem={setProblem}
        />
      }
    >
      <div className="mx-auto flex max-w-editor flex-col gap-6">
        <Tabs
          label="Parts of the form"
          tabs={[
            {
              id: 'submissions',
              label: 'Submissions',
              children:
                tab === 'submissions' ? (
                  <>
                    <Paused tools={tools} />
                    <Inbox form={form.name} current={openIn()} problem={problem} />
                  </>
                ) : null,
            },
            { id: 'questions', label: 'Questions', children: questions },
            {
              id: 'emails',
              label: 'Emails',
              children: <EmailsPart state={mail.state} beside={beside} />,
            },
          ]}
          selected={tab}
          onSelectedChange={setTab}
        />
      </div>
      {tools.dialogs}
    </Screen>
  );
}

/** The builder's unsaved changes as they're kept on this device, with what they began from. */
function keptForm(form: Form, saved: unknown, version: string | null): KeptChanges {
  return {
    values: form,
    body: '',
    raw: '',
    ...(version ? { from: { version, saved: { values: saved, body: '', raw: '' } } } : {}),
  };
}
