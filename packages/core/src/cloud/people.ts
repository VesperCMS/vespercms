import { formTitle } from '../forms/fields.ts';
import type { Manifest } from '../manifest/types.ts';
import type { StorageEntry } from '../storage/types.ts';
import type { Grant, SiteRole } from './grants.ts';
import type { FormsAccess } from './protocol.ts';

/*
 * What someone may do on a site, as its admins give it: a role, the parts of
 * the site it covers, and the forms whose submissions they see. The cloud,
 * its dashboard and the studio say it, read it and compare it with these
 * functions, so all three agree on the one question that matters most:
 * whether a change gives someone more than they had (`givesMore`).
 *
 * A studio's address runs its site's own code, which could ask for anything
 * the person signed in may do. So a change that gives someone more is only
 * asked for from the studio, and made once that person confirms it on
 * Vesper's own address (DECISIONS.md, "What gives access is confirmed in
 * Vesper's window").
 */

/** Someone's whole access to a site. */
export type PersonAccess = {
  /** `forms`: no role on the site, only the forms below. */
  role: SiteRole | 'forms';
  /** `null`: the whole site. Only an editor's or a contributor's can be narrower. */
  grants: Grant[] | null;
  /** The forms whose submissions they see. `null`: none. A site admin sees every form's. */
  forms: FormsAccess | null;
};

export const PERSON_ROLES: readonly { role: PersonAccess['role']; label: string; hint: string }[] =
  [
    { role: 'admin', label: 'Site admin', hint: 'Everything, people and settings included.' },
    { role: 'editor', label: 'Editor', hint: 'Edits and publishes.' },
    { role: 'contributor', label: 'Contributor', hint: 'Edits; an approver publishes.' },
    { role: 'viewer', label: 'Viewer', hint: 'Reads, and changes nothing.' },
    {
      role: 'forms',
      label: 'Forms only',
      hint: 'Sees the forms you choose, and none of the content.',
    },
  ];

export const roleLabel = (role: string): string =>
  PERSON_ROLES.find((each) => each.role === role)?.label ?? role;

/** Whether a role can be narrowed to parts of the site. */
export const canNarrow = (role: PersonAccess['role']): boolean =>
  role === 'editor' || role === 'contributor';

const RANK: Record<PersonAccess['role'], number> = {
  forms: 0,
  viewer: 1,
  contributor: 2,
  editor: 3,
  admin: 4,
};

/**
 * Access with only what its role uses: grants for the roles they narrow, and
 * no forms for an admin, who sees every one. Two that mean the same then
 * read the same.
 */
export function tidyAccess(access: PersonAccess): PersonAccess {
  const none = access.forms === null || access.forms.length === 0;
  return {
    role: access.role,
    grants: canNarrow(access.role) ? access.grants : null,
    forms: access.role === 'admin' || none ? null : access.forms,
  };
}

/** A folder and everything under it, the only pattern compared by its meaning. */
const FOLDER = /^([^*?[\]{}()!+@|\\]+)\/\*\*$/;
const wholeCollection = (grant: Grant) => !grant.match || grant.match === '**';

/** True only when everything `narrow` reaches is certainly within `wide`. */
function covers(wide: Grant, narrow: Grant): boolean {
  if (wide.collection !== narrow.collection) return false;
  if (wholeCollection(wide)) return true;
  if (wide.match === narrow.match) return true;
  const outer = FOLDER.exec(wide.match ?? '')?.[1];
  const inner = FOLDER.exec(narrow.match ?? '')?.[1];
  return outer !== undefined && inner !== undefined && inner.startsWith(`${outer}/`);
}

/**
 * Whether `after` lets someone do anything `before` didn't. It answers true
 * whenever it can't be sure, such as for two patterns it can't compare: a
 * confirmation too many costs a click, and one too few gives access away.
 */
