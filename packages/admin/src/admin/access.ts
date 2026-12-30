import type { Studio } from '../app/context.tsx';

/**
 * Whether Admin is here: the site's own settings, for its admins in the
 * cloud. On a computer or in GitHub mode there's nobody to manage, so it's
 * absent (spec §6.9).
 */
export function seesAdmin({ cloud }: Pick<Studio, 'cloud'>): boolean {
  return cloud?.people !== undefined;
}
