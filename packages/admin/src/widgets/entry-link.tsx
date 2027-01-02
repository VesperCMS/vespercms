import { Extension } from '@tiptap/core';
import type { Node as TextNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, TextSelection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type Editor,
  type ReactNodeViewProps,
} from '@tiptap/react';
import { findLinks, takesWords, type FieldModel, type InlineLink } from '@vespercms/core';
import {
  Anchored,
  Button,
  cx,
  fieldControl,
  PickList,
  pickId,
  TextField,
  type PickItem,
} from '@vespercms/ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useStudio } from '../app/context.tsx';
import { useEntryLists } from '../app/entry-lists.ts';
import { VesperInline } from '../body/nodes.ts';
import { mayCreateIn } from '../cloud/access.ts';
import { useEditor as useEntry } from '../editor/context.tsx';
import type { ValuePath } from '../editor/values.ts';
import { useFormPlace } from '../linked/place.ts';
import { openLinked, takePicked, useLinked } from '../linked/store.ts';
import {
  choicesFor,
  linkKinds,
  oneOf,
  readLink,
  sourceFor,
  typedAt,
  wordsOf,
  type LinkKind,
  type Typed,
} from './link-places.ts';

/*
 * Links to another collection's entries in a text field: each is a chip with
 * the entry's own words, found by typing "@" or from a button, and saved as
 * the site's shorthand (DECISIONS.md, "Text can link to another collection's
 * entries, in the site's own shorthand").
 *
 * The chip is the body editor's inline node under the same name: Tiptap's
 * editors share one Markdown parser, so a second name for the same
 * placeholder would be read by whichever editor was made last.
 */

/** What a chip says, from its source. */
type Said = { words: string; missing: boolean };
const SaidContext = createContext<(source: string) => Said>((source) => ({
  words: source,
  missing: false,
}));

const CHIP = 'vesperInline';

function LinkChip({ node, selected }: ReactNodeViewProps) {
  const { words, missing } = useContext(SaidContext)(String(node.attrs.source));
  return (
    <NodeViewWrapper
      as="span"
      // No contentEditable={false} in here, as in the body's own chips (views.tsx).
      className={cx(
        'cursor-pointer rounded-sm bg-accent-subtle box-decoration-clone px-1 py-0.5 font-semibold hover:underline',
        missing ? 'text-danger' : 'text-accent',
        selected &&
          'in-[.ProseMirror-focused]:outline-2 in-[.ProseMirror-focused]:outline-solid in-[.ProseMirror-focused]:outline-offset-1 in-[.ProseMirror-focused]:outline-focus',
      )}
    >
      {words}
      {missing && ' (not found)'}
    </NodeViewWrapper>
  );
}

/** The chip, and whatever turns the site's shorthand, typed or pasted, into one. */
export function linkExtensions(links: readonly InlineLink[]) {
  const chip = VesperInline.extend({
    parseHTML() {
      return [
        {
          tag: 'span[data-vesper-link]',
          // A chip copied from a field with other links is its words here.
          getAttrs: (element) => {
            const source = element.getAttribute('data-vesper-link') ?? '';
            return readLink(source, links) ? { source } : false;
          },
        },
      ];
    },
    renderHTML({ node }) {
      const source = String(node.attrs.source);
      return ['span', { 'data-vesper-link': source }, source];
    },
    renderText: ({ node }) => String(node.attrs.source),
    addNodeView() {
      return ReactNodeViewRenderer(LinkChip, { as: 'span' });
    },
  });
  const typed = Extension.create({
    name: 'vesperTypedLinks',
    addProseMirrorPlugins() {
      return [
        new Plugin({
          // As text, its brackets would be escaped on the way out, and the site wouldn't know it.
          appendTransaction: (transactions, _, state) => {
            if (!transactions.some((one) => one.docChanged)) return null;
            const { tr } = state;
            state.doc.descendants((node, pos) => {
              if (!node.isText || node.marks.some((mark) => mark.type.spec.code)) return;
              for (const { start, end } of findLinks(node.text ?? '', links))
                tr.replaceWith(
                  tr.mapping.map(pos + start),
                  tr.mapping.map(pos + end),
                  chipNode(state.schema.nodes, node.text?.slice(start, end) ?? '', node.marks),
                );
            });
            return tr.docChanged ? tr : null;
          },
        }),
      ];
    },
  });
  return [chip, typed];
}

