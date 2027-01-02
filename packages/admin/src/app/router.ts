import { useCallback, useEffect, useRef, useState } from 'react';

/*
 * Hash routing (spec §6.1): `/admin/#/c/blog/e/…`. Deep links and reloads
 * work on any static host without rewrite rules (D16). Entry IDs can contain
 * slashes, so they are encoded as one segment.
 */

export type Route =
  | { screen: 'home' }
  | { screen: 'list'; collection: string }
  | { screen: 'edit'; collection: string; id: string }
  /** The collection's deleted entries in its list's place, and one of them beside it. */
  | { screen: 'deleted'; collection: string; id?: string }
  | { screen: 'new'; collection: string; parent?: string }
  /** A new entry that starts as a copy of another (Duplicate, spec §10.3). */
  | { screen: 'copy'; collection: string; id: string }
  | { screen: 'media' }
  | { screen: 'redirects' }
  /** The site's forms, for the people who may build them (forms/access.ts). */
  | { screen: 'forms' }
  | { screen: 'forms-deleted'; name?: string }
  | { screen: 'form'; name: string }
  | { screen: 'form-new' }
  /** One of the things people sent with a form, beside the form's list of them. */
  | { screen: 'submission'; form: string; id: string }
  /** Admin, for the site's admins (admin/access.ts): what's in it, its people, and one of its settings. */
  | { screen: 'admin' }
  | { screen: 'setting'; name: SettingName }
  | { screen: 'people' }
  | { screen: 'person'; id: string }
  | { screen: 'person-new' }
  /** Every change still to come across the site (spec §6.17). */
  | { screen: 'scheduled' }
  /** Home with the cloud's Changes open: review emails link here. Home alone elsewhere. */
  | { screen: 'changes' }
  /** What a review asks to publish, or what one draft changes, field by field (review/ReviewScreen.tsx). */
  | { screen: 'review'; id: string }
  | { screen: 'change'; id: string }
  | { screen: 'not-found'; path: string };

/** The parts of Admin besides People, as they're in the address. */
export const SETTINGS = [
  'email',
  'branding',
  'addresses',
  'schedule',
  'repository',
  'updates',
] as const;
export type SettingName = (typeof SETTINGS)[number];

export type KnownRoute = Exclude<Route, { screen: 'not-found' }>;

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  let parts: string[];
  try {
    parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    // A link cut short, or typed by hand, can hold a `%` that decodes to nothing.
    return { screen: 'not-found', path };
  }
  if (parts.length === 0) return { screen: 'home' };
  if (parts[0] === 'media' && parts.length === 1) return { screen: 'media' };
  if (parts[0] === 'redirects' && parts.length === 1) return { screen: 'redirects' };
  if (parts[0] === 'forms') {
    if (parts.length === 1) return { screen: 'forms' };
    if (parts[1] === 'new' && parts.length === 2) return { screen: 'form-new' };
    if (parts[1] === 'deleted' && parts.length <= 3)
      return { screen: 'forms-deleted', ...(parts[2] === undefined ? {} : { name: parts[2] }) };
    if (parts[1] === 'f' && parts[2] !== undefined && parts.length === 3)
      return { screen: 'form', name: parts[2] };
    if (parts[1] === 'f' && parts[2] !== undefined && parts[3] === 's' && parts.length === 5)
      return { screen: 'submission', form: parts[2], id: parts[4] ?? '' };
  }
  if (parts[0] === 'admin') {
    if (parts.length === 1) return { screen: 'admin' };
    if (parts[1] === 'people' && parts.length === 2) return { screen: 'people' };
    if (parts[1] === 'people' && parts[2] === 'invite' && parts.length === 3)
      return { screen: 'person-new' };
    if (parts[1] === 'people' && parts[2] === 'p' && parts[3] !== undefined && parts.length === 4)
      return { screen: 'person', id: parts[3] };
    const setting = SETTINGS.find((name) => name === parts[1]);
    if (setting && parts.length === 2) return { screen: 'setting', name: setting };
  }
  if (parts[0] === 'scheduled' && parts.length === 1) return { screen: 'scheduled' };
  if (parts[0] === 'changes') {
    if (parts.length === 1) return { screen: 'changes' };
    if (parts[1] === 'r' && parts[2] !== undefined && parts.length === 3)
      return { screen: 'review', id: parts[2] };
    if (parts[1] === 'd' && parts[2] !== undefined && parts.length === 3)
      return { screen: 'change', id: parts[2] };
  }
  if (parts[0] === 'c' && parts[1]) {
    if (parts.length === 2) return { screen: 'list', collection: parts[1] };
    if (parts[2] === 'new' && parts.length === 3) return { screen: 'new', collection: parts[1] };
    if (parts[2] === 'deleted' && parts.length <= 4)
      return {
        screen: 'deleted',
        collection: parts[1],
        ...(parts[3] === undefined ? {} : { id: parts[3] }),
      };
    // A new page under a parent in a tree collection (spec §6.15.2: "Add child page").
    if (parts[2] === 'new' && parts[3] !== undefined && parts.length === 4) {
      return { screen: 'new', collection: parts[1], parent: parts[3] };
    }
    if (parts[2] === 'e' && parts[3] !== undefined && parts.length === 4) {
      return { screen: 'edit', collection: parts[1], id: parts[3] };
    }
    if (parts[2] === 'e' && parts[3] !== undefined && parts[4] === 'copy' && parts.length === 5) {
      return { screen: 'copy', collection: parts[1], id: parts[3] };
    }
  }
  return { screen: 'not-found', path };
}

