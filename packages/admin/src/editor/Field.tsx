import { conditionMet, type A11yNote, type DataValue, type FieldModel } from '@vespercms/core';
import { cx, OptionalMark } from '@vespercms/ui';
import { Component, memo, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useStudio } from '../app/context.tsx';
import type { WidgetProps } from '../types.ts';
import { builtinWidget } from '../widgets/registry.ts';
import { FieldPeople } from '../cloud/people.tsx';
import { FieldNotes } from '../a11y/FieldNotes.tsx';
import { NowLine } from '../history/NowLine.tsx';
import { idScope, useEditor, useEntryValues } from './context.tsx';
import { fieldId, getIn, pathKey, type ValuePath } from './values.ts';
import { widgetDates } from './widget-dates.ts';

export type FieldProps = {
  field: FieldModel;
  /** Where the value lives in the entry (concrete indexes for array items). */
  path: ValuePath;
  /** Replaces the field's label, e.g. "Speaker 2" for an array item. */
  label?: string;
  /**
   * A list item. An item of objects or images sits in its row's panel, which
   * names and frames it, so its legend is for screen readers only. An item is
   * never marked optional: it exists or it doesn't. A `line` is one of a
   * list edited as lines (widgets/lines.ts), whose frame it fills.
   */
  item?: 'row' | 'inline' | 'line';
  /** A top-level object or list is a section, except where the place already has its own heading (Details). */
  asSection?: boolean;
};

/**
 * One field: its label, help and error text, and the widget that edits it
 * (spec §6.3.3: the editor renders the label, the widget the control).
 * Group widgets (objects, lists, choices) render as a fieldset whose legend
 * is the label. Errors are linked to the control with aria-describedby.
 */
export function Field(props: FieldProps) {
  return props.field.showWhen ? <ConditionalField {...props} /> : <FieldWithValue {...props} />;
}

/**
 * A field with `showWhen`: drawn only while its sibling holds the value, and
 * kept in the entry while it isn't (hiding never deletes). A status beside
 * it, always in the page, tells screen reader users when it comes and goes,
 * since it changes below the control they're using (DECISIONS.md, "Fields
 * can show only when a sibling has a value").
 */
function ConditionalField(props: FieldProps) {
  const values = useEntryValues();
  const { field, path } = props;
  const condition = field.showWhen;
  const sibling = condition ? getIn(values, [...path.slice(0, -1), condition.field]) : null;
  const shown = condition ? conditionMet(condition, sibling) : true;
  const was = useRef(shown);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    setMessage(shown ? `${field.label} is shown.` : `${field.label} is hidden.`);
  }, [shown, field.label]);
  return (
    <>
      <p role="status" className="sr-only">
        {message}
      </p>
      {shown && <FieldWithValue {...props} />}
    </>
  );
}

type FieldBodyProps = FieldProps & {
  value: DataValue;
  errors: readonly string[];
  allNotes: readonly A11yNote[];
};

const NO_ERRORS: readonly string[] = [];
const NO_NOTES: readonly A11yNote[] = [];

/**
 * Reads what's this field's own out of the entry, and nothing more: every
 * field does this on every key, and only one whose value, problems or notes
 * changed is drawn again (DECISIONS.md, "A key draws again only the field
 * it's typed in").
 */
function FieldWithValue(props: FieldProps) {
  const editor = useEditor();
  const values = useEntryValues();
  const key = pathKey(props.path);
  return (
    <FieldBody
      {...props}
      value={getIn(values, props.path)}
      errors={editor.issues.get(key) ?? NO_ERRORS}
      allNotes={editor.notes?.get(key) ?? NO_NOTES}
    />
  );
}

/** Paths are written anew on each render, so they're compared by what they say. */
function sameField(before: FieldBodyProps, after: FieldBodyProps): boolean {
  return (
    before.value === after.value &&
    before.field === after.field &&
    before.label === after.label &&
    before.item === after.item &&
    before.asSection === after.asSection &&
    before.errors === after.errors &&
    before.allNotes === after.allNotes &&
    before.path.length === after.path.length &&
    before.path.every((segment, i) => segment === after.path[i])
  );
}

