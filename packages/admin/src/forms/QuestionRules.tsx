import {
  checkMessage,
  checkWords,
  checksOf,
  hasChoices,
  type QuestionKind,
} from '@vespercms/core/forms';
import { Checkbox, Chevron, cx, focusRing, OptionalMark, Select, TextField } from '@vespercms/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button as RACButton, Disclosure, DisclosurePanel, Heading } from 'react-aria-components';
import { REVEAL_EVENT } from '../editor/reveal.ts';
import {
  checkOf,
  conditionFrom,
  sameCondition,
  shownLabel,
  whenWords,
  type Check,
  type Condition,
  type Question,
} from './model.ts';

/*
 * What an open question folds away: "Check the answer" and "When it shows",
 * each saying in its row what's set, so nobody has to open one to find out
 * (DECISIONS.md, "Questions can depend on an answer, and check one").
 */

function Section({
  id,
  title,
  value,
  issue,
  children,
}: {
  id: string;
  title: string;
  /** What's set, in a few words. */
  value: string;
  issue: string | undefined;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // The error summary goes to a field in here: it opens first.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const reveal = () => {
      setOpen(true);
    };
    element.addEventListener(REVEAL_EVENT, reveal);
    return () => {
      element.removeEventListener(REVEAL_EVENT, reveal);
    };
  }, []);
  return (
    <div ref={box}>
      <Disclosure
        isExpanded={open}
        onExpandedChange={setOpen}
        className="group/section border-b border-border"
      >
        <Heading level={4} className="m-0">
          <RACButton
            slot="trigger"
            className={cx(
              'flex min-h-11 w-full items-center gap-2 rounded-md py-2 text-left text-body text-content',
              focusRing,
            )}
          >
            <Chevron className="shrink-0 -rotate-90 group-data-[expanded]/section:rotate-0" />
            <span className="shrink-0 font-semibold">{title}</span>
            <span
              className={cx(
                'min-w-0 flex-1 text-right text-small font-normal',
                issue ? 'text-danger' : 'text-content-muted',
              )}
            >
              <span className="sr-only">, </span>
              {issue ? '1 problem' : value}
            </span>
          </RACButton>
        </Heading>
        <DisclosurePanel>
          <div className="flex flex-col gap-4 pt-1 pb-6 pl-6">
            {children}
            {issue && (
              <p id={`${id}-error`} className="text-small text-danger">
                {issue}
              </p>
            )}
          </div>
        </DisclosurePanel>
      </Disclosure>
    </div>
  );
}

const sentence = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

const NO_CHECK: Partial<Record<QuestionKind, string>> = {
  number: 'Any number',
  checkboxes: 'Any number of choices',
  date: 'Any date',
};
const LIMITS: Partial<Record<QuestionKind, readonly [string, string]>> = {
  number: ['Lowest', 'Highest'],
  checkboxes: ['Fewest choices', 'Most choices'],
};

function Optional({ children }: { children: string }) {
  return (
    <>
      {children}
      <OptionalMark />
    </>
  );
}

export function CheckSection({
  id,
  question,
  issue,
  onChange,
}: {
  id: string;
  question: Question;
  issue: string | undefined;
  onChange: (check: Check) => void;
}) {
  const { kind, check } = question;
  const has = checksOf(kind);
  if (has.size === 0) return null;
  const set = (patch: Partial<Check>) => {
    onChange({ ...check, ...patch });
  };
  const asked = { kind, check: checkOf(question) ?? {} };
  const [fewest, most] = LIMITS[kind] ?? ['Fewest characters', 'Most characters'];
  const invalid = {
    isInvalid: issue !== undefined,
    ...(issue ? { 'aria-describedby': `${id}-error` } : {}),
  };
  return (
    <Section
      id={id}
      title="Check the answer"
      value={sentence(checkWords(asked)) || (NO_CHECK[kind] ?? 'Any text')}
      issue={issue}
    >
      {has.has('digits') && (
        <Checkbox
          isSelected={check.digits}
          onChange={(digits) => {
            set({ digits });
          }}
        >
          Only digits
        </Checkbox>
      )}
      {has.has('startsWith') && (
        <TextField
          label={<Optional>Must start with</Optional>}
          value={check.startsWith}
          onChange={(startsWith) => {
            set({ startsWith });
          }}
        />
      )}
      {has.has('dates') && (
        <Select
          id={`${id}-first`}
          label="Dates people can choose"
          options={[
            { value: 'any', label: 'Any date' },
            { value: 'future', label: 'Today or later' },
            { value: 'past', label: 'Today or earlier' },
          ]}
          value={check.dates ?? 'any'}
          onChange={(dates) => {
            set({ dates: dates === 'future' || dates === 'past' ? dates : null });
          }}
        />
      )}
      {has.has('min') && (
        <div className="flex flex-wrap items-end gap-4">
          <TextField
            id={`${id}-first`}
            label={<Optional>{fewest}</Optional>}
            type="number"
            inputMode="numeric"
            value={check.min}
            onChange={(min) => {
              set({ min });
            }}
            {...invalid}
            className="min-w-36 flex-1"
          />
          <TextField
            label={<Optional>{most}</Optional>}
            type="number"
            inputMode="numeric"
            value={check.max}
            onChange={(max) => {
              set({ max });
            }}
            {...invalid}
            className="min-w-36 flex-1"
          />
        </div>
      )}
      <TextField
        label={<Optional>If it isn’t right, say</Optional>}
        value={check.message}
        placeholder={checkMessage(asked)}
        onChange={(message) => {
          set({ message });
        }}
      />
    </Section>
  );
}