function chipNode(
  nodes: EditorView['state']['schema']['nodes'],
  source: string,
  marks: TextNode['marks'],
): TextNode {
  const type = nodes[CHIP];
  if (!type) throw new Error('The editor has no links.');
  // Neither makes sense around a link.
  return type.create(
    { source },
    null,
    marks.filter((mark) => !mark.type.spec.code && mark.type.name !== 'link'),
  );
}

type Spot = { left: number; top: number; height: number };
type Open =
  | ({ mode: 'typed'; spot: Spot } & Typed)
  | { mode: 'search'; spot: Spot; from: number; to: number; words: string; kinds: LinkKind[] }
  | { mode: 'edit'; spot: Spot; pos: number; source: string };

/** A new entry being written beside the form, and where its link goes. */
type Pending = { kind: LinkKind; from: number; to: number; words: string };

export type EntryLinks = {
  kinds: readonly LinkKind[];
  /** Searches for an entry to link at the cursor, or around the words selected. */
  search: (kind: LinkKind) => void;
  /** The editor's own events, handed on. Each says whether it was dealt with. */
  onKeyDown: (view: EditorView, event: KeyboardEvent) => boolean;
  onClickOn: (pos: number, node: TextNode) => boolean;
  onTransaction: (editor: Editor, transaction: Transaction) => void;
  onBlur: () => void;
  /** What the editor says of the list that follows its typing. */
  aria: Record<string, string>;
  attach: (editor: Editor | null) => void;
  /** Around the editor, inside a box that is `relative`. */
  wrap: (children: ReactNode) => ReactNode;
};

