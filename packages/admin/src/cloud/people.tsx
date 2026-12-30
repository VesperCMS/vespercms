import type { LivePerson } from '@vespercms/core';
import { Avatar, cx } from '@vespercms/ui';
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useStudio } from '../app/context.tsx';
import type { LivePeople } from './live.ts';

/*
 * Who else is here, in words beside their picture (DECISIONS.md, "Who's
 * here comes over one live connection"): under an item in the lists, beside
 * Preview in the open entry, and on the field they're in. It's text, never
 * a badge, and nobody is ever locked out.
 */

const NOBODY: readonly LivePerson[] = [];
const noSubscribe = () => () => undefined;

function useLive<T>(read: (live: LivePeople) => T, without: T): T {
  const live = useStudio().cloud?.live;
  return useSyncExternalStore(live?.subscribe ?? noSubscribe, () => (live ? read(live) : without));
}

/** Someone's first name, or the whole of it when someone else here shares the first. */
export function shortName(name: string, others: readonly string[]): string {
  const first = (full: string) => full.trim().split(/\s+/)[0] ?? full;
  const shared = others.some((other) => other !== name && first(other) === first(name));
  return shared ? name : first(name);
}

/** "Cal", "Cal and Nia", "Cal and 2 others". */
function named(people: readonly LivePerson[]): string {
  const names = people.map((person) =>
    shortName(
      person.user.name,
      people.map((other) => other.user.name),
    ),
  );
  if (names.length <= 2) return names.join(' and ');
  return `${names[0] ?? ''} and ${String(names.length - 1)} others`;
}

/** Each person once, whoever is editing first: they can have the entry open in two windows. */
function once(people: readonly LivePerson[]): LivePerson[] {
  const found = new Map<string, LivePerson>();
  const rank = ({ place }: LivePerson) => (place.field === undefined ? 1 : 0);
  for (const person of [...people].sort((a, b) => rank(a) - rank(b))) {
    if (!found.has(person.user.id)) found.set(person.user.id, person);
  }
  return [...found.values()].sort((a, b) => a.user.name.localeCompare(b.user.name));
}

/** Everyone else in the entry at `path`, each once. */
export function usePeopleAt(path: string): readonly LivePerson[] {
  const people = useLive((live) => live.people(), NOBODY);
  return useMemo(() => once(people.filter((person) => person.place.path === path)), [people, path]);
}

/** Who's in an entry, for its row in a list: the words, and whose pictures go beside them. */
export type RowPeople = { text: string; people: readonly LivePerson[] };

/** The rows with someone in them, by file. The same map while only their fields change, so a list isn't drawn again for each. */
export function useRowPeople(): ReadonlyMap<string, RowPeople> {
  const people = useLive((live) => live.people(), NOBODY);
  const key = JSON.stringify(people.map(({ user, place }) => [user, place.path, place.editing]));
  const latest = useRef(people);
  useEffect(() => {
    latest.current = people;
  });
  return useMemo(() => {
    const byPath = new Map<string, LivePerson[]>();
    for (const [user, path, editing] of JSON.parse(key) as [LivePerson['user'], string, boolean][])
      byPath.set(path, [
        ...(byPath.get(path) ?? []),
        { id: user.id, user, place: { path, editing } },
      ]);
    return new Map(
      [...byPath].map(([path, all]) => {
        const editing = all.filter((person) => person.place.editing);
        const shown = once(editing.length > 0 ? editing : all);
        const verb = shown.length > 1 ? 'are' : 'is';
        const doing = editing.length > 0 ? 'editing' : 'looking at this';
        return [path, { text: `${named(shown)} ${verb} ${doing}`, people: shown }];
      }),
    );
  }, [key]);
}

function Pictures({ people, size }: { people: readonly LivePerson[]; size: 20 | 24 }) {
  return people
    .slice(0, 2)
    .map(({ user }) => <Avatar key={user.id} name={user.name} src={user.avatar} size={size} />);
}

