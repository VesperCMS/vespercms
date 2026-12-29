import { formatYamlSnippet, isPlainObject, type DataValue } from '@vespercms/core';
import { Button } from '@vespercms/ui';
import { useId, type Ref } from 'react';
import type { Clash } from './reconcile.ts';

/** Someone else's name, or that it was someone, at the start of a sentence. */
export const someone = (name: string | undefined) => name ?? 'Someone';

/** "Title", "Title and Summary", "Title, Summary and Body". */
export function listed(names: readonly string[]): string {
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

/**
 * What two people both changed, side by side, for the editor to choose
 * (DECISIONS.md, "Two people's edits to one entry are merged by field").
 * Saving waits until each is settled, so neither is lost unseen.
 */
export function ClashNotice({
  by,
  items,
  headingRef,
  onKeep,
  onTake,
}: {
  by: string | undefined;
  items: { key: string; label: string; clash: Clash; mine: DataValue }[];
  /** Given focus when a save is asked for while something is still to be settled. */
  headingRef: Ref<HTMLHeadingElement>;
  onKeep: (clash: Clash) => void;
  onTake: (clash: Clash) => void;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-md border border-danger bg-surface-raised p-4"
    >
      <div role="alert" className="flex flex-col gap-2">
        <h2 id={id} ref={headingRef} tabIndex={-1} className="m-0 text-heading-3 text-content">
          {someone(by)} changed this too
        </h2>
        <p className="m-0">
          You both changed {listed(items.map((item) => item.label))}. Choose which to keep. Your
          changes aren’t saved until you do.
        </p>
      </div>
      {items.map(({ key, label, clash, mine }) => (
        <div key={key} className="flex flex-col gap-3">
          <h3 className="m-0 text-label text-content">{label}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <Side title="Yours" label={label} value={mine} />
            <Side title="Theirs" label={label} value={clash.theirs} />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              aria-label={`Keep yours: ${label}`}
              onPress={() => {
                onKeep(clash);
              }}
            >
              Keep yours
            </Button>
            <Button
              aria-label={`Use theirs: ${label}`}
              onPress={() => {
                onTake(clash);
              }}
            >
              Use theirs
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}

function Side({ title, label, value }: { title: string; label: string; value: DataValue }) {
  const text = shown(value);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="m-0 text-small text-content-muted">{title}</p>
      {/* A scrolling box must be reachable by keyboard to be read (WCAG 2.1.1). */}
      <div
        role="group"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label={`${title}: ${label}`}
        className="max-h-64 overflow-auto rounded-sm border border-border bg-surface p-3 text-small break-words whitespace-pre-wrap"
      >
        {text || <span className="text-content-muted">Empty</span>}
      </div>
    </div>
  );
}

/** A value to read, not to edit: words as they are, and lists and groups as the YAML the file holds. */
function shown(value: DataValue): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.every((item) => typeof item === 'string'))
    return value.join('\n');
  if (Array.isArray(value) || isPlainObject(value)) return formatYamlSnippet(value).trimEnd();
  return value instanceof Date
    ? value.toISOString().replace(/T00:00:00\.000Z$/, '')
    : String(value);
}