/** Everything about links in one text field. Without any, it does nothing. */
export function useEntryLinks(field: FieldModel, path: ValuePath, disabled: boolean): EntryLinks {
  const { collection: find, cloud } = useStudio();
  const entry = useEntry();
  const { depth } = useFormPlace();
  const kinds = useMemo(() => linkKinds(field, find), [field, find]);
  const lists = useEntryLists(useMemo(() => kinds.map((kind) => kind.link.collection), [kinds]));
  const editor = useRef<Editor | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  // Not the field's own id, which is its row's place in a list: the row can move while an entry is added.
  const place = useId();
  const listId = `${place}-list`;
  const [open, showOpen] = useState<Open | null>(null);
  // The same, as it is between two drawings. Nothing is drawn while nothing opens: each drawing
  // sets the editor's options again, and a cursor moving fast then loses its place.
  const openNow = useRef<Open | null>(null);
  const setOpen = (next: Open | null) => {
    if (next === openNow.current) return;
    openNow.current = next;
    showOpen(next);
  };
  const [query, setQuery] = useState('');
  /** The row the arrow keys went to; null while nobody has pressed them. */
  const [active, setActive] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  /** Where a list was closed with Escape: it stays closed while the same word is typed. */
  const closedAt = useRef<number | null>(null);
  const pending = useRef<Pending | null>(null);

  const attach = useCallback((next: Editor | null) => {
    editor.current = next;
  }, []);

  const links = useMemo(() => kinds.map((kind) => kind.link), [kinds]);
  const said = useCallback(
    (source: string): Said => {
      const found = readLink(source, links);
      if (!found) return { words: source, missing: false };
      const list = lists.get(found.link.collection);
      const target = list?.entries.find((one) => one.id === found.id);
      return {
        words: found.text ?? (target ? wordsOf(found.link, target) : found.id),
        missing: !target && list?.complete === true,
      };
    },
    [links, lists],
  );

  // Nothing opens beside a block's settings, or an earlier version.
  const mayAdd = (kind: LinkKind) =>
    kind.collection !== undefined &&
    !entry.idPrefix &&
    !entry.version &&
    kind.collection.editable &&
    !kind.collection.presentation.singleton &&
    mayCreateIn(cloud, kind.collection);

  const asked = open?.mode === 'typed' ? open.query : query;
  const offered = open && open.mode !== 'edit' ? open.kinds : [];
  const choices = choicesFor(offered, lists, asked);
  const name = asked.trim();
  const named = choices.some(
    ({ kind, entry: one }) =>
      one.title.toLowerCase() === name.toLowerCase() ||
      wordsOf(kind.link, one).toLowerCase() === name.toLowerCase(),
  );
  const loading = offered.some((kind) => lists.get(kind.link.collection)?.loading !== false);
  const adds = named || (open?.mode === 'typed' && !name) ? [] : offered.filter(mayAdd);
  const items: PickItem[] = [
    ...choices.map(({ kind, entry: one }, index) => {
      const words = wordsOf(kind.link, one);
      const detail = [
        ...(offered.length > 1 ? [kind.label] : []),
        ...(words === one.title ? [] : [`Shows as “${words}”`]),
      ].join(' · ');
      return {
        id: `${String(index)}-${one.id}`,
        label: one.title,
        ...(detail ? { detail } : {}),
      };
    }),
    ...adds.map((kind) => {
      const list = (kind.collection?.label ?? '').toLowerCase();
      return {
        id: `add-${kind.link.collection}`,
        icon: 'add' as const,
        label: name ? `Add “${name}” to ${list}` : `Add to ${list}`,
      };
    }),
  ];
  // An "@" that finds nothing may be just an "@": Enter mustn't open a form then, and after a few words it's a sentence.
  const first = choices.length > 0 || open?.mode === 'search' ? 0 : -1;
  const at = Math.min(active ?? first, items.length - 1);
  const typing = open?.mode === 'typed';
  const shown =
    typing && items.length > 0 && !(choices.length === 0 && name.split(/\s+/).length > 3);

  const spotOf = (from: number): Spot => {
    const view = editor.current?.view;
    const box = anchor.current?.offsetParent?.getBoundingClientRect();
    try {
      if (view && box) {
        const caret = view.coordsAtPos(from);
        return {
          left: caret.left - box.left,
          top: caret.top - box.top,
          height: caret.bottom - caret.top,
        };
      }
    } catch {
      // No layout (jsdom).
    }
    return { left: 0, top: 0, height: 0 };
  };

  const close = (refocus = true) => {
    if (open?.mode === 'typed') closedAt.current = open.from;
    setOpen(null);
    if (refocus && open?.mode !== 'typed') editor.current?.commands.focus();
  };

  /** Puts a link where the text from `from` to `to` is, and the cursor after it. */
  const put = (source: string, from: number, to: number, focus = true) => {
    const view = editor.current?.view;
    if (!view) return;
    const { tr, schema, doc } = view.state;
    const held = doc.nodeAt(from);
    const marks = held && to > from ? held.marks : doc.resolve(from).marks();
    tr.replaceWith(from, to, chipNode(schema.nodes, source, marks));
    tr.setSelection(TextSelection.create(tr.doc, from + 1)).scrollIntoView();
    view.dispatch(tr);
    if (focus) view.focus();
  };

  const pick = (index: number) => {
    if (!open || open.mode === 'edit') return;
    const words = open.mode === 'search' ? open.words : '';
    const choice = choices[index];
    if (choice) {
      const source = sourceFor(choice.kind.link, choice.entry, words);
      setOpen(null);
      if (source === null) return;
      put(source, open.from, open.to);
      setStatus(`Linked to ${choice.entry.title}.`);
      return;
    }
    const kind = adds[index - choices.length];
    const view = editor.current?.view;
    if (!kind || !view) return;
    let { to } = open;
    if (open.mode === 'typed') {
      // The name alone stays as plain words, should nobody save the new entry.
      view.dispatch(view.state.tr.insertText(name, open.from, open.to));
      to = open.from + name.length;
    }
    pending.current = { kind, from: open.from, to, words };
    setOpen(null);
    openLinked(depth, {
      collection: kind.link.collection,
      id: null,
      into: { path, many: false, place },
      from: view.dom.id,
      kind: kind.label,
      field: field.label,
      ...(name ? { name } : {}),
    });
  };

  // The new entry is saved: its link goes where the words were, wherever they are by now.
  const { picked } = useLinked();
  const mine = picked.find((one) => one.depth === depth && one.place === place);
  const arrived = mine?.id;
  const finish = useRef<(id: string) => void>(() => undefined);
  useEffect(() => {
    finish.current = (id) => {
      const waiting = pending.current;
      pending.current = null;
      if (!waiting) return;
      const { kind, from, to, words } = waiting;
      // Its own words aren't known until the list is read again, so only the writer's are written down.
      const source = sourceFor(
        kind.link,
        { id, title: '', fields: {} } as unknown as Parameters<typeof sourceFor>[1],
        words,
      );
      if (source === null) return;
      put(source, from, to, false);
      setStatus(`The new ${kind.label.toLowerCase()} is in the text.`);
    };
  });
  useEffect(() => {
    if (arrived === undefined) return;
    finish.current(arrived);
    takePicked(depth, place);
  }, [arrived, depth, place]);

  const search = (kind: LinkKind) => {
    const state = editor.current?.state;
    if (!state || disabled) return;
    const { from, to } = state.selection;
    setQuery('');
    setActive(null);
    setOpen({
      mode: 'search',
      spot: spotOf(from),
      from,
      to,
      words: state.doc.textBetween(from, to, ' ').trim(),
      kinds: [kind],
    });
  };

  const edit = (pos: number, node: TextNode): boolean => {
    if (disabled || node.type.name !== CHIP) return false;
    setOpen({ mode: 'edit', spot: spotOf(pos), pos, source: String(node.attrs.source) });
    return true;
  };

  /** The keys that go through a list, wherever the typing is. */
  const onListKey = (event: {
    key: string;
    isComposing?: boolean;
    preventDefault: () => void;
  }): boolean => {
    if (event.isComposing) return false;
    const last = items.length - 1;
    if (event.key === 'ArrowDown') setActive(at >= last ? 0 : at + 1);
    else if (event.key === 'ArrowUp') setActive(at <= 0 ? last : at - 1);
    else if (event.key === 'Enter' && at >= 0) pick(at);
    else return false;
    event.preventDefault();
    return true;
  };

  const onKeyDown = (view: EditorView, event: KeyboardEvent): boolean => {
    const { selection } = view.state;
    if (event.key === 'Enter' && selection instanceof NodeSelection)
      return edit(selection.from, selection.node);
    if (!shown) return false;
    if (event.key === 'Escape') {
      close();
      // The entry's own Escape closes it.
      event.stopPropagation();
      return true;
    }
    if (event.key === 'Tab' && !event.shiftKey && name && at >= 0 && at < choices.length) {
      pick(at);
      return true;
    }
    return onListKey(event);
  };

  const onTransaction = (from: Editor, transaction: Transaction) => {
    if (kinds.length === 0) return;
    const waiting = pending.current;
    if (waiting && transaction.docChanged) {
      const start = transaction.mapping.map(waiting.from, 1);
      pending.current = {
        ...waiting,
        from: start,
        to: Math.max(start, transaction.mapping.map(waiting.to, -1)),
      };
    }
    // Only typing opens the list: not a click beside an "@" that was there, nor text that's put in.
    const typed = from.isFocused ? typedAt(from.state, kinds) : null;
    if (!typed || typed.from !== closedAt.current) closedAt.current = null;
    const now = openNow.current;
    if (now && now.mode !== 'typed') return;
    if (!typed || closedAt.current !== null || (!now && !transaction.docChanged)) {
      setOpen(null);
      return;
    }
    if (now?.from === typed.from && now.query === typed.query) return;
    setOpen({ mode: 'typed', spot: now?.spot ?? spotOf(typed.from), ...typed });
    setActive(null);
  };

  const onBlur = () => {
    if (openNow.current?.mode === 'typed') setOpen(null);
  };

  const count = `${String(choices.length)} ${choices.length === 1 ? 'match' : 'matches'}.`;
  const live = shown ? `${count} Up and Down choose one, Enter puts it in.` : status;

  const wrap = (children: ReactNode): ReactNode => {
    if (kinds.length === 0) return children;
    const spot = open?.spot;
    return (
      <SaidContext.Provider value={said}>
        {children}
        <span
          ref={anchor}
          aria-hidden="true"
          className="pointer-events-none absolute w-px"
          style={
            spot ? { left: spot.left, top: spot.top, height: spot.height } : { left: 0, top: 0 }
          }
        />
        <p role="status" className="sr-only">
          {live}
        </p>
        <Anchored
          anchor={anchor}
          isPassive
          isOpen={shown}
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
          label={`Find ${oneOf(offered)}`}
        >
          <PickList
            id={listId}
            label={`Matches for ${oneOf(offered)}`}
            items={items}
            active={at}
            onActive={setActive}
            onPick={pick}
          />
        </Anchored>
        <Anchored
          anchor={anchor}
          isOpen={open?.mode === 'search'}
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
          label={`Find ${oneOf(offered)}`}
        >
          <input
            // The popover is this search, so typing starts in it.
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            role="combobox"
            aria-label={`Search ${offered.map((kind) => (kind.collection?.label ?? kind.label).toLowerCase()).join(', ')}`}
            aria-expanded={items.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={at >= 0 ? pickId(listId, at) : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder="Search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(null);
            }}
            onKeyDown={(event) => {
              onListKey({
                key: event.key,
                isComposing: event.nativeEvent.isComposing,
                preventDefault: () => {
                  event.preventDefault();
                },
              });
            }}
            className={cx(
              fieldControl,
              'mb-1 shrink-0 focus:outline-2 focus:outline-offset-0 focus:outline-focus focus:outline-solid',
            )}
          />
          <PickList
            id={listId}
            label={`Matches for ${oneOf(offered)}`}
            items={items}
            active={at}
            onActive={setActive}
            onPick={pick}
          />
          {choices.length === 0 && (
            <p role="status" className="m-0 px-3 py-2 text-small text-content-muted">
              {loading ? 'Loading…' : 'Nothing matches.'}
            </p>
          )}
        </Anchored>
        <Anchored
          anchor={anchor}
          isForm
          isOpen={open?.mode === 'edit'}
          onOpenChange={(isOpen) => {
            if (!isOpen) close();
          }}
          label={open?.mode === 'edit' ? `Edit ${said(open.source).words}` : 'Edit link'}
        >
          {open?.mode === 'edit' && (
            <EditLink
              source={open.source}
              kinds={kinds}
              lists={lists}
              onDone={(source) => {
                setOpen(null);
                if (source === open.source) {
                  editor.current?.commands.focus(open.pos + 1);
                  return;
                }
                put(source, open.pos, open.pos + 1);
              }}
              onChange={(kind, words) => {
                setQuery('');
                setActive(null);
                setOpen({
                  mode: 'search',
                  spot: open.spot,
                  from: open.pos,
                  to: open.pos + 1,
                  words,
                  kinds: [kind],
                });
              }}
              onRemove={() => {
                const view = editor.current?.view;
                setOpen(null);
                if (!view) return;
                const { words } = said(open.source);
                const marks = view.state.doc.nodeAt(open.pos)?.marks ?? [];
                const { tr, schema } = view.state;
                tr.replaceWith(open.pos, open.pos + 1, schema.text(words, marks));
                tr.setSelection(TextSelection.create(tr.doc, open.pos + words.length));
                view.dispatch(tr);
                view.focus();
                setStatus('Removed the link. Its words stay.');
              }}
            />
          )}
        </Anchored>
      </SaidContext.Provider>
    );
  };

  return {
    kinds,
    search,
    onKeyDown,
    onClickOn: edit,
    onTransaction,
    onBlur,
    aria: shown
      ? {
          'aria-autocomplete': 'list',
          'aria-controls': listId,
          ...(at >= 0 ? { 'aria-activedescendant': pickId(listId, at) } : {}),
        }
      : {},
    attach,
    wrap,
  };
}

