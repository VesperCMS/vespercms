import { use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Autocomplete,
  Button as RACButton,
  CheckboxButton,
  CheckboxField,
  ComboBox as RACComboBox,
  ComboBoxStateContext,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  RadioButton,
  RadioField,
  RadioGroup as RACRadioGroup,
  Select as RACSelect,
  SelectValue,
  SwitchButton,
  SwitchField,
  Tag,
  TagGroup,
  TagList,
  TextField as RACTextField,
  type CheckboxFieldProps,
  type Key,
  type SwitchFieldProps,
  useFilter,
} from 'react-aria-components';
import { Icon } from './Icon.tsx';
import { Chevron, listPopoverClass } from './overlays.tsx';
import {
  cx,
  fieldControl,
  FieldHelp,
  FieldLabel,
  focusRing,
  type FieldTextProps,
} from './shared.tsx';

export type Option = {
  value: string;
  label: string;
  /** Decorative content before the label, such as a colour swatch. Hidden from assistive tech. */
  prefix?: ReactNode;
  /** A radio button's second line: what choosing it means. */
  hint?: string;
};

/**
 * An option in an open list. The chosen one is the current item: a tick,
 * accent-subtle and its halo (glow-selected); aria-selected says it in words.
 */
const listBoxItem = cx(
  'group flex min-h-9 cursor-default items-center gap-2 rounded-md px-3 py-1 text-body text-content outline-none',
  'data-[focused]:bg-accent-subtle data-[selected]:bg-accent-subtle data-[selected]:shadow-glow-selected',
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-solid data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-focus',
);
const popover = cx('min-w-[var(--trigger-width)]', listPopoverClass);

/** The chosen option's tick; hidden from assistive tech, which hears "selected". */
function Tick() {
  return (
    <Icon
      name="check"
      size={16}
      className="invisible ml-auto text-accent group-data-[selected]:visible"
    />
  );
}

type ChoiceProps = FieldTextProps & {
  options: Option[];
  isDisabled?: boolean;
  isInvalid?: boolean;
  className?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  id?: string;
};

export type SelectProps = ChoiceProps & {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
};

