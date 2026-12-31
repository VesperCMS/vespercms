/*
 * Which Vesper a site is built with, and the newer one it's offered
 * (DECISIONS.md, "A site's Vesper version is in its Admin"). The hosted
 * studio is the same for every site; what a site installs is what its pages
 * are built with.
 */

/** A release of the `vespercms` package, as its changelog has it. */
export type VesperRelease = {
  version: string;
  /** One sentence or two each, as Markdown with nothing but `code` in it. */
  notes: string[];
};

export type SiteUpdates = {
  /** What the live site says it was built with; null while nothing says. */
  version: string | null;
  /** The newest release offered to this site, or null when it has that or a newer one. */
  offered: {
    version: string;
    releasedAt: string;
    /** All that's new since the site's own. */ notes: string[];
  } | null;
  /** Whether Vesper can put another version in this site by itself. */
  can: boolean;
  /** The version before the last update, which the site can go back to. */
  back: string | null;
  /** The update under way, or what became of the last one. */
  run: UpdateRun | null;
};

/** What an update does, in order. Nothing is public before `publish`. */
export const UPDATE_STEPS = ['copy', 'before', 'after', 'compare', 'publish', 'live'] as const;
export type UpdateStep = (typeof UPDATE_STEPS)[number];

/** A page that reads differently with the other version. */
export type PageDifference = {
  /** Its address on the site, such as `/hours/`. */
  page: string;
  /** Its words around the first difference; null where there's no such page. */
  before: string | null;
  after: string | null;
};

export type UpdateReport = {
  pages: number;
  /** How many read the same, to the word. */
  same: number;
  /** How many don't, or are only there with one of the versions. */
  changes: number;
  /** The first of those. */
  changed: PageDifference[];
};

export type UpdateRun = {
  from: string;
  to: string;
  startedAt: string;
  /** Who asked for it. */
  by: string | null;
  /**
   * `asks`: it builds, and some pages read differently, so an admin decides.
   * `stopped`: it went no further than `step`, and `message` says why.
   * `undone`: it was published, the site's host couldn't build it, and the
   * old version is back.
   */
  state: 'running' | 'asks' | 'done' | 'stopped' | 'undone';
  step: UpdateStep;
  report: UpdateReport | null;
  message: string | null;
  /** The end of what the build said, for a developer. */
  said: string | null;
  /** The host's own report. */
  url: string | null;
};

/** `POST /settings/updates`: the version offered, or the one to go back to. */
export type UpdateRequest = { to: string };
/** `POST /settings/updates/answer`: whether an update that asks goes live. */
export type UpdateAnswer = { publish: boolean };

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Whether it's a version as npm writes one, which is also safe to put in a command. */
export const isVersion = (text: string): boolean => text.length <= 64 && VERSION.test(text);

/** Below 0 when `a` is older than `b`, by semver's rules. One that can't be read is the oldest. */
export function compareVersions(a: string, b: string): number {
  const [left, right] = [VERSION.exec(a), VERSION.exec(b)];
  if (!left || !right) return Number(left !== null) - Number(right !== null);
  for (const part of [1, 2, 3]) {
    const order = Number(left[part]) - Number(right[part]);
    if (order !== 0) return order;
  }
  const [before, after] = [left[4], right[4]];
  // A release comes after its own prereleases.
  if (before === undefined || after === undefined)
    return Number(before === undefined) - Number(after === undefined);
  const [mine, theirs] = [before.split('.'), after.split('.')];
  for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
    const [x, y] = [mine[i], theirs[i]];
    if (x === undefined || y === undefined)
      return Number(x !== undefined) - Number(y !== undefined);
    if (x === y) continue;
    const [m, n] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (m && n) return Number(x) - Number(y);
    // Numbers come before words.
    if (m !== n) return m ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/**
 * The releases in a changelog as changesets writes it, newest first as it
 * has them. Lines that only say another package moved are left out.
 */
export function readChangelog(text: string): VesperRelease[] {
  const releases: VesperRelease[] = [];
  let note: string[] | null = null;
  const end = () => {
    const words = (note ?? []).join(' ').replace(/\s+/g, ' ').trim();
    note = null;
    if (words && !words.startsWith('Updated dependencies')) releases.at(-1)?.notes.push(words);
  };
  for (const line of text.split(/\r?\n/)) {
    const version = /^## (\S+)\s*$/.exec(line)?.[1];
    if (version !== undefined) {
      end();
      releases.push({ version, notes: [] });
    } else if (line.startsWith('#')) end();
    else if (line.startsWith('- ')) {
      end();
      note = [line.slice(2).replace(/^[0-9a-f]{7,40}: /, '')];
    } else if (note) note.push(line.trim());
  }
  end();
  return releases;
}
