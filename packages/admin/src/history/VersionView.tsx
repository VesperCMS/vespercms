import {
  entryName,
  type BodyFormat,
  type CollectionManifest,
  type EntryVersion,
  type FieldModel,
} from '@vespercms/core';
import { Button, InlineStatus, TextArea } from '@vespercms/ui';
import { Suspense, lazy, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useStudio } from '../app/context.tsx';
import { PastFilesContext } from '../app/file-url.tsx';
import { usePane } from '../app/pane-context.ts';
import { Screen } from '../app/Screen.tsx';
import { arrangeFields } from '../editor/arrange.ts';
import { listed } from '../editor/ClashNotice.tsx';
import { EditorContext, ValuesContext, type EditorState } from '../editor/context.tsx';
import { Field } from '../editor/Field.tsx';
import { HeadingField } from '../editor/HeadingField.tsx';
import { formStateOf, type FormState } from '../editor/reconcile.ts';
import { fieldId, keyOf } from '../editor/values.ts';
import { differences, nowValues, placeKeys } from './compare.ts';
import { NowLine } from './NowLine.tsx';
import { showVersion } from './store.ts';
import { versionDay } from './words.ts';

const BodyEditor = lazy(() =>
  import('../body/BodyEditor.tsx').then((module) => ({ default: module.BodyEditor })),
);

/** Starts the ids of an earlier version's fields, apart from those of the entry's own form. */
const SCOPE = 'version';
const NOTHING: ReadonlyMap<string, never> = new Map<string, never>();

/**
 * An entry as it was: its own fields, to be read, with what it says now under
 * each that differs. The entry's form stays in the page behind it, so nothing
 * typed there is lost. All its fields are on one page, not behind tabs, so no
 * difference is out of sight.
 */
export function PastEntry({
  collection,
  then,
  now,
  commit,
  path,
  id,
  format,
  sourceOnly,
}: {
  collection: CollectionManifest;
  then: FormState;
  /** The entry as it is now, or null where there's nothing to compare with. */
  now: FormState | null;
  commit: string;
  path: string;
  id: string;
  /** The body's syntax, or null for an entry without one. */
  format: BodyFormat | null;
  sourceOnly: boolean;
}) {
  const { manifest } = useStudio();
  const fields = useMemo(() => {
    const place = placeKeys(collection);
    const { title, main, tabs, details } = arrangeFields(collection);
    const shown = (list: readonly FieldModel[]) => list.filter((field) => !place.has(keyOf(field)));
    return {
      title,
      main: shown(main),
      groups: [...tabs, { id: 'details', label: 'Details', fields: details }]
        .map((group) => ({ ...group, fields: shown(group.fields) }))
        .filter((group) => group.fields.length > 0),
    };
  }, [collection]);
  const changed = useMemo(
    () =>
      now
        ? nowValues(collection.fields ?? [], then.values, now.values, placeKeys(collection))
        : new Map<string, never>(),
    [collection, then, now],
  );
  const editor = useMemo<EditorState>(
    () => ({
      collection,
      setValue: () => undefined,
      issues: NOTHING,
      disabled: true,
      isNew: false,
      entryId: id,
      entryPath: path,
      formId: SCOPE,
      version: { now: changed },
    }),
    [collection, id, path, changed],
  );
  const draw = (field: FieldModel) => (
    <Field key={keyOf(field)} field={field} path={[keyOf(field)]} />
  );
  const { title } = fields;
  const titleKey = title ? keyOf(title) : '';
  const titleValue = then.values[titleKey];
  return (
    <PastFilesContext.Provider value={commit}>
      <EditorContext.Provider value={editor}>
        <ValuesContext.Provider value={then.values}>
          <div data-version="" className="flex flex-col gap-6">
            {sourceOnly ? (
              <>
                <TextArea
                  label="Frontmatter (YAML)"
                  value={then.raw}
                  onChange={() => undefined}
                  rows={Math.min(24, then.raw.split('\n').length + 2)}
                  isReadOnly
                  className="font-mono"
                />
                {now && now.raw !== then.raw && (
                  <TextArea
                    label="Frontmatter now"
                    value={now.raw}
                    onChange={() => undefined}
                    rows={Math.min(24, now.raw.split('\n').length + 2)}
                    isReadOnly
                    className="font-mono"
                  />
                )}
              </>
            ) : (
              <>
                {title && (
                  <div className="flex flex-col gap-1">
                    <HeadingField
                      id={fieldId([titleKey], SCOPE)}
                      label={title.label}
                      required
                      value={typeof titleValue === 'string' ? titleValue : ''}
                      onChange={() => undefined}
                      errors={[]}
                      disabled
                      placeholder="Untitled"
                    />
                    {changed.has(titleKey) && (
                      <NowLine
                        id={`${fieldId([titleKey], SCOPE)}-now`}
                        field={title}
                        value={changed.get(titleKey)}
                      />
                    )}
                  </div>
                )}
                {fields.main.map(draw)}
              </>
            )}
            {format && (
              <Suspense
                fallback={
                  <p role="status" className="text-small text-content-muted">
                    Loading the body…
                  </p>
                }
              >
                <BodyEditor
                  id={`${SCOPE}-body`}
                  value={then.body}
                  onChange={() => undefined}
                  format={format}
                  disabled
                  entryPath={path}
                  imageFolder={manifest.site.srcDir}
                  asides={collection.asides === true}
                  comparedWith={now ? now.body : then.body}
                />
              </Suspense>
            )}
            {!sourceOnly &&
              fields.groups.map((group) => (
                <section
                  key={group.id}
                  aria-label={group.label}
                  className="mt-4 flex flex-col gap-6 border-t border-border pt-6"
                >
                  <h2 className="m-0 text-heading-3 text-content">{group.label}</h2>
                  {group.fields.map(draw)}
                </section>
              ))}
          </div>
        </ValuesContext.Provider>
      </EditorContext.Provider>
    </PastFilesContext.Provider>
  );
}

