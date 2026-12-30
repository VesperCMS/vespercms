import {
  FORM_EMAILS_CONFLICT,
  deepEqual,
  type DataValue,
  type FormEmailsResponse,
} from '@vespercms/core';
import { checkFormSettings, withEmails } from '@vespercms/core/forms';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '../app/api.ts';
import { useStudio } from '../app/context.tsx';
import { draftOf, emailsOf, type EmailsDraft } from './emails-model.ts';

/*
 * A form's emails, read and saved apart from the form: they change at once,
 * with no draft and no publish (DECISIONS.md, "A form's emails are set in the
 * studio"). The editor holds this, not the tab, so unsaved changes survive a
 * look at another tab.
 */

export type FormEmailsState = {
  read: FormEmailsResponse | null;
  /** Why they can't be shown: the site doesn't have the form yet, or they couldn't be read. */
  missing: 'form' | 'failed' | null;
  draft: EmailsDraft | null;
  dirty: boolean;
  saving: boolean;
  savedAt: Date | null;
  problems: string[];
  /** Counts the saves refused: the summary takes focus at each. */
  refusals: number;
  /** Someone else saved them first. */
  conflict: boolean;
  change: (patch: Partial<EmailsDraft>) => void;
  save: () => Promise<void>;
  /** Reads them again, and drops what's unsaved. */
  reload: () => void;
};

/** `name` is the form's, once its tab has been opened; null reads nothing. */
export function useFormEmails(name: string | null): FormEmailsState {
  const { cloud } = useStudio();
  const store = cloud?.submissions;
  const [read, setRead] = useState<FormEmailsResponse | null>(null);
  const [missing, setMissing] = useState<FormEmailsState['missing']>(null);
  const [first, setFirst] = useState<EmailsDraft | null>(null);
  const [draft, setDraft] = useState<EmailsDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [refusals, setRefusals] = useState(0);
  const [reads, setReads] = useState(0);

  useEffect(() => {
    if (!store || name === null) return;
    let live = true;
    store.emails(name).then(
      (answer) => {
        if (!live) return;
        const start = draftOf(answer.emails, answer.form);
        setRead(answer);
        setFirst(start);
        setDraft(start);
        setMissing(null);
        setProblems([]);
      },
      (error: unknown) => {
        if (live) setMissing(error instanceof ApiError && error.status === 404 ? 'form' : 'failed');
      },
    );
    return () => {
      live = false;
    };
  }, [store, name, reads]);

  const dirty = useMemo(
    () =>
      draft !== null && !deepEqual(draft as unknown as DataValue, first as unknown as DataValue),
    [draft, first],
  );
  const refuse = (why: string[]) => {
    setProblems(why);
    setRefusals((n) => n + 1);
  };
  const save = useCallback(async () => {
    if (!store || name === null || !read || !draft || saving) return;
    const emails = emailsOf(draft, read.form);
    // The cloud checks them again: this says what's wrong without the trip.
    const checked = checkFormSettings(
      withEmails({ notify: [], match: 'first', rules: [] }, emails),
      read.form,
    );
    if (!checked.ok) {
      refuse(checked.problems);
      return;
    }
    setSaving(true);
    try {
      const answer = await store.saveEmails(name, { emails, version: read.version });
      if (!answer.ok) {
        refuse(answer.problems);
        return;
      }
      const start = draftOf(answer.emails, read.form);
      setRead({ ...read, emails: answer.emails, version: answer.version });
      setFirst(start);
      // What was typed while it saved stays, unsaved.
      setDraft((now) => (now === draft ? start : now));
      setProblems([]);
      setSavedAt(new Date());
    } catch (error) {
      refuse([error instanceof Error ? error.message : String(error)]);
    } finally {
      setSaving(false);
    }
  }, [store, name, read, draft, saving]);

  const change = useCallback((patch: Partial<EmailsDraft>) => {
    setDraft((now) => (now ? { ...now, ...patch } : now));
  }, []);
  const reload = useCallback(() => {
    setReads((n) => n + 1);
  }, []);
  return {
    read,
    missing,
    draft,
    dirty,
    saving,
    savedAt,
    problems,
    refusals,
    conflict: problems.includes(FORM_EMAILS_CONFLICT),
    change,
    save,
    reload,
  };
}
