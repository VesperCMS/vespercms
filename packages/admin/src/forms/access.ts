import type { Studio } from '../app/context.tsx';

/**
 * Whether the Forms screen is here (DECISIONS.md, "Site admins build
 * forms"): for a site's admins in the cloud, and for whoever has the site on
 * their own computer. Forms are answered through the cloud, so GitHub mode
 * has no use for them.
 */
export function buildsForms({ cloud, account }: Pick<Studio, 'cloud' | 'account'>): boolean {
  return cloud ? cloud.member.role === 'admin' : account === undefined;
}

/** Whether the Forms screen is here: to build them, or to read what people send. */
export function seesForms(studio: Pick<Studio, 'cloud' | 'account'>): boolean {
  return buildsForms(studio) || studio.cloud?.submissions !== undefined;
}

/** What the lists beside the builder listen for, in place of a collection's name (entries-changed.ts). */
export const FORMS = ' forms';
