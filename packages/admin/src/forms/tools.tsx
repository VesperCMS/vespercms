import type { FormStorage } from '@vespercms/core';
import { RETENTION_CHOICES } from '@vespercms/core/forms';
import { Button, Checkbox, Dialog, Select } from '@vespercms/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SubmissionsStore } from '../cloud/submissions.ts';
import { useSubmissions } from './inbox-list.ts';

/*
 * What a site's admins do with a form beside its questions and emails:
 * pause it, and say how long it keeps what people send and whether Akismet
 * checks it (DECISIONS.md, "A form is paused, and its storage set, from its
 * menu"). Each is used at once, with no publish.
 */

export type FormTools = {
  /** Whether the form takes nothing now. */
  paused: boolean;
  /** Runs one of the menu's actions; false when it isn't one of these. */
  run: (action: string) => boolean;
  /** What the last pause did, for the note over the list. */
  said: string;
  failed: string | null;
  /** The dialogs, for wherever the form is drawn. */
  dialogs: ReactNode;
};

export const PAUSED_WORDS = 'Paused. The form says it isn’t taking submissions right now.';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useFormTools(name: string | null, title: string): FormTools {
  const { store, snapshot } = useSubmissions();
  const paused = snapshot.forms?.find((form) => form.name === name)?.paused === true;
  const [open, setOpen] = useState<'pause' | 'storage' | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const close = () => {
    setOpen(null);
  };
  const pause = async (next: boolean) => {
    if (!store || name === null || busy) return;
    setBusy(true);
    setSaid('');
    setFailed(null);
    try {
      const now = await store.pause(name, next);
      if (now && !next) setFailed('Vesper has stopped this form for now. Ask Vesper about it.');
      else if (!now) setSaid('The form is taking submissions again.');
    } catch (error) {
      setFailed(messageOf(error));
    } finally {
      setBusy(false);
      setOpen(null);
    }
  };
  return {
    paused,
    said,
    failed,
    run: (action) => {
      if (action === 'resume') void pause(false);
      else if (action === 'pause' || action === 'storage') setOpen(action);
      else return false;
      return true;
    },
    dialogs: (
      <>
        <Dialog
          title={`Pause “${title}”?`}
          role="alertdialog"
          isOpen={open === 'pause'}
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
        >
          <p className="mb-6">
            It stays on its pages, and says it isn’t taking submissions right now. What people have
            already sent stays here. You can start it again at any time.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button onPress={close}>Cancel</Button>
            <Button variant="primary" isDisabled={busy} onPress={() => void pause(true)}>
              Pause the form
            </Button>
          </div>
        </Dialog>
        <Dialog
          title="Storage and spam"
          isOpen={open === 'storage'}
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
        >
          {store && name !== null && <Storage store={store} form={name} onClose={close} />}
        </Dialog>
      </>
    ),
  };
}

/** Over the list, while the form is paused, and what came of the last change. */
export function Paused({ tools }: { tools: FormTools }) {
  const { paused, said, failed } = tools;
  const note = useRef<HTMLParagraphElement>(null);
  const pressed = useRef(false);
  // The button goes once it has worked: the words that say so take its focus.
  useEffect(() => {
    if (!pressed.current || said === '') return;
    pressed.current = false;
    note.current?.focus();
  }, [said]);
  return (
    <>
      {paused && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-border-strong bg-surface-raised px-4 py-3">
          <p className="m-0 min-w-0 flex-1 basis-64">{PAUSED_WORDS}</p>
          <Button
            onPress={() => {
              pressed.current = true;
              tools.run('resume');
            }}
          >
            Take submissions again
          </Button>
        </div>
      )}
      <p
        ref={note}
        role="status"
        tabIndex={-1}
        className={said ? 'text-content-muted outline-none' : 'sr-only'}
      >
        {said}
      </p>
      {failed !== null && (
        <p role="alert" className="text-danger">
          {failed}
        </p>
      )}
    </>
  );
}

function Storage({
  store,
  form,
  onClose,
}: {
  store: SubmissionsStore;
  form: string;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<FormStorage | null>(null);
  const [spamKey, setSpamKey] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    store.storage(form).then(
      ({ spamKey, ...storage }) => {
        if (!live) return;
        setSpamKey(spamKey);
        setDraft(storage);
      },
      (error: unknown) => {
        if (live) setFailed(messageOf(error));
      },
    );
    return () => {
      live = false;
    };
  }, [store, form]);
  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setFailed(null);
    try {
      await store.saveStorage(form, draft);
      onClose();
    } catch (error) {
      setFailed(messageOf(error));
      setSaving(false);
    }
  };
  return (
    <div className="flex flex-col gap-6">
      {draft ? (
        <>
          <Select
            label="Keep submissions for"
            description="Then they’re deleted for good. A new choice is for what’s sent from now on. Spam goes after 30 days."
            options={RETENTION_CHOICES.map(({ days, label }) => ({ value: String(days), label }))}
            value={String(draft.retentionDays)}
            onChange={(days) => {
              if (days !== null) setDraft({ ...draft, retentionDays: Number(days) });
            }}
          />
          <Checkbox
            isSelected={draft.akismet}
            onChange={(akismet) => {
              setDraft({ ...draft, akismet });
            }}
          >
            <span>
              Check submissions with Akismet
              <span className="block text-small text-content-muted">
                {spamKey
                  ? 'Akismet sees the answers, and the sender’s email and IP address.'
                  : 'This starts once the site has a spam key, under Admin, then Email and spam.'}
              </span>
            </span>
          </Checkbox>
        </>
      ) : (
        failed === null && <p className="text-content-muted">Reading the form’s settings…</p>
      )}
      {failed !== null && (
        <p role="alert" className="text-danger">
          {failed}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button onPress={onClose}>Cancel</Button>
        <Button variant="primary" isDisabled={!draft || saving} onPress={() => void save()}>
          Save
        </Button>
      </div>
    </div>
  );
}
