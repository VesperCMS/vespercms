import {
  QUESTION_KINDS,
  canBeRequired,
  hasChoices,
  kindLabel,
  type QuestionKind,
} from '@vespercms/core/forms';
import {
  Button,
  Checkbox,
  Chevron,
  cx,
  Dialog,
  focusRing,
  IconButton,
  Menu,
  OptionalMark,
  Select,
  TextField,
  type MenuItem,
} from '@vespercms/ui';
import { useEffect, useRef, useState } from 'react';
import {
  Button as RACButton,
  Disclosure,
  DisclosurePanel,
  Heading,
  useDrop,
  type KeyboardEvent,
} from 'react-aria-components';
import { REVEAL_EVENT } from '../editor/reveal.ts';
import { DragHandle, LandingLine, landingIn, type Landing } from '../widgets/row-drag.tsx';
import { newQuestion, shownLabel, withKind, type Question } from './model.ts';

/*
 * A form's questions: rows named by their words, which open in place, as an
 * entry's lists do (widgets/group.tsx). A question moves by its handle, with
 * Alt+↑ and Alt+↓ on its row, or from its "…" menu.
 */

const DRAG_TYPE = 'application/x-vesper-question';

/** The ids a problem or the preview goes to. */
export const questionId = (key: string, part: 'label' | 'kind' | 'choices' | 'row'): string =>
  `question-${key}-${part}`;

const KIND_ITEMS: MenuItem[] = QUESTION_KINDS.map(({ kind, label }) => ({ id: kind, label }));
const KIND_OPTIONS = QUESTION_KINDS.map(({ kind, label }) => ({ value: kind, label }));

export type QuestionIssues = { label?: string; choices?: string };