export function WhenSection({
  id,
  question,
  earlier,
  issue,
  onChange,
}: {
  id: string;
  question: Question;
  /** The questions before it, which it can depend on. */
  earlier: readonly Question[];
  issue: string | undefined;
  onChange: (condition: Condition | null) => void;
}) {
  const { when } = question;
  const source = earlier.find((one) => one.key === when?.key);
  const above = earlier.at(-1);
  const together =
    above?.when && !(when && sameCondition(above.when, when)) ? above.when : undefined;
  const choosing = earlier.filter((one) => hasChoices(one.kind)).at(-1) ?? above;
  const value = whenWords(question, earlier) || 'Always';
  return (
    <Section id={id} title="When it shows" value={value} issue={issue}>
      {above === undefined && when === null ? (
        <p className="text-small text-content-muted">
          This is the first question, so it always shows. A question can depend on any question
          before it.
        </p>
      ) : (
        <>
          <Select
            id={`${id}-first`}
            label="Show this question"
            options={[
              { value: 'always', label: 'Always' },
              ...(choosing || when
                ? [{ value: 'when', label: 'Only after a certain answer' }]
                : []),
              ...(together && above
                ? [{ value: 'together', label: `Together with “${shownLabel(above)}”, above` }]
                : []),
            ]}
            value={when ? 'when' : 'always'}
            onChange={(next) => {
              if (next === 'always') onChange(null);
              else if (next === 'together' && together) onChange({ ...together });
              else if (next === 'when' && !when && choosing) onChange(conditionFrom(choosing));
            }}
            {...(issue ? { 'aria-describedby': `${id}-error` } : {})}
          />
          {when && (
            <>
              <Select
                label="Which question decides"
                options={earlier.map((one) => ({ value: one.key, label: shownLabel(one) }))}
                value={source ? source.key : null}
                onChange={(key) => {
                  const next = earlier.find((one) => one.key === key);
                  if (next && next.key !== when.key) onChange(conditionFrom(next));
                }}
              />
              {source && hasChoices(source.kind) ? (
                <fieldset className="m-0 flex flex-col items-start gap-2 border-0 p-0">
                  <legend className="mb-2 p-0 text-label text-content">
                    Show it when the answer is
                  </legend>
                  {source.choices
                    .filter((choice) => choice.trim() !== '')
                    .map((choice, index) => (
                      <Checkbox
                        key={index}
                        isSelected={when.equals.includes(choice)}
                        onChange={(on) => {
                          onChange({
                            ...when,
                            equals: on
                              ? [...when.equals, choice]
                              : when.equals.filter((one) => one !== choice),
                          });
                        }}
                      >
                        {choice}
                      </Checkbox>
                    ))}
                </fieldset>
              ) : (
                source && (
                  <p className="text-small text-content-muted">
                    {source.kind === 'checkbox'
                      ? 'It shows once the box is ticked.'
                      : 'It shows once that question has an answer that passes its check.'}
                  </p>
                )
              )}
              <p className="text-small text-content-muted">
                While it’s hidden, nobody has to answer it, and nothing is kept for it.
              </p>
            </>
          )}
        </>
      )}
    </Section>
  );
}
