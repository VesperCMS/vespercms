import { cx } from '@vespercms/ui';
import type { ReactNode } from 'react';
import { FileImage } from '../app/file-url.tsx';
import type { ChangedField } from './differences.ts';
import type { Run } from './words.ts';

/** One field of an entry that would change: what the site says now, and what it will. */
export function FieldChange({ field, isNew }: { field: ChangedField; isNew: boolean }) {
  const { pictures, note } = field;
  return (
    <section aria-label={field.label} className="flex flex-col gap-2">
      <h3 className="m-0 text-label text-content">{field.label}</h3>
      <div className="divide-y divide-border rounded-md border border-border bg-surface-raised">
        {pictures && (
          <div className="flex flex-wrap gap-4 px-4 py-3">
            {pictures.before && <Picture label="On the site now" path={pictures.before} />}
            {pictures.after ? (
              <Picture
                label={isNew ? 'New' : pictures.before ? 'Will be' : 'The picture'}
                path={pictures.after}
              />
            ) : (
              <p className="m-0 text-small text-content-muted">Will have no picture</p>
            )}
          </div>
        )}
        {note !== undefined && (
          <p className="m-0 px-4 py-3 text-small text-content-muted">{note}</p>
        )}
        {field.parts.map(({ before, after }, index) => (
          <div key={index} className="divide-y divide-border">
            {before && (
              <Side label={after ? 'On the site now' : 'Will be taken out'}>
                <Words runs={before} mark="del" />
              </Side>
            )}
            {after && (
              <Side label={isNew ? 'New' : before ? 'Will say' : 'Will be added'}>
                <Words runs={after} mark="ins" />
              </Side>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Side({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="px-4 py-3">
      <p className="m-0 text-small text-content-muted">{label}</p>
      <p className="m-0 break-words whitespace-pre-wrap text-content">{children}</p>
    </div>
  );
}

function Words({ runs, mark: Mark }: { runs: readonly Run[]; mark: 'del' | 'ins' }) {
  return runs.map((run, index) =>
    run.changed ? (
      <Mark
        key={index}
        className={cx(
          Mark === 'del'
            ? 'text-content-muted line-through'
            : 'rounded-sm bg-accent-subtle underline decoration-accent decoration-2 underline-offset-4',
        )}
      >
        {run.text}
      </Mark>
    ) : (
      <span key={index}>{run.text}</span>
    ),
  );
}

function Picture({ label, path }: { label: string; path: string }) {
  return (
    <figure className="m-0 flex flex-col gap-1">
      <figcaption className="text-small text-content-muted">{label}</figcaption>
      <FileImage path={path} className="h-32 max-w-full rounded-sm object-contain" />
      <span className="text-small break-all text-content-muted">
        {path.slice(path.lastIndexOf('/') + 1)}
      </span>
    </figure>
  );
}
