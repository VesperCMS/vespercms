import { deepEqual, givesMore, type PersonAccess } from '@vespercms/core';
import type { PeopleResponse, SitePerson } from '@vespercms/core';
import { Button, Dialog, Link, TextField } from '@vespercms/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { hrefFor, navigate, setLeaveGuard } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import type { SitePeople } from '../cloud/site-people.ts';
import { accessOf, draftOf, missingOf, summaryOf } from './access-form.ts';
import { AccessFields } from './AccessFields.tsx';
import { Waiting, useConfirming } from './confirm.tsx';
import { useStudio } from '../app/context.tsx';

const NEW: PersonAccess = { role: 'editor', grants: null, forms: null };
const same = (a: PersonAccess, b: PersonAccess) => deepEqual(a, b);

/** One person's access, or an invitation to someone new (`person` is null). */
export function PersonForm({
  people,
  site,
  person,
}: {
  people: SitePeople;
  site: PeopleResponse;
  person: SitePerson | null;
}) {
  const { manifest, siteName } = useStudio();
  const before = person?.access ?? NEW;
  const [draft, setDraft] = useState(() => draftOf(before));
  const [email, setEmail] = useState('');
  const [emailProblem, setEmailProblem] = useState<string | null>(null);
  const [formsProblem, setFormsProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const emailId = useId();

  const after = accessOf(draft);
  const gives = person === null || givesMore(before, after);
  const changed = !same(accessOf(draftOf(before)), after) || email !== '';

  // Finished with, so leaving asks nothing.
  const finished = useRef(false);
  const guard = useRef(false);
  useEffect(() => {
    guard.current = changed;
  });
  useEffect(() => setLeaveGuard(() => guard.current && !finished.current), []);
  const toList = (notice?: string) => {
    finished.current = true;
    if (notice !== undefined) people.say(notice);
    navigate({ screen: 'people' });
  };

  const confirming = useConfirming(people, () => {
    toList(
      person
        ? `${person.name}’s access is saved.`
        : `The invitation to ${email.trim()} is sent. It’s listed under Invited until it’s accepted.`,
    );
  });

  const save = async () => {
    const missing = missingOf(draft);
    setFormsProblem(missing);
    setFailed(null);
    setEmailProblem(null);
    if (person === null && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setEmailProblem('Enter an email address, like name@example.edu.');
      document.getElementById(emailId)?.focus();
      return;
    }
    if (missing !== null) return;
    if (person && same(accessOf(draftOf(before)), after)) {
      toList();
      return;
    }
    setBusy(true);
    try {
      const made = await confirming.ask(
        () => (person ? people.change(person.id, after) : people.invite(email.trim(), after)),
        gives,
      );
      if (made && person) toList(`${person.name}’s access is saved.`);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (them: SitePerson) => {
    setBusy(true);
    setFailed(null);
    try {
      await people.remove(them.id);
      toList(`${them.name} is no longer on this site.`);
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setRemoving(false);
      setBusy(false);
    }
  };

  const waiting = confirming.waiting;
  return (
    <Screen title={person?.name ?? 'Invite someone'}>
      <form
        className="flex max-w-2xl flex-col gap-8"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex flex-col items-start gap-2">
          <Link icon="back" href={hrefFor({ screen: 'people' })}>
            All people
          </Link>
          {person && <p className="text-content-muted">{person.email}</p>}
        </div>
        {waiting ? (
          // As asked for: what's shown is what the window says.
          <p>
            <span className="font-semibold">{person?.name ?? email.trim()}</span>
            {': '}
            {summaryOf(after, manifest)}
          </p>
        ) : (
          <>
            {person === null && (
              <TextField
                label="Email address"
                type="email"
                autoComplete="off"
                id={emailId}
                value={email}
                onChange={setEmail}
                isInvalid={emailProblem !== null}
                {...(emailProblem === null ? {} : { errorMessage: emailProblem })}
                className="max-w-md"
              />
            )}
            <AccessFields
              value={draft}
              site={site}
              problem={formsProblem}
              onChange={(patch) => {
                setFormsProblem(null);
                setDraft((now) => ({ ...now, ...patch }));
              }}
            />
          </>
        )}
        {(failed ?? confirming.ended) !== null && (
          <p role="alert" className={failed === null ? undefined : 'text-danger'}>
            {failed ?? confirming.ended}
          </p>
        )}
        {waiting ? (
          <Waiting link={waiting} onCancel={confirming.cancel} />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" isDisabled={busy}>
                {person === null ? 'Send invitation…' : gives ? 'Save changes…' : 'Save changes'}
              </Button>
              <Button
                variant="quiet"
                onPress={() => {
                  toList();
                }}
              >
                Cancel
              </Button>
              {person && (
                <Button
                  variant="quiet"
                  className="sm:ml-auto"
                  onPress={() => {
                    setRemoving(true);
                  }}
                >
                  Remove from the site…
                </Button>
              )}
            </div>
            <p role="status" className="text-small text-content-muted">
              {person === null
                ? 'Vesper’s window opens to confirm it.'
                : !changed
                  ? ''
                  : gives
                    ? 'This gives more access, so Vesper’s window opens to confirm it.'
                    : 'Saved here at once.'}
            </p>
          </div>
        )}
      </form>
      {person && (
        <Dialog
          title={`Remove ${person.name}?`}
          role="alertdialog"
          isOpen={removing}
          onOpenChange={setRemoving}
        >
          <p className="mb-6">
            They lose access to {siteName} at once. Their drafts stay, for others to publish or
            discard.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              onPress={() => {
                setRemoving(false);
              }}
            >
              Cancel
            </Button>
            <Button variant="danger" isDisabled={busy} onPress={() => void remove(person)}>
              Remove
            </Button>
          </div>
        </Dialog>
      )}
    </Screen>
  );
}
