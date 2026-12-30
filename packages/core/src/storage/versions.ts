import type { FileVersion } from './types.ts';

/*
 * What a commit says about the version it made, read the same way in every
 * mode. A cloud publish is the app's bot's, so its people are in trailers
 * (`publishChangeSet`); everywhere else the commit's author is who made it.
 */

/** How many versions a page of history holds. */
export const VERSIONS_PAGE = 20;

/** A full commit ID, and nothing git or an address could read as anything else. */
export const isCommit = (value: string): boolean => /^[0-9a-f]{40}$/.test(value);

/** The values of a trailer, in order. Only the message's last paragraph holds trailers. */
function trailers(message: string, name: string): string[] {
  const last =
    message
      .trim()
      .split(/\n\s*\n/)
      .at(-1) ?? '';
  const start = `${name.toLowerCase()}:`;
  return last
    .split('\n')
    .filter((line) => line.toLowerCase().startsWith(start))
    .map((line) => line.slice(start.length).trim());
}

/** Who made a commit, what it says it did, and whether the studio made it. */
export function madeBy(
  message: string,
  author: string,
): Pick<FileVersion, 'by' | 'summary' | 'studio'> {
  const ids = trailers(message, 'Vesper-Editor');
  // Only a cloud publish: a developer's commit names its author, whoever else it credits.
  const named =
    ids.length === 0
      ? []
      : trailers(message, 'Co-authored-by').map((value) => value.replace(/\s*<[^>]*>\s*$/, ''));
  const by = named
    .map((name, i) => ({ name, ...(ids[i] ? { id: ids[i] } : {}) }))
    .filter((person) => person.name !== '');
  return {
    by: by.length > 0 ? by : [{ name: author.trim() || 'Someone' }],
    summary: message.trim().split('\n')[0]?.trim() ?? '',
    studio: ids.length > 0 || trailers(message, 'Vesper-Collection').length > 0,
  };
}
