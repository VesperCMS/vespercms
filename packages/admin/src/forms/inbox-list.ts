import type { CloudForm, CloudSubmission, FormManifest } from '@vespercms/core';
import { answerRows, formControl, formLeaves, fieldName } from '@vespercms/core/forms';
import type { MenuItem } from '@vespercms/ui';
import { useSyncExternalStore } from 'react';
import { useStudio } from '../app/context.tsx';
import { navigate } from '../app/router.ts';
import type { InboxView, SubmissionsSnapshot, SubmissionsStore } from '../cloud/submissions.ts';

/** What the list, the reading pane and the forms beside them share. */

const never = () => () => undefined;
const nothing: SubmissionsSnapshot = { forms: null, failed: null, changes: 0 };
const none = () => nothing;

/** The submissions this person may read, or undefined when they may read none. */
export function useSubmissions(): {
  store: SubmissionsStore | undefined;
  snapshot: SubmissionsSnapshot;
} {
  const store = useStudio().cloud?.submissions;
  const snapshot = useSyncExternalStore(store?.subscribe ?? never, store?.get ?? none);
  return { store, snapshot };
}

export function useInboxView(store: SubmissionsStore, form: string): InboxView {
  return useSyncExternalStore(store.subscribe, () => store.view(form));
}

/** "3 new · 6 in all", "None yet · paused": how a form stands, beside its name. */
export function countWords(form: CloudForm): { fresh: string; rest: string } {
  return {
    fresh: form.new > 0 ? `${String(form.new)} new` : '',
    rest: [
      form.total > 0 ? `${String(form.total)} in all` : 'None yet',
      ...(form.paused ? ['paused'] : []),
    ].join(' · '),
  };
}

/** The same beneath the form's name, once it's open: what's left to do. */
export function waitingWords(form: CloudForm | undefined): string {
  if (!form) return '';
  if (form.new > 0) return `${String(form.new)} new`;
  return form.total > 0 ? 'Nothing new' : 'Nobody has sent this yet';
}

/**
 * How a submission is named in the list and above its answers: its first
 * answer, then the rest on a line of their own, a long answer first, since
 * that's what the person wrote.
 */
export function summaryOf(
  form: FormManifest,
  submission: Pick<CloudSubmission, 'values'>,
): { name: string; excerpt: string } {
  const rows = answerRows(form, submission.values);
  const long = new Set(
    formLeaves(form.fields)
      .filter((field) => formControl(field) === 'textarea')
      .map(fieldName),
  );
  const [first, ...rest] = rows;
  const words = (text: string) => text.replace(/\s+/g, ' ').trim();
  const written = rest.find((row) => long.has(row.name));
  return {
    name: first ? words(first.answer).slice(0, 80) : 'No answers',
    excerpt: written ? words(written.answer) : rest.map((row) => words(row.answer)).join(' · '),
  };
}

/** What a form's "…" menu holds beside its own actions. */
export function inboxMenu(admin: boolean, paused = false): MenuItem[] {
  return [
    { id: 'export', label: 'Export what’s shown' },
    ...(admin
      ? [
          paused
            ? { id: 'resume', label: 'Take submissions again' }
            : { id: 'pause', label: 'Pause this form…' },
          { id: 'storage', label: 'Storage and spam…' },
          { id: 'people', label: 'Who sees submissions' },
          { id: 'test', label: 'Test a submission', icon: 'view-on-site' as const },
        ]
      : []),
  ];
}

/** Runs one of `inboxMenu`'s actions; false when it isn't one. `onProblem` hears why an export failed. */
export function runInboxMenu(
  action: string,
  options: {
    store: SubmissionsStore;
    dashboardUrl: string;
    form: string;
    title: string;
    onProblem: (message: string) => void;
  },
): boolean {
  const { store, form, title, onProblem } = options;
  if (action === 'export') {
    store.export(form).then(
      ({ csv }) => {
        download(csv, `${title}.csv`);
      },
      (error: unknown) => {
        onProblem(error instanceof Error ? error.message : String(error));
      },
    );
    return true;
  }
  if (action === 'people') {
    navigate({ screen: 'people' });
    return true;
  }
  if (action === 'test') {
    window.open(
      `${options.dashboardUrl}/forms/${encodeURIComponent(form)}/${action}`,
      '_blank',
      'noopener',
    );
    return true;
  }
  return false;
}

function download(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  // Slashes and the like can't be in a file's name on every system.
  link.download = name.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  document.body.append(link);
  link.click();
  link.remove();
  // Safari reads it after the click has returned.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