export function Select({
  label,
  description,
  errorMessage,
  options,
  value,
  onChange,
  placeholder,
  className,
  ...props
}: SelectProps) {
  return (
    <RACSelect
      {...props}
      value={value}
      onChange={(key) => {
        onChange(key === null ? null : String(key));
      }}
      placeholder={placeholder ?? 'Choose…'}
      className={cx('flex flex-col gap-2', className)}
    >
      <FieldLabel label={label} />
      <RACButton
        className={cx(fieldControl, 'flex items-center justify-between text-left', focusRing)}
      >
        {/* The chosen option's words only: its tick belongs to the open list. */}
        <SelectValue className="truncate data-[placeholder]:text-content-muted">
          {({ isPlaceholder, selectedText, defaultChildren }) =>
            isPlaceholder ? defaultChildren : selectedText
          }
        </SelectValue>
        <Chevron />
      </RACButton>
      <FieldHelp description={description} errorMessage={errorMessage} />
      <Popover className={popover}>
        <ListBox className="max-h-72 overflow-auto outline-none" items={options}>
          {(option) => (
            <ListBoxItem id={option.value} textValue={option.label} className={listBoxItem}>
              {option.label}
              <Tick />
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </RACSelect>
  );
}

export type ComboboxProps = ChoiceProps & {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  /** Offers to add what was typed, as the list's last row, unless an option has that name already. */
  onCreate?: (text: string) => void;
  /**
   * What an open list with no options says, such as "Loading…". The list then
   * stays open while it's empty, so options that arrive late still show.
   */
  emptyText?: string;
};

/** The row that adds what was typed: no option's value starts with a control character. */
const CREATE = '\u0000create';

/**
 * Keeps the field's words the chosen option's name when that arrives or
 * changes. React Aria does so only while the field hasn't focus, and a dialog
 * gives it focus before its options load. What someone typed is left alone.
 */
function FollowName({ value, name }: { value: string | null; name: string | undefined }) {
  const state = use(ComboBoxStateContext);
  const last = useRef({ value, name });
  useEffect(() => {
    const before = last.current;
    last.current = { value, name };
    if (!state || name === undefined || before.value !== value || before.name === name) return;
    if (state.inputValue === (before.name ?? '')) state.setInputValue(name);
  }, [state, value, name]);
  return null;
}

/**
 * Search plus single selection (references, icons). Filters as the person
 * types. An option's `prefix` sits before its words in the list, and the
 * chosen option's before its words in the field.
 */
export function Combobox({
  label,
  description,
  errorMessage,
  options,
  value,
  onChange,
  placeholder,
  className,
  onCreate,
  emptyText,
  ...props
}: ComboboxProps) {
  const selected = options.find((option) => option.value === value);
  const chosen = selected?.prefix;
  const [typed, setTyped] = useState('');
  const { contains } = useFilter({ sensitivity: 'base' });
  const text = typed.trim();
  const same = (name: string) => name.toLocaleLowerCase() === text.toLocaleLowerCase();
  const creates = onCreate !== undefined && text !== '' && !options.some((o) => same(o.label));
  const items = useMemo<Option[]>(
    () => (creates ? [...options, { value: CREATE, label: text }] : options),
    [creates, options, text],
  );
  return (
    <RACComboBox
      {...props}
      defaultItems={items}
      value={value}
      onChange={(key) => {
        if (key === CREATE) onCreate?.(text);
        else onChange(key === null ? null : String(key));
      }}
      // A list that's empty while someone types, as one still loading is, would
      // otherwise close for good.
      allowsEmptyCollection={emptyText !== undefined || onCreate !== undefined}
      // The added row reaches React Aria's list one render after the typing that
      // made it, so this list stays open while it's empty too.
      {...(onCreate
        ? {
            onInputChange: setTyped,
            // Kept whatever is typed, so the count read out doesn't drop to none and back on every key.
            defaultFilter: (name: string, input: string) =>
              name === CREATE || contains(name, input),
          }
        : {})}
      menuTrigger="focus"
      // `isRequired` is said with aria-required only: the browser's own check
      // would mark the field invalid on blur, before the schema has a say.
      validationBehavior="aria"
      className={cx('group/combobox flex flex-col gap-2', className)}
    >
      <FollowName value={value} name={selected?.label} />
      <FieldLabel label={label} />
      <div className="relative">
        {chosen && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 group-data-[disabled]/combobox:opacity-60"
          >
            {chosen}
          </span>
        )}
        <Input
          placeholder={placeholder}
          className={cx(fieldControl, 'pr-10', chosen ? 'pl-10' : undefined)}
        />
        <RACButton
          aria-label="Show options"
          className={cx(
            'absolute inset-y-0 right-0 flex items-center rounded-md px-3 text-content-muted',
            focusRing,
          )}
        >
          <Chevron />
        </RACButton>
      </div>
      <FieldHelp description={description} errorMessage={errorMessage} />
      <Popover className={popover}>
        <ListBox
          className="max-h-72 overflow-auto outline-none"
          renderEmptyState={() => (
            <p className="px-3 py-2 text-label text-content-muted">
              {emptyText ?? 'Type a name to add it.'}
            </p>
          )}
        >
          {(option: Option) =>
            option.value === CREATE ? (
              <ListBoxItem
                id={CREATE}
                textValue={CREATE}
                aria-label={`Add “${option.label}”`}
                className={listBoxItem}
              >
                <Icon name="add" size={18} className="shrink-0 text-content-muted" />
                <span className="min-w-0 truncate">Add “{option.label}”</span>
              </ListBoxItem>
            ) : (
              <ListBoxItem id={option.value} textValue={option.label} className={listBoxItem}>
                {option.prefix && (
                  <span aria-hidden="true" className="flex shrink-0">
                    {option.prefix}
                  </span>
                )}
                {option.label}
                <Tick />
              </ListBoxItem>
            )
          }
        </ListBox>
      </Popover>
    </RACComboBox>
  );
}

export type MultiComboboxProps = Omit<ChoiceProps, 'options'> & {
  options: Option[];
  values: string[];
  onChange: (values: string[]) => void;
  /** Tags: anything typed can be added, not only listed options. */
  allowsCustomValue?: boolean;
  /** What to call a selected item in remove-button names, e.g. "tag". */
  itemName?: string;
};

/**
 * Search plus multiple selection (tags, multi references). Chosen items are
 * a tag list, each with a named remove button. Backspace in the empty search
 * removes the last one.
 */
export function MultiCombobox({
  label,
  description,
  errorMessage,
  options,
  values,
  onChange,
  allowsCustomValue = false,
  itemName = 'item',
  className,
  isDisabled,
  isInvalid,
  ...props
}: MultiComboboxProps) {
  const [input, setInput] = useState('');
  const byValue = useMemo(() => new Map(options.map((o) => [o.value, o])), [options]);
  const available = options.filter((o) => !values.includes(o.value));
  const add = (value: string) => {
    const trimmed = value.trim();
    if (trimmed === '' || values.includes(trimmed)) return;
    if (!allowsCustomValue && !byValue.has(trimmed)) return;
    onChange([...values, trimmed]);
    setInput('');
  };
  const labelOf = (value: string) => byValue.get(value)?.label ?? value;

  return (
    <div
      className={cx('flex flex-col gap-2', className)}
      // React Aria owns the input's key handling, so free-text entry and
      // Backspace-to-remove are caught on the way down. An option highlighted
      // in the list (aria-activedescendant) is left for React Aria to choose.
      onKeyDownCapture={(event) => {
        if (!(event.target instanceof HTMLInputElement)) return;
        // The input's live value: state may lag a keystroke behind.
        const typed = event.target.value;
        if (
          event.key === 'Enter' &&
          allowsCustomValue &&
          typed.trim() !== '' &&
          !event.target.getAttribute('aria-activedescendant')
        ) {
          event.preventDefault();
          event.stopPropagation();
          add(typed);
        }
        if (event.key === 'Backspace' && typed === '' && values.length > 0) {
          onChange(values.slice(0, -1));
        }
      }}
    >
      <RACComboBox
        {...props}
        items={available.filter((o) => o.label.toLowerCase().includes(input.toLowerCase()))}
        inputValue={input}
        onInputChange={setInput}
        value={null}
        onChange={(key: Key | null) => {
          if (key !== null) add(String(key));
        }}
        allowsCustomValue={allowsCustomValue}
        isDisabled={isDisabled}
        isInvalid={isInvalid}
        menuTrigger="focus"
        className="flex flex-col gap-1"
      >
        <FieldLabel label={label} />
        <Input className={fieldControl} />
        <FieldHelp description={description} errorMessage={errorMessage} />
        <Popover className={popover}>
          <ListBox
            className="max-h-72 overflow-auto outline-none"
            renderEmptyState={() => (
              <p className="px-3 py-2 text-small text-content-muted">
                {allowsCustomValue ? 'Press Enter to add it' : 'No matches'}
              </p>
            )}
          >
            {(option: Option) => (
              <ListBoxItem id={option.value} textValue={option.label} className={listBoxItem}>
                {option.label}
              </ListBoxItem>
            )}
          </ListBox>
        </Popover>
      </RACComboBox>
      {values.length > 0 && (
        <TagGroup
          aria-label={typeof label === 'string' ? `Selected ${label.toLowerCase()}` : 'Selected'}
          onRemove={(keys) => {
            onChange(values.filter((v) => !keys.has(v)));
          }}
        >
          <TagList className="flex flex-wrap gap-2">
            {values.map((value) => (
              <Tag
                key={value}
                id={value}
                textValue={labelOf(value)}
                className={cx(
                  'inline-flex items-center gap-1 rounded-sm border border-border bg-surface py-0.5 pr-0.5 pl-2 text-small text-content',
                  focusRing,
                )}
              >
                {labelOf(value)}
                {/* React Aria appends the tag's own text: "Remove tag harbor". */}
                <RACButton
                  slot="remove"
                  aria-label={`Remove ${itemName}`}
                  className={cx(
                    'inline-flex size-6 items-center justify-center rounded-sm text-content-muted data-[hovered]:bg-surface-sunken data-[hovered]:text-content',
                    focusRing,
                  )}
                >
                  <Icon name="close" size={16} />
                </RACButton>
              </Tag>
            ))}
          </TagList>
        </TagGroup>
      )}
    </div>
  );
}

/** The focus ring and halo on a checkbox's, switch's or radio's drawn box, from its focused group. */
const groupFocus = cx(
  'group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-solid group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-focus',
  // Written out in full: Tailwind finds class names by reading the source.
  'group-data-[focus-visible]:ring-6 group-data-[focus-visible]:ring-(color:--glow-focus)',
);

export type CheckboxProps = Omit<CheckboxFieldProps, 'className' | 'children'> & {
  children: ReactNode;
  className?: string;
};

export function Checkbox({ children, className, ...props }: CheckboxProps) {
  return (
    <CheckboxField {...props} className={className}>
      <CheckboxButton className="group inline-flex items-start gap-2 text-body text-content">
        <span
          aria-hidden="true"
          className={cx(
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border border-border-strong bg-surface-raised',
            'group-data-[selected]:border-accent group-data-[selected]:bg-accent group-data-[selected]:text-surface',
            groupFocus,
          )}
        >
          <svg
            viewBox="0 0 16 16"
            className="hidden size-4 group-data-[selected]:block"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 8l3 3 7-7" />
          </svg>
        </span>
        {children}
      </CheckboxButton>
    </CheckboxField>
  );
}

export type SwitchProps = Omit<SwitchFieldProps, 'className' | 'children'> & {
  children: ReactNode;
  className?: string;
};

/** On/off with the state also in words, so it never relies on colour or position alone. */
export function Switch({ children, className, ...props }: SwitchProps) {
  return (
    <SwitchField {...props} className={className}>
      <SwitchButton className="group inline-flex items-center gap-3 text-body text-content">
        <span
          aria-hidden="true"
          className={cx(
            'flex h-6 w-10 shrink-0 items-center rounded-full border border-border-strong bg-surface-sunken p-0.5',
            'transition-[background-color,border-color] duration-120 ease-out',
            'group-data-[selected]:border-accent group-data-[selected]:bg-accent',
            groupFocus,
          )}
        >
          {/* Forced colours remove fills, so the thumb and the dot take a system colour there. */}
          <span className="size-4 rounded-full bg-content-muted transition-transform duration-180 ease-out group-data-[selected]:translate-x-4 group-data-[selected]:bg-surface forced-colors:bg-[CanvasText]" />
        </span>
        {children}
        <span aria-hidden="true" className="text-small text-content-muted">
          <span className="group-data-[selected]:hidden">Off</span>
          <span className="hidden group-data-[selected]:inline">On</span>
        </span>
      </SwitchButton>
    </SwitchField>
  );
}

export type RadioGroupProps = ChoiceProps & {
  value: string | null;
  onChange: (value: string) => void;
  orientation?: 'horizontal' | 'vertical';
};

export function RadioGroup({
  label,
  description,
  errorMessage,
  options,
  value,
  onChange,
  className,
  orientation = 'vertical',
  ...props
}: RadioGroupProps) {
  return (
    <RACRadioGroup
      {...props}
      value={value}
      onChange={onChange}
      orientation={orientation}
      className={cx('flex flex-col gap-2', className)}
    >
      {label && <Label className="text-label text-content">{label}</Label>}
      <div
        className={cx(
          'flex gap-x-6 gap-y-2',
          orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
        )}
      >
        {options.map((option) => (
          <RadioField key={option.value} value={option.value}>
            <RadioButton
              className={cx(
                'group inline-flex gap-2 text-body text-content',
                option.hint === undefined ? 'items-center' : 'items-start',
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border border-border-strong bg-surface-raised',
                  option.hint !== undefined && 'mt-0.5',
                  'group-data-[selected]:border-accent',
                  groupFocus,
                )}
              >
                <span className="hidden size-2.5 rounded-full bg-accent group-data-[selected]:block forced-colors:bg-[CanvasText]" />
              </span>
              {option.prefix && <span aria-hidden="true">{option.prefix}</span>}
              {option.hint === undefined ? (
                option.label
              ) : (
                <span>
                  {option.label}
                  <span className="block text-small text-content-muted">{option.hint}</span>
                </span>
              )}
            </RadioButton>
          </RadioField>
        ))}
      </div>
      <FieldHelp description={description} errorMessage={errorMessage} />
    </RACRadioGroup>
  );
}

export type Suggestion = {
  /** What choosing it puts in the field (a page's address). */
  value: string;
  /** What it's listed and found by (the page's title). */
  label: string;
  /** A second, muted line (the address itself). */
  detail?: string;
};

export type SuggestFieldProps = FieldTextProps & {
  value: string;
  onChange: (value: string) => void;
  suggestions: Suggestion[];
  placeholder?: string;
  isInvalid?: boolean;
  isDisabled?: boolean;
  className?: string;
  id?: string;
  'aria-describedby'?: string;
  inputMode?: 'url' | 'text';
};

/**
 * A text field that suggests values as you type (React Aria's ComboBox with
 * custom values): the link picker (spec §6.15.6). Typing anything is fine;
 * choosing a suggestion puts its value in the field.
 */
export function SuggestField({
  label,
  description,
  errorMessage,
  value,
  onChange,
  suggestions,
  placeholder,
  className,
  inputMode = 'text',
  ...props
}: SuggestFieldProps) {
  const needle = value.trim().toLowerCase();
  const shown = useMemo(
    () =>
      (needle === ''
        ? suggestions
        : suggestions.filter(
            (s) => s.label.toLowerCase().includes(needle) || s.value.toLowerCase().includes(needle),
          )
      ).slice(0, 50),
    [needle, suggestions],
  );
  return (
    <RACComboBox
      {...props}
      allowsCustomValue
      allowsEmptyCollection
      items={shown}
      inputValue={value}
      onInputChange={onChange}
      menuTrigger="input"
      className={cx('flex flex-col gap-2', className)}
    >
      <FieldLabel label={label} />
      <Input placeholder={placeholder} inputMode={inputMode} className={fieldControl} />
      <FieldHelp description={description} errorMessage={errorMessage} />
      <Popover className={popover}>
        <ListBox className="max-h-72 overflow-auto outline-none">
          {(item: Suggestion) => (
            <ListBoxItem
              id={item.value}
              textValue={item.value}
              className={cx(listBoxItem, 'flex-col items-start gap-0')}
            >
              <span className="block">{item.label}</span>
              {item.detail && (
                <span className="block text-small text-content-muted">{item.detail}</span>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </RACComboBox>
  );
}

export type SuggestListProps = FieldTextProps & {
  value: string;
  onChange: (value: string) => void;
  suggestions: Suggestion[];
  /** The list's name, such as "Pages". */
  listLabel: string;
  /** Called when a row is chosen, after `onChange`. */
  onPick?: (value: string) => void;
  /** Said in the list's place when nothing in it matches. */
  noMatches: string;
  /** Said under a list cut short: how many rows are shown, of how many. */
  more: (shown: number, all: number) => string;
  inputMode?: 'url' | 'text';
  className?: string;
};

/** Rows drawn at once: enough to browse, few enough to draw on every key. */
const SUGGESTED = 50;

/**
 * `SuggestField` with its list in view from the start, for a dialog that is
 * mostly the choice: nobody has to guess that typing brings one up. Focus
 * stays in the field; the arrow keys go through the rows, and Enter with no
 * row chosen is the form's own.
 */
export function SuggestList({
  label,
  description,
  value,
  onChange,
  suggestions,
  listLabel,
  onPick,
  noMatches,
  more,
  inputMode = 'text',
  className,
}: SuggestListProps) {
  const needle = value.trim().toLowerCase();
  const matching = useMemo(() => {
    if (needle === '') return suggestions;
    // What the words name comes before what only has them in its address, such as every page under it.
    const ranks: Suggestion[][] = [[], [], []];
    for (const suggestion of suggestions) {
      const at = suggestion.label.toLowerCase().indexOf(needle);
      if (at !== -1) ranks[at === 0 ? 0 : 1]?.push(suggestion);
      else if (suggestion.value.toLowerCase().includes(needle)) ranks[2]?.push(suggestion);
    }
    return ranks.flat();
  }, [needle, suggestions]);
  const shown = matching.slice(0, SUGGESTED);
  return (
    <div className={cx('flex min-h-0 flex-col gap-3', className)}>
      <Autocomplete inputValue={value} onInputChange={onChange} disableAutoFocusFirst>
        {/* The dialog is this choice, so typing starts in the field. */}
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <RACTextField autoFocus className="flex flex-col gap-2">
          <FieldLabel label={label} />
          <Input
            // The field drives a list that never takes focus itself, which is what a combobox is.
            role="combobox"
            aria-expanded={shown.length > 0}
            aria-haspopup="listbox"
            inputMode={inputMode}
            autoComplete="off"
            spellCheck={false}
            className={fieldControl}
          />
          <FieldHelp description={description} />
        </RACTextField>
        <ListBox
          aria-label={listLabel}
          items={shown}
          selectionMode="single"
          selectedKeys={shown.some((s) => s.value === value) ? [value] : []}
          onAction={(key) => {
            onChange(String(key));
            onPick?.(String(key));
          }}
          className={cx(
            'max-h-72 overflow-y-auto rounded-md border border-border p-1 outline-none',
            shown.length === 0 && 'hidden',
          )}
        >
          {(item: Suggestion) => (
            <ListBoxItem id={item.value} textValue={item.label} className={listBoxItem}>
              <span className="min-w-0">
                <span className="block">{item.label}</span>
                {item.detail && (
                  <span className="block text-small break-all text-content-muted">
                    {item.detail}
                  </span>
                )}
              </span>
              <Tick />
            </ListBoxItem>
          )}
        </ListBox>
      </Autocomplete>
      <p role="status" className="m-0 text-small text-content-muted empty:hidden">
        {shown.length === 0
          ? noMatches
          : matching.length > shown.length
            ? more(shown.length, matching.length)
            : ''}
      </p>
    </div>
  );
}