/** The bar over something from the past: its title, what it is, and the one thing to do with it. */
export function PastBar({
  title,
  words,
  back,
  children,
}: {
  title: string;
  words: string;
  back?: { label: string; onPress: () => void } | undefined;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
      <div className="flex min-w-0 flex-1 flex-col">
        {back ? (
          <Button
            variant="quiet"
            icon="back"
            className="-ml-3 min-h-8 self-start px-3"
            onPress={back.onPress}
          >
            {back.label}
          </Button>
        ) : (
          <span className="truncate font-semibold text-content">{title}</span>
        )}
        <InlineStatus busy={false} className="h-5 min-w-0">
          <span className="min-w-0 truncate">{words}</span>
        </InlineStatus>
      </div>
      {children}
    </div>
  );
}

/** An earlier version of the open entry, in place of its form. */
export function VersionView({
  collection,
  version,
  title,
  now,
  sourceOnly,
  beside,
  onRestore,
}: {
  collection: CollectionManifest;
  version: EntryVersion;
  title: string;
  /** What the entry's form holds. */
  now: FormState;
  sourceOnly: boolean;
  /** The history is beside it; without it, there's a way back to it. */
  beside: boolean;
  /** Absent for someone who may only look. */
  onRestore?: ((then: FormState) => void) | undefined;
}) {
  const pane = usePane();
  const then = useMemo(() => formStateOf(version.entry), [version]);
  const differing = useMemo(
    () => differences(collection, then, now, sourceOnly),
    [collection, then, now, sourceOnly],
  );
  const day = versionDay(version.at);
  const name = entryName(collection);
  const { format } = version.entry;
  const top = useRef<HTMLDivElement>(null);
  // Another version starts at its beginning, as another entry would.
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'end' });
  }, [version]);
  return (
    <Screen
      title={`${title}, version of ${day}`}
      hideTitle
      column
      bar={
        <PastBar
          title={title}
          words={`Version of ${day}, read only`}
          back={
            beside
              ? undefined
              : {
                  label: 'History',
                  onPress: () => {
                    showVersion(null);
                  },
                }
          }
        >
          {onRestore && differing.length > 0 && (
            <Button
              variant="primary"
              className="shrink-0"
              aria-label="Restore this version"
              onPress={() => {
                onRestore(then);
              }}
            >
              {pane ? 'Restore this version' : 'Restore'}
            </Button>
          )}
        </PastBar>
      }
    >
      <div ref={top} />
      <div className="mx-auto flex max-w-editor flex-col gap-6">
        <p className="m-0 rounded-md bg-accent-subtle px-4 py-3">
          {differing.length > 0
            ? `Different from now: ${listed(differing.map((one) => one.label))}.`
            : `This is the same as the ${name} now.`}
        </p>
        <PastEntry
          key={version.commit}
          collection={collection}
          then={then}
          now={now}
          commit={version.commit}
          path={version.entry.path}
          id={version.entry.id}
          format={
            version.entry.body === undefined
              ? null
              : format === 'md' || format === 'mdx' || format === 'mdoc'
                ? format
                : null
          }
          sourceOnly={sourceOnly}
        />
      </div>
    </Screen>
  );
}
