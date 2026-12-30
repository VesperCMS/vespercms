import {
  formatYamlSnippet,
  parseYamlSnippet,
  type DataValue,
  type FieldModel,
  type FieldOption,
} from '@vespercms/core';
import { MultiCombobox, RadioGroup, Select, Switch, cx } from '@vespercms/ui';
import { useEffect, useState } from 'react';
import { useEditor } from '../editor/context.tsx';
import type { ValuePath } from '../editor/values.ts';
import type { WidgetProps } from '../types.ts';
import { useBlankWhenEmpty } from './blank-date.ts';

/*
 * The simple built-in widgets (spec §6.3.2). Each follows the custom widget
 * contract: the control takes `id`, `aria-describedby` and `aria-invalid`,
 * and the editor renders the label. None of them validate.
 */

/** Native inputs share the ui kit's control look. */
export const inputClass = cx(
  'min-h-10 w-full rounded-md border border-border-strong bg-surface-raised px-3 py-2 text-body text-content placeholder:text-content-muted',
  'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus',
  'focus-visible:ring-6 focus-visible:ring-(color:--glow-focus)',
  'aria-[invalid=true]:border-danger disabled:opacity-60',
);

/** Clearing an optional field removes its key; a required one keeps `''` so the schema can say why. */
function emptyAs(field: FieldModel): '' | undefined {
  return field.required ? '' : undefined;
}

function textProps(props: WidgetProps<string>) {
  const { onChange, field, id, describedBy, invalid, disabled } = props;
  // A file can hold a number where the schema expects text; show it rather than hide it.
  const value: unknown = props.value;
  return {
    id,
    value:
      typeof value === 'string'
        ? value
        : typeof value === 'number' || typeof value === 'boolean'
          ? String(value)
          : '',
    onChange: (event: { target: { value: string } }) => {
      onChange(event.target.value === '' ? emptyAs(field) : event.target.value);
    },
    'aria-describedby': describedBy,
    'aria-invalid': invalid || undefined,
    'aria-required': field.required || undefined,
    disabled,
    placeholder: field.placeholder,
    autoComplete: field.autocomplete,
    className: inputClass,
  };
}

export function TextWidget(props: WidgetProps<string>) {
  return <input type="text" {...textProps(props)} />;
}

export function EmailWidget(props: WidgetProps<string>) {
  const input = textProps(props);
  return (
    <input type="email" inputMode="email" {...input} autoComplete={input.autoComplete ?? 'email'} />
  );
}

export function TextAreaWidget(props: WidgetProps<string>) {
  const rows = props.field.widget === 'markdown' ? 8 : 3;
  return <textarea rows={rows} {...textProps(props)} className={cx(inputClass, 'resize-y')} />;
}

export function NumberWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
}: WidgetProps<number>) {
  // The text is kept separately so "1." or "-" can be typed on the way to a number.
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const c = field.constraints;
  return (
    <input
      id={id}
      type="number"
      inputMode={c?.integer ? 'numeric' : 'decimal'}
      value={text}
      min={c?.min}
      max={c?.max}
      step={c?.step ?? (c?.integer ? 1 : 'any')}
      onChange={(event) => {
        setText(event.target.value);
        if (event.target.value === '') onChange(undefined);
        else if (Number.isFinite(event.target.valueAsNumber)) onChange(event.target.valueAsNumber);
      }}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-required={field.required || undefined}
      disabled={disabled}
      className={cx(inputClass, 'max-w-48')}
    />
  );
}

/** A value the file leaves out shows as the schema's default, which is what the site reads. */
export function SwitchWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
}: WidgetProps<boolean>) {
  return (
    <Switch
      id={id}
      isSelected={(value ?? field.default) === true}
      onChange={onChange}
      isDisabled={disabled}
      isInvalid={invalid}
      aria-labelledby={`${id}-label`}
      aria-describedby={describedBy}
    >
      {null}
    </Switch>
  );
}

/** YYYY-MM-DD of a date as stored: date-only values are midnight UTC (YAML timestamps). */
function dateText(value: DataValue): string {
  if (value instanceof Date && !Number.isNaN(value.getTime()))
    return value.toISOString().slice(0, 10);
  if (typeof value === 'string') return value.slice(0, 10);
  return '';
}

/**
 * A calendar date. The value keeps its type: a Date stays a Date (written
 * back as `2026-10-17`), and a quoted string stays a string.
 */
export function DateWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
}: WidgetProps<Date | string>) {
  const text = dateText(value);
  const blank = useBlankWhenEmpty(text);
  return (
    <input
      id={id}
      type="date"
      value={text}
      {...blank}
      onChange={(event) => {
        const text = event.target.value;
        if (text === '')
          onChange(emptyAs(field) === '' && typeof value === 'string' ? '' : undefined);
        else onChange(typeof value === 'string' ? text : new Date(`${text}T00:00:00.000Z`));
      }}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-required={field.required || undefined}
      disabled={disabled}
      className={cx(inputClass, 'max-w-56')}
    />
  );
}

/**
 * A time of day (`fields.time()`): the browser's time picker, which shows
 * the editor's own clock (6:00 PM in the US), over a value stored as 24-hour
 * "18:00". Seconds are never asked for.
 */
