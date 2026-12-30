import type { StudioApi } from './api.ts';

/**
 * What deleting a file means here, and what brings it back: a draft in the
 * cloud, a publish in GitHub mode, or a file on this computer.
 */
export function deleteWords(
  where: { api: Pick<StudioApi, 'publishesOnSave'>; cloud?: unknown },
  what: string,
): string {
  if (where.cloud)
    return `This deletes ${what} in a draft. It leaves the site when the draft is published.`;
  if (where.api.publishesOnSave())
    return `This deletes ${what} now. It leaves the site when it’s next built, and its history on GitHub can bring it back.`;
  return `This deletes ${what} from this computer; git can bring it back.`;
}