export function hrefFor(route: KnownRoute): string {
  const enc = encodeURIComponent;
  switch (route.screen) {
    case 'home':
      return '#/';
    case 'media':
      return '#/media';
    case 'redirects':
      return '#/redirects';
    case 'forms':
      return '#/forms';
    case 'forms-deleted':
      return `#/forms/deleted${route.name === undefined ? '' : `/${enc(route.name)}`}`;
    case 'form':
      return `#/forms/f/${enc(route.name)}`;
    case 'form-new':
      return '#/forms/new';
    case 'submission':
      return `#/forms/f/${enc(route.form)}/s/${enc(route.id)}`;
    case 'admin':
      return '#/admin';
    case 'setting':
      return `#/admin/${route.name}`;
    case 'people':
      return '#/admin/people';
    case 'person':
      return `#/admin/people/p/${enc(route.id)}`;
    case 'person-new':
      return '#/admin/people/invite';
    case 'scheduled':
      return '#/scheduled';
    case 'changes':
      return '#/changes';
    case 'review':
      return `#/changes/r/${enc(route.id)}`;
    case 'change':
      return `#/changes/d/${enc(route.id)}`;
    case 'list':
      return `#/c/${enc(route.collection)}`;
    case 'deleted':
      return `#/c/${enc(route.collection)}/deleted${route.id === undefined ? '' : `/${enc(route.id)}`}`;
    case 'new':
      return route.parent !== undefined
        ? `#/c/${enc(route.collection)}/new/${enc(route.parent)}`
        : `#/c/${enc(route.collection)}/new`;
    case 'edit':
      return `#/c/${enc(route.collection)}/e/${enc(route.id)}`;
    case 'copy':
      return `#/c/${enc(route.collection)}/e/${enc(route.id)}/copy`;
  }
}

/** Goes to a route. `replace` swaps the current history entry (after creating an entry, say). */
export function navigate(route: KnownRoute, options: { replace?: boolean } = {}): void {
  if (options.replace) {
    window.location.replace(hrefFor(route));
  } else {
    window.location.hash = hrefFor(route);
  }
}

/**
 * The open forms' unsaved-changes checks: one each, for an entry and the
 * items opened beside it. A check is given where the navigation goes, or
 * nothing when only asked whether anything is unsaved.
 */
type LeaveGuard = (next?: Route) => boolean;
/** Keeps a form's unsaved changes where a reload finds them. False when it couldn't. */
type Keep = () => Promise<boolean>;
const leaveGuards = new Map<LeaveGuard, Keep | undefined>();

/**
 * Adds a form's check, and how its changes outlast a reload if they can.
 * Returns a function that removes it.
 */
export function setLeaveGuard(guard: LeaveGuard, keep?: Keep): () => void {
  leaveGuards.set(guard, keep);
  return () => {
    leaveGuards.delete(guard);
  };
}

/** Whether any open form has unsaved changes, or would lose them by going to `next`. */
export function hasUnsavedChanges(next?: Route): boolean {
  return [...leaveGuards.keys()].some((guard) => guard(next));
}

/** Keeps every open form's unsaved changes for a reload. False when any of them would be lost. */
export async function keepUnsavedChanges(): Promise<boolean> {
  const unsaved = [...leaveGuards].filter(([guard]) => guard());
  const kept = await Promise.all(unsaved.map(([, keep]) => keep?.() ?? Promise.resolve(false)));
  return kept.every(Boolean);
}

export type RouterState = {
  route: Route;
  /** A navigation held back because the open screen has unsaved changes. */
  pending: string | null;
  /** Leave anyway, discarding the changes. */
  leave: () => void;
  /** Stay on the current screen. */
  stay: () => void;
};

/**
 * The current route. Every in-app navigation is a hash change, so this is
 * also where unsaved changes are protected: when the guard says so, the
 * hash is put back and the navigation waits for `leave()` or `stay()`.
 *
 * `active`: false for the App around a sign-in, whose own screens are only
 * the gate. It would otherwise hold a navigation back first, with nowhere to
 * ask, and the App inside would see nothing to ask about.
 */
export function useRouter(active = true): RouterState {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  const [pending, setPending] = useState<string | null>(null);
  const current = useRef(window.location.hash);
  const allowNext = useRef(false);

  useEffect(() => {
    if (!active) return;
    const update = () => {
      const next = window.location.hash;
      // Browsers can report one change twice (and tests dispatch their own); nothing moved.
      if (next === current.current) return;
      if (!allowNext.current && hasUnsavedChanges(parseRoute(next))) {
        // replaceState doesn't fire hashchange, so this doesn't loop.
        window.history.replaceState(null, '', current.current || '#/');
        setPending(next);
        return;
      }
      allowNext.current = false;
      current.current = next;
      setRoute(parseRoute(next));
    };
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener('hashchange', update);
    };
  }, [active]);

  const leave = useCallback(() => {
    if (pending === null) return;
    allowNext.current = true;
    leaveGuards.clear();
    setPending(null);
    window.location.hash = pending;
  }, [pending]);
  const stay = useCallback(() => {
    setPending(null);
  }, []);

  return { route, pending, leave, stay };
}
