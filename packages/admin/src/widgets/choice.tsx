import {
  choiceFor,
  isPlainObject,
  type DataValue,
  type FieldChoice,
  type FieldModel,
} from '@vespercms/core';
import { RadioGroup, Select } from '@vespercms/ui';
import { useRef, useState } from 'react';
import { initialValues, type ValuePath } from '../editor/values.ts';
import type { WidgetProps } from '../types.ts';
import { RawWidget } from './basic.tsx';
import { GroupWidget } from './group.tsx';
import { builtinWidget } from './registry.ts';

/*
 * A field that takes several kinds of answer: Yes, No or a web address
 * (DECISIONS.md, "A field with several kinds of answer is a choice"). The
 * first control chooses the kind and the second, where there's more to say,
 * takes the answer. Nothing is written until there is one, so a kind that's
 * chosen and left empty stays out of the file.
 */

/** Nothing chosen: the key is left out. */
/** Nothing chosen: the key is left out. */
const NONE = '';

/** What a kind of answer starts as. */
function startOf(choice: FieldChoice): DataValue {
  if (choice.value === 'yes') return true;
  if (choice.value === 'no') return false;
  if (choice.field?.kind !== 'object') return undefined;
  const values = initialValues(choice.field.children ?? []);
  return Object.keys(values).length > 0 ? values : undefined;
}

export function ChoiceWidget(props: WidgetProps<DataValue> & { path: ValuePath }) {
  const { value, onChange, field, id, describedBy, invalid, disabled } = props;
  const choices = field.choices ?? [];
  // Chosen, but with nothing filled in that would tell.
  const [picked, setPicked] = useState<string | null>(null);
  // What was typed under each kind it left, so changing back brings it back.
  const setAside = useRef(new Map<string, DataValue>());

  const empty = value === undefined || value === null;
  const byPick = choices.find((one) => one.value === picked);
  const undecided = empty || (isPlainObject(value) && byPick?.field?.kind === 'object');
  const choice =
    choiceFor(field, value) ??
    (undecided
      ? (byPick ?? (empty && picked === null ? choiceFor(field, field.default) : undefined))
      : undefined);

  // A value of no kind here is the editor's to put right, as text, and stays
  // so while they do: the controls mustn't change under their typing.
  const unmatched = !empty && !choice;
  const [raw, setRaw] = useState(unmatched);
  if (unmatched && !raw) setRaw(true);
  if (raw) {
    const { unknownReason: _, ...plain } = field;
    return (
      <>
        <label htmlFor={`${id}-text`} className="sr-only">
          {field.label}
        </label>
        <RawWidget {...props} id={`${id}-text`} field={plain} />
      </>
    );
  }

  const choose = (next: string) => {
    if (choice && !empty) setAside.current.set(choice.value, value);
    const to = choices.find((one) => one.value === next);
    setPicked(to ? to.value : NONE);
    onChange(to ? (setAside.current.get(to.value) ?? startOf(to)) : undefined);
  };

  // A field with a default is never unset: leaving it out means the default.
  const clears = !field.required && field.default === undefined && !field.defaultDynamic;
  const options = [
    // Not "None": left out, most of these mean the site decides.
    ...(clears ? [{ value: NONE, label: 'Not set' }] : []),
    ...choices.map(({ value, label }) => ({ value, label })),
  ];
  const chooser = {
    id: `${id}-kind`,
    'aria-labelledby': `${id}-label`,
    'aria-describedby': describedBy,
    options,
    value: choice?.value ?? (clears ? NONE : null),
    isInvalid: invalid,
    isDisabled: disabled,
  };
  return (
    <div className="flex flex-col gap-3">
      {options.length <= 4 ? (
        <RadioGroup
          {...chooser}
          onChange={choose}
          orientation={options.length <= 3 ? 'horizontal' : 'vertical'}
        />
      ) : (
        <Select
          {...chooser}
          onChange={(next) => {
            choose(next ?? NONE);
          }}
        />
      )}
      {choice?.field && <Answer {...props} choice={choice} answer={choice.field} />}
    </div>
  );
}

/** The control for the kind that's chosen. */
function Answer({
  choice,
  answer,
  ...props
}: WidgetProps<DataValue> & { path: ValuePath; choice: FieldChoice; answer: FieldModel }) {
  if (answer.kind === 'object') {
    return (
      <div className="border-l border-border pl-4">
        <GroupWidget {...props} field={answer} />
      </div>
    );
  }
  const Control = builtinWidget(answer).component;
  const id = `${props.id}-answer`;
  return (
    <div className="flex flex-col gap-2">
      <label id={`${id}-label`} htmlFor={id} className="text-label text-content">
        {choice.label}
      </label>
      {/* Emptied, it's unset rather than an empty answer. */}
      <Control {...props} id={id} field={{ ...answer, required: false }} />
    </div>
  );
}