/** The line under an item in a list. */
export function RowPeopleLine({
  row,
  className,
}: {
  row: RowPeople | undefined;
  className?: string;
}) {
  if (!row) return null;
  return (
    <span className={cx('flex min-w-0 items-center gap-2 text-content-muted', className)}>
      <Pictures people={row.people} size={20} />
      <span className="min-w-0 truncate">{row.text}</span>
    </span>
  );
}

/**
 * "Cal is here too", in the open entry. On a phone the bar has no room, so
 * it's the form's first line and says the field too. The status is there
 * before anyone is, so a screen reader says who came; the field, which
 * changes as they move, isn't read out each time.
 */
export function HereToo({
  path,
  fieldLabel,
  className,
}: {
  path: string;
  /** Given in the form: the name of the field someone is in. */
  fieldLabel?: (field: string) => string | undefined;
  className?: string;
}) {
  const people = usePeopleAt(path);
  const [only] = people;
  const field = people.length === 1 && only?.place.editing ? only.place.field : undefined;
  const where = field === undefined ? undefined : fieldLabel?.(field);
  return (
    <div
      className={
        people.length > 0
          ? cx('flex items-center gap-2 text-small text-content-muted', className)
          : 'sr-only'
      }
    >
      <Pictures people={people} size={24} />
      <span>
        <span role="status">
          {people.length > 0 ? `${named(people)} ${people.length > 1 ? 'are' : 'is'} here too` : ''}
        </span>
        {where && `, in ${where}`}
      </span>
    </div>
  );
}

/** On a field's label row: who's in it, or who just changed it. `field` is `''` for the body. */
export function FieldPeople({
  path,
  field,
  className,
}: {
  path: string;
  field: string;
  className?: string;
}) {
  const people = usePeopleAt(path).filter(
    (person) => person.place.editing && person.place.field === field,
  );
  const mine = useLive((live) => {
    const here = live.here();
    return here?.path === path && here.field === field;
  }, false);
  const changedBy = useLive(
    (live) => live.changes().find((one) => one.path === path && one.field === field)?.by,
    undefined,
  );
  // A draft names who saved it but not their picture, which comes with where they are.
  const picture = useLive(
    (live) => live.people().find(({ user }) => user.id === changedBy?.id)?.user.avatar,
    undefined,
  );
  if (people.length === 0 && changedBy === undefined) return null;
  const text =
    people.length > 0
      ? `${named(people)} ${people.length > 1 ? 'are' : 'is'} editing this${mine ? ' too. You’ll choose if you both change it.' : ''}`
      : `${shortName(changedBy?.name ?? '', [])} changed this just now`;
  return (
    <span
      className={cx(
        'inline-flex items-center gap-2 text-small font-normal text-content-muted',
        className,
      )}
    >
      {people.length > 0 ? (
        <Pictures people={people} size={20} />
      ) : (
        <Avatar name={changedBy?.name ?? ''} src={picture} size={20} />
      )}
      <span>{text}</span>
    </span>
  );
}

/**
 * Tells the others where this form's editor is: in the entry at `path`, and
 * in a field while the cursor is in one. Null while there's no entry yet.
 * With forms side by side, the last to say so counts: the one just brought to
 * the front (`front`), or whichever the cursor went to since.
 */
export function useWhereIAm(
  path: string | null,
  editing: boolean,
  front: boolean,
): (field: string | null) => void {
  const live = useStudio().cloud?.live;
  const form = useRef<string | null>(null);
  const field = useRef<string | null>(null);
  const say = useCallback(
    (used: boolean) => {
      if (!live) return;
      form.current ??= crypto.randomUUID();
      live.at(
        form.current,
        path === null
          ? null
          : { path, editing, ...(field.current === null ? {} : { field: field.current }) },
        used,
      );
    },
    [live, path, editing],
  );
  useEffect(() => {
    say(false);
    return () => {
      if (form.current) live?.at(form.current, null);
    };
  }, [say, live]);
  useEffect(() => {
    if (front) say(true);
  }, [front, say]);
  return useCallback(
    (next) => {
      if (field.current === next) return;
      field.current = next;
      say(next !== null);
    },
    [say],
  );
}