const FieldBody = memo(function FieldBody({
  field,
  path,
  label,
  item,
  asSection = true,
  value: current,
  errors,
  allNotes,
}: FieldBodyProps) {
  const editor = useEditor();
  const { widgets, widgetContent } = useStudio();
  const id = fieldId(path, idScope(editor));
  const Custom = field.widget ? widgets[field.widget] : undefined;
  const builtin = builtinWidget(field);
  // Notes about a child the widget draws its own control for (an image's alt
  // text) are shown by the widget, beside that control.
  const childControls = Custom ? undefined : builtin.childControls;
  const notes = allNotes.filter((note) => {
    const child = note.target.kind === 'field' ? note.target.path[path.length] : undefined;
    return !(typeof child === 'string' && childControls && child in childControls);
  });
  const helpId = field.description ? `${id}-help` : undefined;
  const errorId = errors.length > 0 ? `${id}-error` : undefined;
  const notesId = notes.length > 0 ? `${id}-a11y` : undefined;
  const now = editor.version?.now;
  const nowId = now?.has(pathKey(path)) ? `${id}-now` : undefined;
  const describedBy = [helpId, errorId, notesId, nowId].filter(Boolean).join(' ') || undefined;

  const props: WidgetProps & { path: ValuePath } = {
    value: current,
    onChange: (value) => {
      editor.setValue(path, value as never);
    },
    field,
    id,
    describedBy,
    invalid: errors.length > 0,
    disabled: editor.disabled || field.readOnly === true,
    content: widgetContent,
    path,
  };

  const own = item === 'row' ? { ...props, inRow: true } : props;
  // A site's widget may hand back dates as text; they're stored as the date control stores them.
  const custom: typeof props = {
    ...props,
    onChange: (value) => {
      editor.setValue(path, widgetDates(field, value, current) as never);
    },
  };
  const control = Custom ? (
    <WidgetBoundary fallback={<builtin.component {...own} />} name={field.widget ?? ''}>
      <Suspense fallback={<p className="text-small text-content-muted">Loading…</p>}>
        <Custom {...custom} />
      </Suspense>
    </WidgetBoundary>
  ) : (
    <builtin.component {...own} />
  );

  const text = label ?? field.label;
  // Most fields are required, so the few that aren't say so (DECISIONS.md,
  // "The studio marks what's optional"). A switch is never empty, so it's never optional.
  const mark =
    !field.required && !item && field.kind !== 'boolean' && field.readOnly !== true ? (
      <OptionalMark />
    ) : null;
  const help = helpId ? (
    <p id={helpId} className="text-small text-content-muted">
      {field.description}
    </p>
  ) : null;
  const error = errorId ? (
    <p id={errorId} className="text-small text-danger">
      {errors.join(' ')}
    </p>
  ) : null;
  // Someone else in this field: said on the entry's own top-level fields.
  const people =
    path.length === 1 && !editor.idPrefix && !editor.version ? (
      <FieldPeople path={editor.entryPath} field={String(path[0])} />
    ) : null;
  const nowLine = nowId ? (
    <NowLine id={nowId} field={field} value={now?.get(pathKey(path))} />
  ) : null;
  const noteList = notesId ? <FieldNotes id={notesId} notes={notes} /> : null;

  if (!Custom && builtin.group) {
    const section = builtin.section && path.length === 1 && asSection && !editor.idPrefix && !item;
    // Objects inside the form are set off by an indent guide, never a frame (spec §10.2).
    const guided =
      builtin.section &&
      (field.kind === 'object' || field.kind === 'union') &&
      !section &&
      item !== 'row';
    const fieldset = (
      <fieldset
        aria-describedby={describedBy}
        className={cx(
          'flex min-w-0 flex-col gap-2',
          section && 'gap-3',
          guided && 'border-l border-border pl-4',
          builtin.group === 'boxed' && !item && 'rounded-md border border-border p-4',
        )}
      >
        <legend
          id={`${id}-label`}
          tabIndex={-1}
          className={cx(
            'mb-1 outline-none',
            // The row above it shows the item's name; screen readers still hear the group's.
            item === 'row' ? 'sr-only' : 'text-label text-content',
          )}
        >
          {section ? (
            <h2 className="text-heading-3 text-content">
              {text}
              {mark}
            </h2>
          ) : (
            <>
              {text}
              {mark}
            </>
          )}
        </legend>
        {people}
        {help}
        {control}
        {nowLine}
        {error}
        {noteList}
      </fieldset>
    );
    // A section starts after a hairline, with more space above it than between fields.
    return section ? <div className="mt-4 border-t border-border pt-6">{fieldset}</div> : fieldset;
  }
  if (item === 'line') {
    return (
      <div className="min-w-0">
        <label id={`${id}-label`} htmlFor={id} className="sr-only">
          {text}
        </label>
        {control}
        {(nowLine ?? error ?? noteList) && (
          <div className="flex flex-col gap-1 px-3 pb-2">
            {nowLine}
            {error}
            {noteList}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <label id={`${id}-label`} htmlFor={id} className="text-label text-content">
          {text}
          {mark}
        </label>
        {people}
      </div>
      {control}
      {nowLine}
      {help}
      {error}
      {noteList}
    </div>
  );
}, sameField);

/**
 * A custom widget that throws falls back to the built-in control for the
 * field, with a note, instead of taking the whole editor down.
 */
class WidgetBoundary extends Component<
  { fallback: ReactNode; name: string; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <p className="text-small text-content-muted">
          The “{this.props.name}” control couldn’t load, so this is a plain one.
        </p>
        {this.props.fallback}
      </>
    );
  }
}