export function Questions({
  questions,
  issues,
  open,
  onOpen,
  onChange,
  onNamed,
}: {
  questions: readonly Question[];
  /** What's wrong with each question, by its key, once a save was refused. */
  issues: ReadonlyMap<string, QuestionIssues>;
  /** The key of the open question: one at a time, so the preview shows which. */
  open: string | null;
  onOpen: (key: string | null) => void;
  onChange: (questions: Question[]) => void;
  /** Its words were written and left: a new question's name is settled from them. */
  onNamed: (key: string) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Question | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);

  // The error summary goes to a field in a closed question: it opens first.
  const opener = useRef(onOpen);
  useEffect(() => {
    opener.current = onOpen;
  });
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const reveal = (event: Event) => {
      const key = (event.target as Element)
        .closest('[data-question]')
        ?.getAttribute('data-question');
      if (key) opener.current(key);
    };
    element.addEventListener(REVEAL_EVENT, reveal);
    return () => {
      element.removeEventListener(REVEAL_EVENT, reveal);
    };
  }, []);

  const announce = (text: string) => {
    if (status.current) status.current.textContent = text;
  };
  const focusLater = (id: string) => {
    // A timeout, not an animation frame: React Aria returns focus to a closed menu's button in one.
    setTimeout(() => {
      document.getElementById(id)?.focus();
    }, 0);
  };

  const change = (key: string, patch: Partial<Question>) => {
    onChange(questions.map((one) => (one.key === key ? { ...one, ...patch } : one)));
  };
  const move = (from: number, to: number) => {
    const moved = questions[from];
    if (!moved || to < 0 || to >= questions.length) return;
    const next = questions.filter((_, index) => index !== from);
    next.splice(to, 0, moved);
    onChange(next);
    announce(`Moved ${shownLabel(moved)} to position ${String(to + 1)} of ${String(next.length)}.`);
    focusLater(questionId(moved.key, 'row'));
  };
  const add = (question: Question, at: number, words: string) => {
    onChange([...questions.slice(0, at), question, ...questions.slice(at)]);
    onOpen(question.key);
    announce(words);
    focusLater(questionId(question.key, 'label'));
  };
  const remove = (question: Question) => {
    const at = questions.indexOf(question);
    const next = questions.filter((one) => one !== question);
    onChange(next);
    if (open === question.key) onOpen(null);
    announce(`Removed ${shownLabel(question)}.`);
    const neighbour = next[Math.min(at, next.length - 1)];
    focusLater(neighbour ? questionId(neighbour.key, 'row') : 'add-question');
  };

  const landingAt = (y: number) =>
    landingIn(
      list.current,
      questions.findIndex((one) => one.key === dragged),
      y,
    );
  const { dropProps } = useDrop({
    ref: list,
    isDisabled: dragged === null,
    // Its drags are the pointer's: the keyboard's drag and drop isn't offered here.
    hasDropButton: true,
    getDropOperation: (types) => (types.has(DRAG_TYPE) ? 'move' : 'cancel'),
    onDropEnter: ({ y }) => {
      setLanding(landingAt(y));
    },
    onDropMove: ({ y }) => {
      const next = landingAt(y);
      setLanding((now) => (now?.slot === next?.slot ? now : next));
    },
    onDropExit: () => {
      setLanding(null);
    },
    onDrop: ({ y }) => {
      const at = landingAt(y);
      const from = questions.findIndex((one) => one.key === dragged);
      setLanding(null);
      if (at && from !== -1) move(from, at.slot > from ? at.slot - 1 : at.slot);
    },
  });

  return (
    <div className="relative flex flex-col gap-3">
      <p className="text-small text-content-muted">
        Drag a question to move it, or press Alt+↑ and Alt+↓ on it.
      </p>
      <ol {...dropProps} ref={list} className="flex flex-col gap-2">
        {questions.map((question, index) => (
          <li key={question.key} data-question={question.key}>
            <QuestionRow
              question={question}
              index={index}
              count={questions.length}
              issues={issues.get(question.key) ?? {}}
              isOpen={open === question.key}
              onToggle={(expanded) => {
                onOpen(expanded ? question.key : null);
              }}
              menuOpen={menuFor === question.key}
              onMenu={(isOpen) => {
                setMenuFor(isOpen ? question.key : null);
              }}
              onChange={(patch) => {
                change(question.key, patch);
              }}
              onNamed={() => {
                onNamed(question.key);
              }}
              onMove={(to) => {
                move(index, to);
              }}
              onDuplicate={() => {
                const label = question.label.trim();
                add(
                  newQuestion(question.kind, {
                    label: label && `${label} (copy)`,
                    help: question.help,
                    required: question.required,
                    choices: [...question.choices],
                  }),
                  index + 1,
                  `Duplicated ${shownLabel(question)} as question ${String(index + 2)}.`,
                );
              }}
              onRemove={() => {
                // One people were asked holds their answers, so it's asked about first.
                if (question.was === null) remove(question);
                else setRemoving(question);
              }}
              onDrag={(isDragged) => {
                setDragged(isDragged ? question.key : null);
                if (!isDragged) setLanding(null);
              }}
            />
          </li>
        ))}
      </ol>
      <LandingLine landing={landing} />
      <div>
        <Menu
          label="Add a question"
          trigger={
            <Button id="add-question" icon="add">
              Add a question
            </Button>
          }
          items={KIND_ITEMS}
          onAction={(kind) => {
            add(
              newQuestion(kind as QuestionKind),
              questions.length,
              `Added question ${String(questions.length + 1)}.`,
            );
          }}
        />
      </div>
      <p ref={status} role="status" className="sr-only" />
      <Dialog
        title={removing ? `Remove “${shownLabel(removing)}”?` : ''}
        role="alertdialog"
        isOpen={removing !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRemoving(null);
        }}
      >
        <p className="mb-6">
          The form stops asking it once you publish. The answers people already gave stay with their
          submissions and in the export, marked “No longer asked”.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              setRemoving(null);
            }}
          >
            Keep it
          </Button>
          <Button
            variant="danger"
            onPress={() => {
              setRemoving(null);
              if (removing) remove(removing);
            }}
          >
            Remove question
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function QuestionRow({
  question,
  index,
  count,
  issues,
  isOpen,
  onToggle,
  menuOpen,
  onMenu,
  onChange,
  onNamed,
  onMove,
  onDuplicate,
  onRemove,
  onDrag,
}: {
  question: Question;
  index: number;
  count: number;
  issues: QuestionIssues;
  isOpen: boolean;
  onToggle: (expanded: boolean) => void;
  menuOpen: boolean;
  onMenu: (isOpen: boolean) => void;
  onChange: (patch: Partial<Question>) => void;
  onNamed: () => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onDrag: (isDragged: boolean) => void;
}) {
  const header = useRef<HTMLDivElement>(null);
  const [isDragging, setDragging] = useState(false);
  const { key, kind } = question;
  const name = shownLabel(question);
  const optional = canBeRequired(kind) && !question.required;
  const problem = issues.label ?? issues.choices;
  const relabelled = question.was !== null && question.was !== question.label.trim();
  return (
    <Disclosure
      isExpanded={isOpen}
      onExpandedChange={onToggle}
      className={cx(
        'group rounded-md border border-border bg-surface-raised',
        isDragging && 'opacity-50',
      )}
    >
      <div
        ref={header}
        className={cx(
          'flex items-center gap-1 rounded-md bg-surface-raised pr-1',
          !isOpen && 'hover:bg-surface-sunken',
        )}
      >
        <DragHandle
          type={DRAG_TYPE}
          itemId={key}
          header={header}
          onStart={() => {
            setDragging(true);
            onDrag(true);
          }}
          onEnd={() => {
            setDragging(false);
            onDrag(false);
          }}
        />
        <Heading level={3} className="m-0 min-w-0 flex-1">
          <RACButton
            slot="trigger"
            id={questionId(key, 'row')}
            onKeyDown={(event: KeyboardEvent) => {
              if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                event.preventDefault();
                onMove(event.key === 'ArrowUp' ? index - 1 : index + 1);
              } else if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
                event.preventDefault();
                onMenu(true);
              } else {
                // React Aria stops a button's keys unless told otherwise, and ⌘S listens on the window.
                event.continuePropagation();
              }
            }}
            className={cx(
              'flex min-h-14 w-full min-w-0 items-center gap-2 rounded-md py-1 pl-2 text-left text-body text-content',
              focusRing,
            )}
          >
            {/* Turned at once: a transition here would hold back React Aria's focus moves. */}
            <Chevron className="shrink-0 -rotate-90 group-data-[expanded]:rotate-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{name}</span>
              <span className="block truncate text-small font-normal text-content-muted">
                <span className="sr-only">, </span>
                {kindLabel(kind)}
                {optional && ' · optional'}
              </span>
            </span>
            {problem && !isOpen && (
              <span className="shrink-0 text-small font-normal text-danger">
                <span className="sr-only">, </span>1 problem
              </span>
            )}
          </RACButton>
        </Heading>
        <Menu
          label={`Actions for ${name}`}
          items={[
            { id: 'up', label: 'Move up', icon: 'move-up', isDisabled: index === 0 },
            { id: 'down', label: 'Move down', icon: 'move-down', isDisabled: index === count - 1 },
            { id: 'duplicate', label: 'Duplicate', icon: 'duplicate' },
            {
              id: 'remove',
              label: question.was === null ? 'Remove' : 'Remove…',
              icon: 'delete',
              isDanger: true,
            },
          ]}
          onAction={(action) => {
            if (action === 'up') onMove(index - 1);
            if (action === 'down') onMove(index + 1);
            if (action === 'duplicate') onDuplicate();
            if (action === 'remove') onRemove();
          }}
          isOpen={menuOpen}
          onOpenChange={onMenu}
        />
      </div>
      <DisclosurePanel>
        <div className="flex flex-col gap-6 border-t border-border px-4 pt-4 pb-6">
          <div className="flex flex-col gap-2">
            <TextField
              id={questionId(key, 'label')}
              label="Question"
              value={question.label}
              onChange={(label) => {
                onChange({ label });
              }}
              onBlur={onNamed}
              isRequired
              validationBehavior="aria"
              isInvalid={issues.label !== undefined}
              errorMessage={issues.label}
              // Not the field's own description: React Aria doesn't link one that comes later.
              {...(relabelled ? { 'aria-describedby': `${questionId(key, 'label')}-note` } : {})}
            />
            {relabelled && (
              <p id={`${questionId(key, 'label')}-note`} className="text-small text-content-muted">
                Answers people already gave stay with this question.
              </p>
            )}
          </div>
          <Select
            id={questionId(key, 'kind')}
            label="Kind of answer"
            options={KIND_OPTIONS}
            value={kind}
            onChange={(next) => {
              if (next !== null) onChange(withKind(question, next as QuestionKind));
            }}
          />
          {hasChoices(kind) && (
            <Choices
              id={questionId(key, 'choices')}
              choices={question.choices}
              issue={issues.choices}
              onChange={(choices) => {
                onChange({ choices });
              }}
            />
          )}
          <TextField
            label={
              <>
                Help text
                <OptionalMark />
              </>
            }
            value={question.help}
            onChange={(help) => {
              onChange({ help });
            }}
          />
          {canBeRequired(kind) && (
            <Checkbox
              isSelected={question.required}
              onChange={(required) => {
                onChange({ required });
              }}
            >
              People must answer this
            </Checkbox>
          )}
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}