export function givesMore(before: PersonAccess | null, after: PersonAccess): boolean {
  if (!before) return true;
  if (RANK[after.role] > RANK[before.role]) return true;
  if (before.role === 'admin') return false;

  if (after.forms !== null && before.forms !== 'all') {
    if (after.forms === 'all') return true;
    const had = before.forms ?? [];
    if (after.forms.some((form) => !had.includes(form))) return true;
  }

  // Every role on the site reads the same, so a viewer's is never more than an editor's.
  if (!canNarrow(after.role) || before.grants === null) return false;
  if (after.grants === null) return true;
  const had = before.grants;
  return after.grants.some(
    (grant) =>
      !had.some(
        (held) =>
          covers(held, grant) &&
          // A contributor publishes nothing, whatever a grant says.
          (after.role !== 'editor' || grant.publish === false || held.publish !== false),
      ),
  );
}

/** Far more than anyone picks by hand, and few enough to read on a page. */
const MAX_GRANTS = 200;
const MAX_FORMS = 200;
const MAX_TEXT = 300;
// Characters that could make a line read as something it isn't where the change is confirmed.
const UNSEEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT && !UNSEEN.test(value);

/** Access as someone sent it, or why it can't be given. Nothing it doesn't know gets through. */
export function readAccess(
  value: unknown,
): { ok: true; access: PersonAccess } | { ok: false; message: string } {
  const refused = (message: string) => ({ ok: false as const, message });
  if (typeof value !== 'object' || value === null) return refused('Choose a role.');
  const { role, grants, forms } = value as Record<string, unknown>;
  const known = PERSON_ROLES.find((each) => each.role === role);
  if (!known) return refused('Choose a role.');

  let given: Grant[] | null = null;
  if (grants !== null && grants !== undefined) {
    if (!Array.isArray(grants) || grants.length > MAX_GRANTS)
      return refused('Those parts of the site can’t be given.');
    given = [];
    for (const grant of grants as unknown[]) {
      const { collection, match, publish } = (grant ?? {}) as Record<string, unknown>;
      if (
        !isText(collection) ||
        (match !== undefined && !isText(match)) ||
        (publish !== undefined && typeof publish !== 'boolean')
      )
        return refused('Those parts of the site can’t be given.');
      given.push({
        collection,
        ...(match !== undefined ? { match } : {}),
        ...(publish === false ? { publish } : {}),
      });
    }
    // None at all is no part of the site, which would leave an editor with nothing to edit.
    if (canNarrow(known.role) && given.length === 0)
      return refused('Choose what they can change, or the whole site.');
  }

  let seen: FormsAccess | null = null;
  if (forms === 'all') seen = 'all';
  else if (forms !== null && forms !== undefined) {
    if (!Array.isArray(forms) || forms.length > MAX_FORMS || !forms.every(isText))
      return refused('Those forms can’t be given.');
    seen = [...new Set(forms)];
  }
  const access = tidyAccess({ role: known.role, grants: given, forms: seen });
  if (access.role === 'forms' && access.forms === null)
    return refused('Choose which forms they’ll handle.');
  return { ok: true, access };
}

export type GrantChoice = { value: string; label: string };

/**
 * What a grant can cover, from the manifest's collections and the folders
 * the repository has inside them: a whole collection, or one folder with
 * everything under it. A `file()` collection is one file, so it's whole or
 * nothing.
 */
export function grantChoices(manifest: Manifest, entries: readonly StorageEntry[]): GrantChoice[] {
  const choices: GrantChoice[] = [];
  for (const collection of manifest.collections) {
    const label = collection.label || collection.name;
    choices.push({ value: `${collection.name}|`, label: `${label}, all of it` });
    if (collection.source.loader !== 'glob') continue;
    const base = `${collection.source.base.replace(/\/+$/, '')}/`;
    const folders = new Set<string>();
    for (const entry of entries) {
      if (!entry.path.startsWith(base)) continue;
      const parts = entry.path.slice(base.length).split('/').slice(0, -1);
      for (let depth = 1; depth <= parts.length; depth++)
        folders.add(parts.slice(0, depth).join('/'));
    }
    for (const folder of [...folders].sort()) {
      choices.push({ value: `${collection.name}|${folder}/**`, label: `${label}, in ${folder}` });
    }
  }
  return choices;
}

