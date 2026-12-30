import type { PeopleResponse, SiteInvite, SitePerson } from '@vespercms/core';
import { Avatar, Button, ButtonLink, Link } from '@vespercms/ui';
import { useEffect, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import { useLoad } from '../app/load.ts';
import { usePane } from '../app/pane-context.ts';
import { hrefFor } from '../app/router.ts';
import { Screen } from '../app/Screen.tsx';
import type { SitePeople } from '../cloud/site-people.ts';
import { NotFound } from '../screens/NotFound.tsx';
import { summaryOf } from './access-form.ts';
import { PersonForm } from './PersonForm.tsx';
import { ToAdmin } from './settings.tsx';

/*
 * Admin → People: who's on the site and what they may do, the invitations
 * not accepted yet, and inviting someone (DECISIONS.md, "Admin is in the
 * studio").
 */

/** The list (`list`), one person by ID, or an invitation (null). */
export function People({ at }: { at: string | null }) {
  const people = useStudio().cloud?.people;
  return people ? <Loaded people={people} at={at} /> : <NotFound />;
}

function Loaded({ people, at }: { people: SitePeople; at: string | null }) {
  const [load, reload] = useLoad(() => people.read(), 'people');
  if (load.state !== 'ready') {
    return (
      <Screen title="People">
        {load.state === 'failed' ? (
          <div role="alert" className="flex flex-col items-start gap-4">
            <p>{load.message}</p>
            <Button onPress={reload}>Try again</Button>
          </div>
        ) : (
          <p className="text-content-muted">Loading the site’s people…</p>
        )}
      </Screen>
    );
  }
  const site = load.value;
  if (at === 'list') return <PeopleList people={people} site={site} reload={reload} />;
  if (at === null) return <PersonForm people={people} site={site} person={null} />;
  const person = site.people.find((each) => each.id === at);
  if (!person || person.you) return <NotFound message="They aren’t on this site’s list." />;
  return <PersonForm people={people} site={site} person={person} />;
}

function PeopleList({
  people,
  site,
  reload,
}: {
  people: SitePeople;
  site: PeopleResponse;
  reload: () => void;
}) {
  const pane = usePane();
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Said a moment after the list is drawn: a live region speaks only of what changes in it.
  useEffect(() => {
    const timer = setTimeout(() => {
      const notice = people.takeNotice();
      if (notice !== null) setSaid(notice);
    }, 100);
    return () => {
      clearTimeout(timer);
    };
  }, [people]);

  const withdraw = async (invite: SiteInvite) => {
    setBusy(invite.id);
    setFailed(null);
    try {
      await people.withdraw(invite.id);
      // News the list hasn't said yet would otherwise replace this.
      people.takeNotice();
      setSaid(`The invitation to ${invite.email} is withdrawn.`);
      // Its button goes with it.
      document.getElementById('invited')?.focus();
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
      reload();
    }
  };

  const invite = (
    <ButtonLink variant="primary" icon="add" href={hrefFor({ screen: 'person-new' })}>
      Invite someone
    </ButtonLink>
  );
  return (
    // One screen at a time, the top bar is the studio's menus, so the button is in the page.
    <Screen title="People" {...(pane ? { bar: invite } : {})}>
      <div className="max-w-2xl">
        {!pane && (
          <div className="mb-6 flex flex-col items-start gap-6">
            <ToAdmin />
            {invite}
          </div>
        )}
        <p role="status" className={said ? 'mb-6' : undefined}>
          {said}
        </p>
        {failed !== null && (
          <p role="alert" className="mb-6 text-danger">
            {failed}
          </p>
        )}
        <ul className="divide-y divide-border border-y border-border">
          {site.people.map((person) => (
            <PersonRow key={person.id} person={person} />
          ))}
        </ul>
        {site.accountAdmins.length > 0 && (
          <p className="mt-4 text-small text-content-muted">
            Admins of the account, and so of every site in it:{' '}
            {site.accountAdmins.map((admin) => admin.name).join(', ')}.
          </p>
        )}
        <section aria-labelledby="invited" className="mt-10">
          {/* Kept while it's empty: it takes focus as the last invitation goes. */}
          <h2
            id="invited"
            tabIndex={-1}
            className={
              site.invites.length > 0 ? 'mb-3 text-heading-2 outline-none' : 'sr-only outline-none'
            }
          >
            {site.invites.length > 0 ? 'Invited' : 'No invitations waiting'}
          </h2>
          {site.invites.length > 0 && (
            <ul className="divide-y divide-border border-y border-border">
              {site.invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center gap-4 py-3">
                  <Lines name={invite.email} access={invite.access} />
                  <Button
                    isDisabled={busy === invite.id}
                    onPress={() => void withdraw(invite)}
                    aria-label={`Withdraw the invitation to ${invite.email}`}
                  >
                    Withdraw
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Screen>
  );
}

function Lines({ name, access }: { name: string; access: SitePerson['access'] }) {
  const { manifest } = useStudio();
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate font-semibold text-content">{name}</span>
      <span className="block text-small text-content-muted">
        <span className="sr-only">, </span>
        {summaryOf(access, manifest)}
      </span>
    </span>
  );
}

function PersonRow({ person }: { person: SitePerson }) {
  const row = 'flex items-center gap-3 py-3';
  if (person.you) {
    return (
      <li className={row}>
        <Avatar name={person.name} size={32} />
        <Lines name={`${person.name} (you)`} access={person.access} />
      </li>
    );
  }
  return (
    <li>
      <Link variant="row" href={hrefFor({ screen: 'person', id: person.id })}>
        <span className={row}>
          <Avatar name={person.name} size={32} />
          <Lines name={person.name} access={person.access} />
        </span>
      </Link>
    </li>
  );
}