/** A link's own words, and the ways to change or drop it. */
function EditLink({
  source,
  kinds,
  lists,
  onDone,
  onChange,
  onRemove,
}: {
  source: string;
  kinds: readonly LinkKind[];
  lists: ReturnType<typeof useEntryLists>;
  onDone: (source: string) => void;
  onChange: (kind: LinkKind, words: string) => void;
  onRemove: () => void;
}) {
  const found = readLink(
    source,
    kinds.map((kind) => kind.link),
  );
  const kind = kinds.find((one) => one.link === found?.link);
  const list = found && lists.get(found.link.collection);
  const entry = list?.entries.find((one) => one.id === found?.id);
  const usual = kind && entry ? wordsOf(kind.link, entry) : '';
  const [words, setWords] = useState(found?.text ?? usual);
  if (!found || !kind) return null;
  const where = (kind.collection?.label ?? kind.label).toLowerCase();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        // The entry's form is around this one on the page's tree, and it saves.
        event.stopPropagation();
        onDone((entry ? sourceFor(kind.link, entry, words) : null) ?? source);
      }}
    >
      <p className="m-0 font-semibold">{entry?.title ?? found.id}</p>
      {entry && takesWords(kind.link) && (
        <TextField
          label="Words shown"
          value={words}
          onChange={setWords}
          description={`Left empty, it shows “${usual}”.`}
        />
      )}
      {!entry && list?.complete && (
        <p className="m-0 text-small text-danger">
          This isn’t in {where} any more. Change it, or remove the link.
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        {entry && takesWords(kind.link) && <Button type="submit">Done</Button>}
        <Button
          variant="quiet"
          onPress={() => {
            onChange(kind, found.text ?? '');
          }}
        >
          Change
        </Button>
        <Button variant="quiet" onPress={onRemove}>
          Remove link
        </Button>
      </div>
    </form>
  );
}