/** A grant from a picked choice and its approval box. */
export function grantFromChoice(value: string, needsApproval: boolean): Grant | null {
  const [collection, match] = value.split('|');
  if (!collection) return null;
  return {
    collection,
    ...(match ? { match } : {}),
    ...(needsApproval ? { publish: false } : {}),
  };
}

export const choiceOf = (grant: Grant): string => `${grant.collection}|${grant.match ?? ''}`;

/** A grant in words: “Pages, in admissions; publishing needs approval”. */
export function describeGrant(
  grant: Grant,
  manifest: Pick<Manifest, 'collections'> | null,
): string {
  const collection = manifest?.collections.find((c) => c.name === grant.collection);
  const label = collection?.label || grant.collection;
  const where = wholeCollection(grant)
    ? `${label}, all of it`
    : `${label}, in ${(grant.match ?? '').replace(/\/\*\*$/, '')}`;
  return grant.publish === false ? `${where}; publishing needs approval` : where;
}

/** Someone's access in words, a line for each thing: their role, what they change, and whose submissions they see. */
export function describeAccess(
  access: PersonAccess,
  manifest: Pick<Manifest, 'collections' | 'forms'> | null,
): { role: string; change: string[]; forms: string[] } {
  const change =
    access.role === 'admin'
      ? ['Everything, people and settings included']
      : !canNarrow(access.role)
        ? ['Nothing']
        : access.grants === null
          ? ['The whole site']
          : access.grants.map((grant) => describeGrant(grant, manifest));
  const title = (name: string) => {
    const form = manifest?.forms.find((each) => each.name === name);
    return form ? formTitle(form) : name;
  };
  const forms =
    access.role === 'admin'
      ? ['Every form']
      : access.forms === 'all'
        ? ['Every form, and any added later']
        : (access.forms ?? []).map(title);
  return { role: roleLabel(access.role), change, forms: forms.length > 0 ? forms : ['No forms'] };
}

// The API (`/sites/{site}/people…`), for a site's admins ----------------------

/** Someone on the site. */
export type SitePerson = {
  id: string;
  name: string;
  email: string;
  access: PersonAccess;
  /** The person asking, who can't change their own. */
  you?: boolean;
};

/** An invitation not accepted yet. */
export type SiteInvite = { id: string; email: string; access: PersonAccess; expiresAt: string };

/** `GET /people`. */
export type PeopleResponse = {
  people: SitePerson[];
  /** Admins of every site in the account, whose access isn't changed here. */
  accountAdmins: { id: string; name: string; email: string }[];
  invites: SiteInvite[];
  /** The parts of the site a grant can cover. */
  choices: GrantChoice[];
  /** The site's forms. */
  forms: { name: string; title: string }[];
};

/** `PUT /people/{person}`. */
export type ChangePersonRequest = { access: PersonAccess };
/** `POST /people`: it always waits to be confirmed, and the invitation is sent only then. */
export type InviteRequest = { email: string; access: PersonAccess };

/** A change waiting for the person who asked to confirm it at `url`, on Vesper's own address. */
export type ConfirmLink = { id: string; url: string };

/** What became of a change: made already, or waiting to be confirmed. */
export type PeopleChanged = { ok: true; confirm?: ConfirmLink };

export type ConfirmState = 'waiting' | 'done' | 'cancelled' | 'expired';
/** `GET /people/changes/{change}`: where one the same person asked for stands. */
export type ConfirmStatus = { state: ConfirmState };

/** How long a change waits to be confirmed. */
export const CONFIRM_MS = 15 * 60_000;