function Choices({
  id,
  choices,
  issue,
  onChange,
}: {
  id: string;
  choices: readonly string[];
  issue: string | undefined;
  onChange: (choices: string[]) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const focusChoice = (index: number) => {
    setTimeout(() => {
      const inputs = list.current?.querySelectorAll('input');
      (
        inputs?.[index] ??
        inputs?.[inputs.length - 1] ??
        document.getElementById(`${id}-add`)
      )?.focus();
    }, 0);
  };
  const add = () => {
    onChange([...choices, '']);
    focusChoice(choices.length);
  };
  return (
    <fieldset
      className="m-0 flex flex-col items-start gap-2 border-0 p-0"
      aria-describedby={issue ? `${id}-error` : undefined}
    >
      <legend className="mb-2 p-0 text-label text-content">Choices</legend>
      <ol ref={list} className="flex w-full flex-col gap-2">
        {choices.map((choice, index) => (
          // By position: a choice has nothing else to be known by, and its text is its value.
          <li key={index} className="flex items-center gap-1">
            <TextField
              aria-label={`Choice ${String(index + 1)}`}
              value={choice}
              onChange={(text) => {
                onChange(choices.map((one, at) => (at === index ? text : one)));
              }}
              onKeyDown={(event) => {
                // Enter goes on to the next choice, as in a list being written.
                if (event.key !== 'Enter') return;
                event.preventDefault();
                if (index === choices.length - 1) {
                  if (choice.trim() !== '') add();
                } else focusChoice(index + 1);
              }}
              isInvalid={issue !== undefined}
              className="min-w-0 flex-1"
            />
            <IconButton
              icon="close"
              label={`Remove choice ${String(index + 1)}`}
              onPress={() => {
                onChange(choices.filter((_, at) => at !== index));
                focusChoice(index);
              }}
            />
          </li>
        ))}
      </ol>
      {issue && (
        <p id={`${id}-error`} className="text-small text-danger">
          {issue}
        </p>
      )}
      <Button id={`${id}-add`} variant="quiet" icon="add" onPress={add} className="-ml-3">
        Add a choice
      </Button>
    </fieldset>
  );
}