export function TimeWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
}: WidgetProps<string>) {
  const text = typeof value === 'string' ? value : '';
  const blank = useBlankWhenEmpty(text);
  return (
    <input
      id={id}
      type="time"
      step={60}
      value={text}
      {...blank}
      onChange={(event) => {
        const next = event.target.value;
        onChange(next === '' ? emptyAs(field) : next.slice(0, 5));
      }}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-required={field.required || undefined}
      disabled={disabled}
      className={cx(inputClass, 'max-w-40')}
    />
  );
}

function optionsOf(field: FieldModel): FieldOption[] {
  return field.constraints?.options ?? field.children?.[0]?.constraints?.options ?? [];
}

/** "None", first among an optional choice's options: choosing it removes the key. */
const NO_CHOICE = '';

/**
 * A choice's options, value and change, with a way to leave it empty where
 * the field may be: radio buttons and lists otherwise can't be cleared once
 * something is chosen. A field with a default is never empty on the site, so
 * it isn't offered there.
 */
export function clearableChoice<T extends { value: string; label: string }>(
  field: FieldModel,
  options: T[],
  value: string | null,
  onChange: (value: string | undefined) => void,
) {
  const clears =
    !field.required &&
    field.default === undefined &&
    !field.defaultDynamic &&
    !options.some((option) => option.value === NO_CHOICE);
  if (!clears) {
    return {
      options,
      value,
      onChange: (next: string | null) => {
        onChange(next ?? undefined);
      },
    };
  }
  const taken = options.some((option) => option.label.toLowerCase() === 'none');
  return {
    options: [{ value: NO_CHOICE, label: taken ? 'Not set' : 'None' }, ...options],
    value: value ?? NO_CHOICE,
    onChange: (next: string | null) => {
      onChange(next === null || next === NO_CHOICE ? undefined : next);
    },
  };
}

export function SelectWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
}: WidgetProps<string>) {
  const choice = clearableChoice(field, optionsOf(field), value ?? null, onChange);
  return (
    <Select
      id={id}
      aria-labelledby={`${id}-label`}
      aria-describedby={describedBy}
      {...choice}
      isInvalid={invalid}
      isDisabled={disabled}
    />
  );
}

/** Up to four options, all visible. Rendered inside the field's fieldset, which names it. */
export function RadioWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
}: WidgetProps<string>) {
  const choice = clearableChoice(field, optionsOf(field), value ?? null, onChange);
  return (
    <RadioGroup
      id={id}
      aria-labelledby={`${id}-label`}
      aria-describedby={describedBy}
      {...choice}
      isInvalid={invalid}
      isDisabled={disabled}
      orientation={choice.options.length <= 3 ? 'horizontal' : 'vertical'}
    />
  );
}

/** A list of strings: type and press Enter to add, each with a named remove button. */
export function TagsWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
}: WidgetProps<string[]>) {
  const values = Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
  const options = optionsOf(field);
  const multiple = field.children?.[0]?.kind === 'enum';
  return (
    <MultiCombobox
      id={id}
      aria-labelledby={`${id}-label`}
      aria-describedby={describedBy}
      options={multiple ? options : values.map((v) => ({ value: v, label: v }))}
      values={values}
      onChange={(next) => {
        onChange(next.length === 0 && !field.required ? undefined : next);
      }}
      allowsCustomValue={!multiple}
      itemName={multiple ? 'option' : 'tag'}
      isInvalid={invalid}
      isDisabled={disabled}
    />
  );
}

/**
 * The raw field (spec §6.3 step 4): any value Vesper can't map to a control,
 * edited as a small YAML snippet and parsed the way Astro parses it. The
 * text is kept while it's invalid, so nothing typed is lost.
 */
export function RawWidget({
  value,
  onChange,
  field,
  id,
  describedBy,
  invalid,
  disabled,
  path,
}: WidgetProps<DataValue> & { path: ValuePath }) {
  const { unreadable } = useEditor();
  const [text, setText] = useState(() => formatYamlSnippet(value));
  const [problem, setProblem] = useState<string | null>(null);
  const problemId = `${id}-yaml`;
  // Text that can't be read never reaches the entry's values, so the editor is
  // told: it's unsaved, and a save would otherwise go ahead without it.
  const at = JSON.stringify(path);
  useEffect(() => {
    if (problem === null || !unreadable) return;
    unreadable(id, JSON.parse(at) as ValuePath);
    return () => {
      unreadable(id, null);
    };
  }, [problem, unreadable, id, at]);
  return (
    <>
      <textarea
        id={id}
        rows={Math.min(12, Math.max(3, text.split('\n').length + 1))}
        value={text}
        spellCheck={false}
        onChange={(event) => {
          setText(event.target.value);
          const parsed = parseYamlSnippet(event.target.value);
          if (parsed.ok) {
            setProblem(null);
            onChange(parsed.value);
          } else {
            setProblem(parsed.message);
          }
        }}
        aria-describedby={[describedBy, `${id}-raw`, problem ? problemId : undefined]
          .filter(Boolean)
          .join(' ')}
        aria-invalid={invalid || problem !== null || undefined}
        aria-required={field.required || undefined}
        disabled={disabled}
        className={cx(inputClass, 'resize-y font-mono text-small')}
      />
      <p id={`${id}-raw`} className="text-small text-content-muted">
        Edited as YAML
        {field.unknownReason
          ? `: Vesper has no control for this ${field.unknownReason} field.`
          : '.'}
      </p>
      {problem && (
        <p id={problemId} className="text-small text-danger">
          {problem}
        </p>
      )}
    </>
  );
}
