import type { StudioApi } from './api.ts';

/**
 * What deleting something means here, and where it's found again: a draft in
 * the cloud, a publish in GitHub mode, or a file on this computer.
 */
export function deleteWords(
  where: { api: Pick<StudioApi, 'publishesOnSave'>; cloud?: unknown },
  what: string,
  keepsHistory: boolean,
): string {
  const back = keepsHistory
    ? ' To bring it back later, choose Deleted in the list’s Show menu.'
    : '';
  if (where.cloud)
    return `This deletes ${what} in a draft. It leaves the site when the draft is published.${back}`;
  if (where.api.publishesOnSave())
    return `This deletes ${what} now. It leaves the site when it’s next built.${back}`;
  return `This deletes ${what} from this computer; git can bring it back.`;
}
