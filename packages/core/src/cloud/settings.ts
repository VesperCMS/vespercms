import type { StudioBackgrounds, StudioBranding } from '../studio/branding.ts';
import type { CloudScheduledEvent, ScheduleTrigger, ScheduledEventState } from './protocol.ts';
import type { SiteUpdates } from './versions.ts';

/*
 * A site's own settings, as its admins see and change them in the studio's
 * Admin. What only changes how the studio looks, or when a change goes live,
 * is saved at once. A secret, or the addresses the cloud trusts, is only
 * ever typed or confirmed in Vesper's window (DECISIONS.md, "Keys and
 * addresses are set in Vesper's window").
 */

/** Where a site is. */
export type SiteAddresses = {
  /** The live site, with Astro's `base` if it has one: `https://college.edu/`. */
  production: string | null;
  /** Previews and development, as origins. */
  others: string[];
};

/** Who set a key, and when. The key itself is never shown again. */
export type KeySet = { setBy: string | null; setAt: string };

/** `GET /sites/{site}/settings`, for its admins. */
export type SiteSettings = {
  people: { count: number; invited: number };
  keys: {
    /** The site's own Resend key, for its forms' emails. */
    email: (KeySet & { from: string; name: string }) | null;
    /** The site's own Akismet key. */
    spam: KeySet | null;
    /** Why the email key last failed; null once it works again. */
    failed: { at: string; reason: string } | null;
  };
  /** The studio's look; null for Vesper's own. */
  branding: StudioBranding | null;
  addresses: SiteAddresses & { /** This studio's own. */ studio: string | null };
  schedule: ScheduleSettings & {
    /** The host the kept deploy hook is for, such as `api.netlify.com`; null without one. */
    hookHost: string | null;
    /** Changes whenever a hook is saved, so the studio can tell a new one for the same host. */
    hookMark: string | null;
    /** What became of the last changes whose time came, latest first. */
    recent: ScheduledResult[];
  };
  repository: {
    owner: string;
    repo: string;
    branch: string;
    /** The site's folder in it; empty at the top. */
    root: string;
    /** Why publishing straight to the branch may not work. */
    warning: string | null;
  } | null;
  /** Which Vesper the site is built with. */
  updates: SiteUpdates;
  /** Vesper's own pages for what isn't set in the studio. */
  windows: { email: string; spam: string; hook: string; repository: string };
};

/** A scheduled change whose time has come. */
export type ScheduledResult = Pick<
  CloudScheduledEvent,
  'id' | 'at' | 'change' | 'path' | 'message'
> & { state: Extract<ScheduledEventState, 'started' | 'live' | 'failed'> };

/** The most of them the settings list. */
export const RECENT_RESULTS = 10;

export type ScheduleSettings = {
  trigger: ScheduleTrigger;
  /** Scheduled drafts wait in the cloud until their time. */
  holdScheduledDrafts: boolean;
};

/** `PUT /settings/branding`. `DELETE` goes back to Vesper's own look. */
export type BrandingRequest = {
  brand: string;
  dark: string | null;
  backgrounds: StudioBackgrounds;
  bar: StudioBranding['bar'];
  /** A new picture as base64, or null to remove the one there is. Absent: it stays. */
  icon?: { data: string; light: number | null } | null;
};

/** `PUT /settings/addresses`: it waits to be confirmed, unless nothing changes. */
export type AddressesRequest = SiteAddresses;

/** What a setting saved at once answers. */
export type SettingSaved = { ok: true };

const local = (host: string) =>
  host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');

/** A site's address: HTTPS, or plain HTTP on this computer. */
function siteUrl(text: string): URL | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.username || url.password || url.hash || url.search) return null;
  return url.protocol === 'https:' || (url.protocol === 'http:' && local(url.hostname))
    ? url
    : null;
}

/** Far more than any site has, and few enough to read where they're confirmed. */
const MAX_OTHERS = 50;

/** A site's addresses as someone typed or sent them, or what's wrong, and with which field. */
export function readAddresses(
  production: unknown,
  others: unknown,
):
  | { ok: true; addresses: SiteAddresses }
  | { ok: false; field: 'production' | 'others'; message: string } {
  let live: string | null = null;
  if (typeof production === 'string' && production.trim()) {
    const url = siteUrl(production);
    if (!url) {
      return {
        ok: false,
        field: 'production',
        message: `“${production.trim()}” isn’t a site address. Use the full address, starting with https://.`,
      };
    }
    live = url.href.endsWith('/') ? url.href : `${url.href}/`;
  }
  const origins = new Set<string>();
  for (const line of Array.isArray(others) ? (others as unknown[]) : []) {
    const text = typeof line === 'string' ? line.trim() : '';
    if (!text) continue;
    const url = siteUrl(text);
    if (!url) {
      return {
        ok: false,
        field: 'others',
        message: `“${text}” isn’t an address the site can be at. Use https://, or http:// on localhost.`,
      };
    }
    origins.add(url.origin);
  }
  // The live site's own is known already.
  if (live !== null) origins.delete(new URL(live).origin);
  if (origins.size > MAX_OTHERS) {
    return {
      ok: false,
      field: 'others',
      message: `List up to ${String(MAX_OTHERS)} other addresses.`,
    };
  }
  return { ok: true, addresses: { production: live, others: [...origins].sort() } };
}
