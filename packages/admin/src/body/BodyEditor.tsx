import { Extension, type AnyExtension, type Editor, type JSONContent } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { Markdown, type MarkdownManager } from '@tiptap/markdown';
import type { Node } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  Selection,
  TextSelection,
  type EditorState,
} from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { EditorContent, ReactNodeViewRenderer, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  assembleBody,
  mediaReference,
  type A11yNote,
  type BodyFormat,
  type BodyIssue,
  type ParseBodyOptions,
  type TableValue,
  type TagSyntax,
} from '@vespercms/core';
import {
  Button,
  Checkbox,
  Chevron,
  Dialog,
  Icon,
  Menu,
  TextArea,
  ToggleButton,
  ToolbarSeparator,
  ToolButton,
  Toolbar,
  cx,
} from '@vespercms/ui';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { FieldPeople } from '../cloud/people.tsx';
import { NoteText } from '../a11y/FieldNotes.tsx';
import { Boundary } from '../app/Boundary.tsx';
import { useStudio } from '../app/context.tsx';
import { PageList, usePageAt } from '../editor/PagePicker.tsx';
import { LineBreak } from './hard-break.ts';
import { PLAIN_BLOCKS } from './plain-blocks.ts';
import { MediaPicker } from '../media/MediaPicker.tsx';
import { inputClass } from '../widgets/basic.tsx';
import { catalogOf, headingOf } from './catalog.ts';
import { chipInfo, tagValues } from './chips.ts';
import { bodyNotes, noteDecorations } from './compare.ts';
import {
  enclosingContainer,
  insertBlock,
  isManaged,
  moveBlock,
  removeBlock,
  selectBlock,
  selectedNode,
} from './commands.ts';
import {
  bodyItems,
  buildDocument,
  nodeText,
  snapshot,
  sourceLabel,
  tableEdit,
  type BodyDocument,
} from './document.ts';
import {
  InsertMenu,
  SlashCommands,
  SlashList,
  choicesAt,
  filterChoices,
  slashAttributes,
  useSlashIds,
  type InsertChoice,
} from './insert.tsx';
import {
  BlockIndex,
  SourceBlock,
  VesperCard,
  VesperInline,
  VesperTable,
  containerTypes,
  type ContainerTypes,
} from './nodes.ts';
import { revealInEditor, revealInSource } from './reveal.ts';
import { scrollClearOfToolbar } from './scroll.ts';
import { stuckToolbar } from './stuck-toolbar.ts';
import { isMac, shortcut } from './shortcuts.ts';
import { BlockSettings, partialFiles, relativePath } from './settings.tsx';
import { useFileUrl } from '../app/file-url.tsx';
import { bodyChecks } from './checks.ts';
import { BodyUiContext, type BodyUi } from './ui.ts';
import { TableView } from './TableView.tsx';
import { CardView, ContainerView, ImageView, InlineView, SourceView } from './views.tsx';

export type BodyEditorProps = {
  /** The text's id, which its label and help follow; `entry-body` when absent. */
  id?: string;
  /** The body text, LF line endings, without the line breaks after the frontmatter. */
  value: string;
  onChange: (value: string) => void;
  format: BodyFormat;
  disabled: boolean;
  /** The entry's file, so images are stored relative to it. */
  entryPath: string;
  /** Where images uploaded into the body go. */
  imageFolder: string;
  /** Files a Markdoc partial can point at, once loaded (Markdoc bodies only). */
  partials?: readonly string[] | null;
  /** Problems in the whole body, from the last check: listed under the source view. */
  issues?: readonly BodyIssue[];
  /** Accessibility notes about the body (spec §6.18), listed under it. */
  notes?: readonly A11yNote[];
  /** Filled with the editor's actions, for the entry's notes drawer. */
  apiRef?: RefObject<BodyApi | null>;
  /** Changes when `value` comes from someone else's save: the writing view reads its text only when it's made. */
  drawn?: number;
  /** The level the body's top headings should have (the collection's `headingStart`); 2 when absent. */
  headingStart?: number;
  /** `:::note` boxes are blocks in this collection (`CollectionManifest.asides`). */
  asides?: boolean;
  /** An earlier version, shown to be read: the body as it is now, which its blocks are compared with. */
  comparedWith?: string;
};

/** What the rest of the entry editor can ask of the body editor. */
export type BodyApi = {
  /** Puts the cursor on the place a note points at, in whichever view is open, and focuses it. */
  reveal: (note: A11yNote) => void;
  /** The same for an offset in the body's text: a block chosen in the preview. */
  revealAt: (offset: number) => void;
  /** Keeps the cursor, if it's in the text, for when `drawn` next changes. */
  hold: () => void;
};

const FORMAT_NAMES: Record<BodyFormat, string> = { md: 'Markdown', mdx: 'MDX', mdoc: 'Markdoc' };

/**
 * The body editor (spec §6.5): a writing view and a source view. The writing
 * view owns only the blocks it can show faithfully, and saves splice changed
 * blocks into the original text, so untouched blocks never change. Markdoc
 * tags and declared MDX components are blocks with settings (spec §6.5.1,
 * §6.5.2); everything else it can't show is a protected source block.
 */
export const BodyEditor = memo(function BodyEditor(props: BodyEditorProps) {
  const [mode, setMode] = useState<'writing' | 'source'>('writing');
  // Each switch back to the writing view rebuilds it from the current text.
  const [generation, setGeneration] = useState(0);
  const { id = 'entry-body' } = props;
  const formatName = FORMAT_NAMES[props.format];
  const blocking = (props.issues ?? []).filter((issue) => issue.level === 'error');
  const notes = props.notes ?? [];
  // The writing view registers how it reveals a place; the source view is a plain text area.
  const writingReveal = useRef<((offset: number) => void) | null>(null);
  const writing = useRef<Editor | null>(null);
  const held = useRef<HeldCursor | null>(null);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  const revealRange = useCallback(
    (start: number, end: number) => {
      const textarea = document.getElementById(id);
      if (modeRef.current === 'source' && textarea instanceof HTMLTextAreaElement)
        revealInSource(textarea, start, end);
      else writingReveal.current?.(start);
    },
    [id],
  );
  const reveal = useCallback(
    (note: A11yNote) => {
      if (note.target.kind === 'body') revealRange(note.target.start, note.target.end);
    },
    [revealRange],
  );
  const { apiRef } = props;
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      reveal,
      revealAt: (offset) => {
        revealRange(offset, offset);
      },
      hold: () => {
        const editor = writing.current;
        held.current = editor?.isFocused
          ? {
              doc: editor.state.doc,
              anchor: editor.state.selection.anchor,
              head: editor.state.selection.head,
            }
          : null;
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, reveal, revealRange]);

  return (
    // A region named "Body": the text's own headings stay real headings, so
    // people can move through them while editing, and screen readers say
    // they're in the body when a heading list or quick navigation lands there.
    <section aria-labelledby={`${id}-label`} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={`${id}-label`} className="text-label text-content">
          Body
        </span>
        {props.comparedWith === undefined && (
          <FieldPeople path={props.entryPath} field="" className="ml-auto" />
        )}
        {props.comparedWith !== undefined ? null : mode === 'writing' ? (
          // For whoever knows the format: most editors never need it, so it isn't on the page.
          <Menu
            label="More for the body"
            items={[{ id: 'source', label: `Edit as ${formatName}` }]}
            onAction={() => {
              setMode('source');
            }}
          />
        ) : (
          <Button
            variant="quiet"
            onPress={() => {
              setGeneration((n) => n + 1);
              setMode('writing');
            }}
          >
            Back to the writing view
          </Button>
        )}
      </div>
      {mode === 'writing' ? (
        // The text is the entry form's, outside this, so a failure in here can't lose it.
        <Boundary
          fallback={(again) => (
            <div
              role="alert"
              className="flex flex-col items-start gap-4 rounded-md border border-border p-4"
            >
              <p>
                The writing view stopped working. Your text is still here: open it again, or choose
                Edit as {formatName} in the “…” menu.
              </p>
              <Button onPress={again}>Open it again</Button>
            </div>
          )}
        >
          <WritingView
            key={`${String(generation)}:${String(props.drawn ?? 0)}`}
            {...props}
            revealRef={writingReveal}
            editorRef={writing}
            heldRef={held}
          />
        </Boundary>
      ) : (
        <>
          <textarea
            id={id}
            data-entry-body=""
            aria-labelledby={`${id}-label`}
            aria-describedby={cx(`${id}-source-help`, blocking.length > 0 && `${id}-issues`)}
            aria-invalid={blocking.length > 0 || undefined}
            value={props.value}
            onChange={(event) => {
              props.onChange(event.target.value);
            }}
            rows={20}
            spellCheck={false}
            disabled={props.disabled}
            className={cx(inputClass, 'resize-y font-mono text-small leading-relaxed')}
          />
          <p id={`${id}-source-help`} className="text-small text-content-muted">
            The whole body as {formatName}, exactly as it’s saved.
          </p>
          {blocking.length > 0 && (
            <ul id={`${id}-issues`} className="flex flex-col gap-1 text-small text-danger">
              {blocking.map((issue) => (
                <li key={`${String(issue.line)}${issue.message}`}>
                  Line {issue.line}: {issue.message}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <BodyNotes id={id} notes={notes} lines={mode === 'source'} onShow={reveal} />
    </section>
  );
});

/**
 * The body's accessibility notes (spec §6.18), under the body: each names
 * what it's about and has a Show button that takes the cursor there.
 */
function BodyNotes({
  id: body,
  notes,
  lines,
  onShow,
}: {
  /** The body's own id. */
  id: string;
  notes: readonly A11yNote[];
  /** In the source view, each note says its line. */
  lines: boolean;
  onShow: (note: A11yNote) => void;
}) {
  if (notes.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <p id={`${body}-a11y-label`} className="text-label text-content">
        Accessibility notes in the body
      </p>
      <ul aria-labelledby={`${body}-a11y-label`} className="m-0 flex list-none flex-col gap-2 p-0">
        {notes.map((note, index) => {
          const id = `${body}-a11y-${String(index)}`;
          return (
            <li
              key={id}
              className="flex flex-wrap items-start justify-between gap-2 text-small text-content"
            >
              <p id={id} className="m-0 flex min-w-0 flex-1 gap-2">
                <Icon name="warning" size={16} className="mt-0.5 text-warning" />
                <span>
                  {lines && note.target.kind === 'body' ? `Line ${String(note.target.line)}. ` : ''}
                  <NoteText note={note} />
                </span>
              </p>
              <Button
                variant="quiet"
                aria-describedby={id}
                onPress={() => {
                  onShow(note);
                }}
              >
                Show
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const ReactSourceBlock = SourceBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(SourceView);
  },
});
const ReactCard = VesperCard.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CardView);
  },
});
const ReactInline = VesperInline.extend({
  addNodeView() {
    return ReactNodeViewRenderer(InlineView, { as: 'span' });
  },
});
const ReactImage = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ImageView, { as: 'span' });
  },
});
const ReactTable = VesperTable.extend({
  addNodeView() {
    return ReactNodeViewRenderer(TableView, {
      // The grid and its actions own their events: a click on a cell focuses
      // the cell, rather than selecting the whole table in the text.
      stopEvent: ({ event }) =>
        event.target instanceof Element && event.target.closest('[data-vesper-table-ui]') !== null,
    });
  },
});

/**
 * Holds what the editor's extensions need from the latest render (they are
 * made once, with the editor).
 */
class Bridge {
  actions: EditorActions = { open: () => undefined, insert: () => undefined, disabled: true };
  update(actions: EditorActions): void {
    this.actions = actions;
  }
}

type EditorActions = {
  open: (pos: number) => void;
  insert: (choice: InsertChoice, range?: { from: number; to: number }) => void;
  disabled: boolean;
};

/**
 * The body's keys: Escape inside a frame selects the frame, and on a
 * selected block (or in plain text) moves to the toolbar, so leaving the
 * editor never depends on Tab, which indents list items. Enter on a
 * selected block opens its settings; Alt+↑ and Alt+↓ move it. Ctrl+Home
 * and Ctrl+End (⌘↑ and ⌘↓) go to the text's ends. On a Mac, ⇧⌘← and ⇧⌘→
 * beside a chip are left to the browser.
 */
function bodyShortcuts(options: {
  containers: ContainerTypes;
  actions: () => EditorActions;
  onLink: () => void;
}) {
  const { containers, actions } = options;
  const move = (editor: Editor, direction: -1 | 1): boolean => {
    if (actions().disabled) return false;
    const selected = selectedNode(editor, containers);
    const pos =
      selected && selected.type !== 'vesperInline'
        ? selected.pos
        : enclosingContainer(editor, containers);
    if (pos === null) return false;
    moveBlock(editor, pos, direction);
    return true;
  };
  return Extension.create({
    name: 'vesperShortcuts',
    addKeyboardShortcuts() {
      const editor = this.editor;
      return {
        'Mod-k': () => {
          options.onLink();
          return true;
        },
        Escape: () => {
          if (!selectedNode(editor, containers)) {
            const container = enclosingContainer(editor, containers);
            if (container !== null) {
              selectBlock(editor, container);
              return true;
            }
          }
          // The formatting toolbar sits just before the text, in the same body editor.
          editor.view.dom
            .closest('[data-vesper-body]')
            ?.querySelector<HTMLElement>('[role="toolbar"] button')
            ?.focus();
          return true;
        },
        Enter: () => {
          const selected = selectedNode(editor, containers);
          if (!selected || actions().disabled) return false;
          actions().open(selected.pos);
          return true;
        },
        'Alt-ArrowUp': () => move(editor, -1),
        'Alt-ArrowDown': () => move(editor, 1),
        // The text's ends, a block there included: the browser's own move can't land on a
        // table or a card that starts or ends the body, and leaves the caret where it was.
        [isMac ? 'Mod-ArrowUp' : 'Mod-Home']: () => toEdge(editor, 'start'),
        [isMac ? 'Mod-ArrowDown' : 'Mod-End']: () => toEdge(editor, 'end'),
      };
    },
    addProseMirrorPlugins() {
      return [
        new Plugin({
          props: {
            handleDOMEvents: {
              // True here leaves the key to the browser: ProseMirror neither
              // handles it nor prevents its default.
              keydown: (view, event) => selectsLineOverLeaf(view, event),
            },
          },
        }),
      ];
    },
  });
}

type HeldCursor = { doc: Node; anchor: number; head: number };

/** Where a position in `before` is in `after`: past whatever changed ahead of it. */
function movedPosition(before: Node, after: Node, pos: number): number {
  const start = before.content.findDiffStart(after.content);
  if (start === null || pos <= start) return pos;
  const end = before.content.findDiffEnd(after.content);
  if (!end || pos < end.a) return Math.min(start, after.content.size);
  return Math.min(pos + end.b - end.a, after.content.size);
}

/** The text's start or end: a text position, or the block there, as the arrow keys select it. */
function toEdge(editor: Editor, edge: 'start' | 'end'): boolean {
  const { doc } = editor.state;
  const selection = edge === 'start' ? Selection.atStart(doc) : Selection.atEnd(doc);
  editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView());
  return true;
}

/**
 * Whether the key is ⇧⌘← or ⇧⌘→ on a Mac with a chip, or another leaf such
 * as a line break, beside the caret on the side the key extends to. There
 * ProseMirror extends the selection over that one node, whatever else is
 * held, and stops the browser's own move to the visual line's end, which
 * is the one that knows where a wrapped line ends (DECISIONS.md, "⇧⌘← and
 * ⇧⌘→ beside a chip are the browser's").
 */
function selectsLineOverLeaf(view: EditorView, event: KeyboardEvent): boolean {
  if (!isMac || !event.shiftKey || !event.metaKey || event.altKey || event.ctrlKey) return false;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return false;
  const { selection } = view.state;
  if (!(selection instanceof TextSelection)) return false;
  // The side ProseMirror reads the key as, the way it does in Chrome.
  const backward = (event.key === 'ArrowLeft') !== (getComputedStyle(view.dom).direction === 'rtl');
  const node = backward ? selection.$head.nodeBefore : selection.$head.nodeAfter;
  return node !== null && !node.isText && node.isLeaf;
}

/** Moves focus into a table's grid, onto the cell last used. */
function focusGrid(dom: HTMLElement): void {
  const cell =
    dom.querySelector<HTMLElement>('[data-vesper-active]') ??
    dom.querySelector<HTMLElement>('[role="grid"] [aria-colindex]');
  cell?.focus();
}

/** A name for the selected block, read out when the arrow keys land on it. */
function selectionAnnouncement(editor: Editor, ui: Pick<BodyUi, 'catalog' | 'containers'>): string {
  // Only for someone in the text: a body with no text at all opens with its last block selected.
  if (!editor.isFocused) return '';
  const selected = selectedNode(editor, ui.containers);
  if (!selected) return '';
  const node = editor.state.doc.nodeAt(selected.pos);
  if (!node) return '';
  if (node.type.name === 'vesperTable') {
    const value = node.attrs.value as TableValue;
    const columns = value.columns.length;
    const rows = value.rows.length;
    return `Table, ${String(columns)} ${columns === 1 ? 'column' : 'columns'} and ${String(rows)} ${rows === 1 ? 'row' : 'rows'}, selected. Press Enter to edit its cells.`;
  }
  let label: string;
  if (node.type.name === 'sourceBlock') label = sourceLabel(String(node.attrs.blockType ?? ''));
  else if (node.type.name === 'vesperInline') {
    const info = chipInfo(String(node.attrs.source));
    const kind = info.name ? ui.catalog.find(info.syntax, info.name) : undefined;
    label =
      kind?.label ??
      (info.kind === 'variable' ? 'Variable' : info.kind === 'annotation' ? 'Annotation' : 'Tag');
  } else {
    const syntax = node.attrs.syntax as TagSyntax;
    const name = String(node.attrs.name);
    const source = String(node.attrs.open ?? node.attrs.source ?? '');
    const { values } = tagValues(syntax, source);
    label = headingOf(ui.catalog.find(syntax, name), syntax, name, values).label;
  }
  return `${label} selected. Press Enter for its settings.`;
}

/** A block's words on one line: its text, or what it's written as where it has none. */
function blockWords(editor: Editor, node: JSONContent, markdown: MarkdownManager): string {
  const read = editor.schema.nodeFromJSON(node);
  const words = read.textBetween(0, read.content.size, ' ', ' ').trim() || written(node, markdown);
  return words.length > 400 ? `${words.slice(0, 400)}…` : words;
}

function written(node: JSONContent, markdown: MarkdownManager): string {
  const { text, source } = node.attrs ?? {};
  if (typeof text === 'string') return text.trim();
  if (typeof source === 'string') return source.trim();
  if (node.type === 'vesperTable') return 'a table';
  return nodeText(node, markdown).trim() || 'an empty line';
}

function WritingView({
  value,
  onChange,
  format,
  disabled,
  entryPath,
  imageFolder,
  partials = null,
  headingStart = 2,
  asides = false,
  revealRef,
  editorRef,
  heldRef,
  id = 'entry-body',
  comparedWith,
}: BodyEditorProps & {
  revealRef: RefObject<((offset: number) => void) | null>;
  editorRef: RefObject<Editor | null>;
  heldRef: RefObject<HeldCursor | null>;
}) {
  const { manifest, loadMdxProps } = useStudio();
  // What this site's bodies may hold besides plain Markdown.
  const parsing = useMemo<ParseBodyOptions>(
    () => ({
      ...(manifest.markdoc ? { markdoc: manifest.markdoc.options } : {}),
      ...(asides ? { asides } : {}),
    }),
    [manifest.markdoc, asides],
  );
  const model = useRef<{ built: BodyDocument; initial: Map<string, string> } | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const [linkOpen, setLinkOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [picking, setPicking] = useState(false);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const previewUrl = useFileUrl(imagePath);
  const [settingsAt, setSettingsAt] = useState<number | null>(null);
  const slashIds = useSlashIds();
  // What a table says about its changes ("Row added below row 3.").
  const [said, setSaid] = useState('');
  const newTable = useRef(false);

  // The schema is made once per editor: the catalog decides its node types.
  const [setup] = useState(() => {
    const catalog = catalogOf(manifest, format, asides);
    const containers = containerTypes(catalog);
    return { catalog, containers };
  });
  const { catalog, containers } = setup;
  // The editor's extensions are made once, so they reach the latest props through this.
  const [bridge] = useState(() => new Bridge());

  const [extensions] = useState<AnyExtension[]>(() => {
    const choices = (state: EditorState) => choicesAt(state, catalog, containers);
    return [
      StarterKit.configure({
        // Underline has no Markdown; a trailing empty line would add text nobody typed.
        underline: false,
        trailingNode: false,
        // Breaks are written as a backslash (hard-break.ts).
        hardBreak: false,
        // Lists and quotes that hold only plain text (plain-blocks.ts).
        listItem: false,
        blockquote: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      }),
      LineBreak,
      ...PLAIN_BLOCKS,
      ReactImage.configure({ inline: true }),
      Markdown,
      BlockIndex,
      ReactSourceBlock,
      ReactCard,
      ReactInline,
      ReactTable,
      ...containers.extensions.map((extension) =>
        (extension as ReturnType<typeof VesperCard.extend>).extend({
          addNodeView() {
            return ReactNodeViewRenderer(ContainerView);
          },
        }),
      ),
      SlashCommands({
        ...slashIds,
        choices,
        choose: (choice, range) => {
          bridge.actions.insert(choice, range);
        },
        disabled: () => bridge.actions.disabled,
      }),
      bodyShortcuts({
        containers,
        actions: () => bridge.actions,
        onLink: () => {
          setLinkOpen(true);
        },
      }),
    ];
  });

  const editor = useEditor({
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editable: !disabled,
    extensions,
    editorProps: {
      handleScrollToSelection: (view) => scrollClearOfToolbar(view, toolbarRef.current),
      attributes: (state): Record<string, string> =>
        comparedWith !== undefined
          ? // Read as part of the page, not a box to type in.
            {
              id,
              role: 'group',
              'aria-labelledby': `${id}-label`,
              class: 'vesper-body px-4 py-3 text-body outline-none',
            }
          : {
              id,
              'data-entry-body': '',
              'aria-labelledby': `${id}-label`,
              'aria-describedby': `${id}-help`,
              // The frame around the toolbar and text draws the boundary and the focus ring.
              class:
                'vesper-body min-h-72 resize-y overflow-y-auto px-4 py-3 text-body outline-none',
              // A textbox, or a combobox while the "/" list is open.
              ...slashAttributes(state, {
                ...slashIds,
                count: (query) =>
                  filterChoices(choicesAt(state, catalog, containers), query).length,
              }),
            },
    },
    onCreate: ({ editor: created }) => {
      const built = buildDocument(value, {
        format,
        markdown: created.markdown as MarkdownManager,
        catalog,
        containers,
        ...parsing,
      });
      created.commands.setContent(built.doc, { emitUpdate: false });
      // setContent maps the empty document's caret to the end, which selects a last block
      // that's a tag, so it was outlined and nothing fit the toolbar's Insert until a click.
      // The caret starts in the first text instead, as when an editor is given its content.
      const start = Selection.findFrom(created.state.doc.resolve(0), 1, true);
      if (start) created.view.dispatch(created.state.tr.setSelection(start));
      // Drawn again with someone else's words in it, the cursor goes back where it was.
      const cursor = heldRef.current;
      heldRef.current = null;
      if (cursor) {
        const { doc, tr } = created.state;
        // In this editor's own schema: nodes of the last editor's never compare as equal.
        const before = created.schema.nodeFromJSON(cursor.doc.toJSON());
        const at = (pos: number) => doc.resolve(movedPosition(before, doc, pos));
        created.view.dispatch(
          tr.setSelection(TextSelection.between(at(cursor.anchor), at(cursor.head))),
        );
        created.view.focus();
      }
      model.current = { built, initial: snapshot(created.getJSON(), containers) };
      if (comparedWith !== undefined && comparedWith !== value) {
        const markdown = created.markdown as MarkdownManager;
        const now = buildDocument(comparedWith, {
          format,
          markdown,
          catalog,
          containers,
          ...parsing,
        });
        const notes = bodyNotes(built.doc.content ?? [], now.doc.content ?? [], (node) =>
          blockWords(created, node, markdown),
        );
        const marks = noteDecorations(created.state.doc, notes);
        created.registerPlugin(new Plugin({ props: { decorations: () => marks } }));
      }
    },
    onUpdate: ({ editor: updated }) => {
      if (!model.current) return;
      const items = bodyItems(updated.getJSON(), model.current.initial, {
        markdown: updated.markdown as MarkdownManager,
        containers,
        parsed: model.current.built.parsed,
        format,
        ...parsing,
      });
      onChangeRef.current(assembleBody(model.current.built.parsed, items));
    },
  });

  function insertChoice(choice: InsertChoice, range?: { from: number; to: number }) {
    // A new table opens with its first cell being edited.
    newTable.current = choice.kind.builtin === 'table';
    const pos = insertBlock(
      editor,
      choice.kind,
      choice.shape,
      containers,
      range,
      defaultsFor(choice),
    );
    // A new tag with attributes opens its settings straight away (spec §6.5.1), or
    // its first part's do: an accordion has nothing to set, but its first item has a title.
    if (pos === null) return;
    if (choice.kind.fields.length > 0 || choice.shape === 'inline') setSettingsAt(pos);
    else if (containers.partOf(choice.kind)?.fields.length) setSettingsAt(pos + 1);
  }

  /** A new partial starts out pointing at the first partial file, so it's valid from the start. */
  function defaultsFor(choice: InsertChoice): Record<string, unknown> {
    if (choice.kind.builtin !== 'partial') return {};
    const [first] = partialFiles(partials ?? [], entryPath);
    return first ? { file: relativePath(entryPath, first) } : {};
  }

  useEffect(() => {
    bridge.update({
      open: (pos) => {
        // A table has no settings: Enter moves into its cells, onto the one last used.
        if (editor.state.doc.nodeAt(pos)?.type.name === 'vesperTable') {
          const dom = editor.view.nodeDOM(pos);
          if (dom instanceof HTMLElement) focusGrid(dom);
          return;
        }
        setSettingsAt(pos);
      },
      insert: insertChoice,
      disabled,
    });
  });

  const checks = useMemo(
    () => bodyChecks({ manifest, format, loadMdxProps, partials, entryPath }),
    [manifest, format, loadMdxProps, partials, entryPath],
  );
  const ui = useMemo<BodyUi>(
    () => ({
      catalog,
      containers,
      disabled,
      checks,
      partials,
      entryPath,
      openSettings: (pos) => {
        setSettingsAt(pos);
      },
      move: (pos, direction) => {
        const moved = moveBlock(editor, pos, direction);
        if (moved !== null) setSettingsAt((open) => (open === null ? null : moved));
      },
      remove: (pos) => {
        removeBlock(editor, pos);
      },
      announce: (message) => {
        // A different string each time, so the same words are said again.
        setSaid((previous) => (previous === message ? `${message}\u00a0` : message));
      },
      checkTable: (path, value) =>
        tableEdit(path, value, {
          markdown: editor.markdown as MarkdownManager,
          containers,
          format,
          ...(model.current ? { parsed: model.current.built.parsed } : {}),
          ...parsing,
        }),
      takeNewTable: () => {
        const fresh = newTable.current;
        newTable.current = false;
        return fresh;
      },
    }),
    [catalog, containers, disabled, checks, partials, entryPath, editor, format, parsing],
  );

  // How a note's Show finds its block: by the current text, parsed again.
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });
  useEffect(() => {
    revealRef.current = (offset) => {
      revealInEditor(editor, valueRef.current, offset, {
        format,
        containers,
        ...parsing,
      });
    };
    return () => {
      revealRef.current = null;
    };
  }, [editor, format, containers, parsing, revealRef]);

  useEffect(() => {
    editorRef.current = editor;
    return () => {
      editorRef.current = null;
    };
  }, [editor, editorRef]);

  const announcement = useEditorState({
    editor,
    selector: ({ editor: e }) => selectionAnnouncement(e, { catalog, containers }),
  });
  const hasBlocks = catalog.kinds.size > 0;

  return (
    <BodyUiContext.Provider value={ui}>
      <div data-vesper-body="" className="flex flex-col gap-2">
        {/*
         * One hairline frame holds the toolbar and the text. Focus in the text
         * rings the frame; the toolbar's buttons ring themselves.
         */}
        <div
          className={cx(
            'rounded-md border border-border-strong bg-surface-raised',
            'has-[[data-entry-body]:focus-visible]:outline-2 has-[[data-entry-body]:focus-visible]:outline-solid has-[[data-entry-body]:focus-visible]:outline-offset-2 has-[[data-entry-body]:focus-visible]:outline-focus',
            'has-[[data-entry-body]:focus-visible]:ring-6 has-[[data-entry-body]:focus-visible]:ring-(color:--glow-focus)',
          )}
        >
          {/*
           * Stuck below the bar while the text scrolls, so the tools stay at
           * hand in a long body. Opaque, not glass: it covers text being edited.
           */}
          {comparedWith === undefined && (
            <div ref={toolbarRef} className={stuckToolbar}>
              <FormatToolbar
                editor={editor}
                disabled={disabled}
                headingStart={headingStart}
                onLink={() => {
                  setLinkOpen(true);
                }}
                onImage={() => {
                  setPicking(true);
                }}
                insert={
                  <InsertMenu
                    editor={editor}
                    choices={(state) => choicesAt(state, catalog, containers)}
                    onChoose={(choice) => {
                      insertChoice(choice);
                    }}
                    disabled={disabled}
                  />
                }
              />
            </div>
          )}
          <EditorContent editor={editor} />
        </div>
        <SlashList
          editor={editor}
          {...slashIds}
          choices={(state) => choicesAt(state, catalog, containers)}
          onChoose={(choice, range) => {
            insertChoice(choice, range);
          }}
        />
        <p className="sr-only" role="status">
          {announcement}
        </p>
        {/*
         * Apart from the selection's: a change made in a table's grid also
         * changes what the text's selection says, and neither may hide the other.
         */}
        <div className="sr-only" role="status">
          {said}
        </div>
        {comparedWith === undefined && (
          <p id={`${id}-help`} className="text-small text-content-muted">
            Ctrl+B bold, Ctrl+I italic, Ctrl+K link.
            {hasBlocks
              ? ' Type / to insert a block or a table. Arrow onto a block and press Enter for its settings, or onto a table for its cells; Alt+↑ and Alt+↓ move it.'
              : ' Type / to insert a table. Arrow onto a table and press Enter for its cells; Alt+↑ and Alt+↓ move it.'}{' '}
            Escape leaves a block, then the text. Dashed boxes are kept exactly as written.
          </p>
        )}

        <BlockSettings
          editor={editor}
          pos={settingsAt}
          onClose={() => {
            const pos = settingsAt;
            setSettingsAt(null);
            // Back to the text with the block still selected, so Enter reopens
            // its settings and Alt+↑/↓ or cut moves it. Only once the closing
            // dialog has put focus back in the editor (after its exit), since
            // the caret that focus brings would replace the selection.
            const dom = editor.view.dom;
            let done = false;
            const reselect = () => {
              // Someone may have left the entry in the meantime.
              if (done || editor.isDestroyed) return;
              done = true;
              dom.removeEventListener('focusin', onFocus);
              editor.view.focus();
              const node = pos === null ? null : editor.state.doc.nodeAt(pos);
              if (pos === null || !node || !isManaged(node.type.name, containers)) return;
              const { doc, tr } = editor.state;
              // An empty frame, such as one just inserted, is there to be written in:
              // with it selected, the first key typed would replace it.
              const empty = containers.kindOf(node.type.name) && node.textContent === '';
              const inside = empty ? TextSelection.near(doc.resolve(pos + 1)) : null;
              const fits = inside && inside.from < pos + node.nodeSize;
              editor.view.dispatch(tr.setSelection(fits ? inside : NodeSelection.create(doc, pos)));
            };
            const onFocus = () => setTimeout(reselect, 0);
            dom.addEventListener('focusin', onFocus);
            // In case focus was meant to go somewhere else entirely.
            setTimeout(reselect, 500);
          }}
        />
        <LinkDialog editor={editor} isOpen={linkOpen} onOpenChange={setLinkOpen} />
        <MediaPicker
          isOpen={picking}
          onOpenChange={setPicking}
          kind="image"
          folder={imageFolder}
          onChoose={(path) => {
            setImagePath(path);
          }}
        />
        <ImageAltDialog
          path={imagePath}
          previewUrl={previewUrl}
          onCancel={() => {
            setImagePath(null);
            editor.commands.focus();
          }}
          onInsert={(alt) => {
            if (!imagePath) return;
            editor
              .chain()
              .focus()
              .setImage({ src: mediaReference(imagePath, entryPath), alt })
              .run();
            setImagePath(null);
          }}
        />
      </div>
    </BodyUiContext.Provider>
  );
}

function FormatToolbar({
  editor,
  disabled,
  headingStart,
  onLink,
  onImage,
  insert,
}: {
  editor: Editor;
  disabled: boolean;
  headingStart: number;
  onLink: () => void;
  onImage: () => void;
  /** The Insert menu, for bodies whose site has tags or components. */
  insert: ReactNode;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      code: e.isActive('code'),
      level: e.isActive('heading') ? Number(e.getAttributes('heading').level) : 0,
      bullets: e.isActive('bulletList'),
      numbers: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      link: e.isActive('link'),
    }),
  });
  const chain = () => editor.chain().focus();
  return (
    <Toolbar label="Formatting">
      <ToggleButton
        icon="bold"
        label="Bold"
        shortcut={shortcut('Mod', 'B')}
        isDisabled={disabled}
        isSelected={state.bold}
        onChange={() => chain().toggleBold().run()}
      />
      <ToggleButton
        icon="italic"
        label="Italic"
        shortcut={shortcut('Mod', 'I')}
        isDisabled={disabled}
        isSelected={state.italic}
        onChange={() => chain().toggleItalic().run()}
      />
      <ToolbarSeparator />
      <TextStyleMenu editor={editor} level={state.level} start={headingStart} disabled={disabled} />
      <ToolbarSeparator />
      <ToggleButton
        icon="bullets"
        label="Bullets"
        shortcut={shortcut('Mod', 'Shift', '8')}
        isDisabled={disabled}
        isSelected={state.bullets}
        onChange={() => chain().toggleBulletList().run()}
      />
      <ToggleButton
        icon="numbers"
        label="Numbers"
        shortcut={shortcut('Mod', 'Shift', '7')}
        isDisabled={disabled}
        isSelected={state.numbers}
        onChange={() => chain().toggleOrderedList().run()}
      />
      <ToggleButton
        icon="quote"
        label="Quote"
        shortcut={shortcut('Mod', 'Shift', 'B')}
        isDisabled={disabled}
        isSelected={state.quote}
        onChange={() => chain().toggleBlockquote().run()}
      />
      <ToggleButton
        icon="code"
        label="Code"
        shortcut={shortcut('Mod', 'E')}
        isDisabled={disabled}
        isSelected={state.code}
        onChange={() => chain().toggleCode().run()}
      />
      <ToolbarSeparator />
      <ToolButton
        icon="link"
        label={state.link ? 'Edit link' : 'Link'}
        shortcut={shortcut('Mod', 'K')}
        isDisabled={disabled}
        isActive={state.link}
        onPress={onLink}
      />
      <ToolButton icon="image" label="Image" isDisabled={disabled} onPress={onImage} />
      {insert}
    </Toolbar>
  );
}

/**
 * The block under the caret as a paragraph or a heading, in one menu: six
 * toggles would crowd the toolbar. The headings start where the
 * collection's do (`headingStart`, 2 when the layout's title is the `h1`),
 * as the accessibility checks expect; Ctrl+Alt+1 to 6 still make any level.
 * Its button names the style where the caret is, at one width, so the tools
 * after it don't shift as the caret moves. Choosing sends focus back to the
 * text, as a tool does.
 */
function TextStyleMenu({
  editor,
  level,
  start,
  disabled,
}: {
  editor: Editor;
  /** The heading's level where the caret is, or 0 in a paragraph. */
  level: number;
  /** The first heading level offered. */
  start: number;
  disabled: boolean;
}) {
  const current = level === 0 ? 'Paragraph' : `Heading ${String(level)}`;
  const levels = [1, 2, 3, 4, 5, 6].filter((n) => n >= Math.min(start, 6));
  const options = [
    { id: '0', label: 'Paragraph' },
    ...levels.map((n) => ({ id: String(n), label: `Heading ${String(n)}` })),
  ];
  return (
    <Menu
      label="Text style"
      items={[]}
      onAction={() => undefined}
      trigger={
        <ToolButton
          aria-label={`Text style: ${current}`}
          isDisabled={disabled}
          className="w-28 gap-1"
        >
          <span className="min-w-0 flex-1 truncate text-left">{current}</span>
          <Chevron />
        </ToolButton>
      }
      choice={{
        title: 'Text style',
        options,
        selected: String(level),
        onChange: (id) => {
          const next = Number(id);
          if (next === 0) editor.chain().setParagraph().run();
          else
            editor
              .chain()
              .setHeading({ level: next as 1 | 2 | 3 | 4 | 5 | 6 })
              .run();
        },
        onClosed: () => {
          editor.commands.focus();
        },
      }}
    />
  );
}

export function LinkDialog({
  editor,
  isOpen,
  onOpenChange,
}: {
  editor: Editor;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const current = editor.getAttributes('link').href as string | undefined;
  const close = () => {
    onOpenChange(false);
    editor.commands.focus();
  };
  return (
    <Dialog
      title={current ? 'Edit link' : 'Add a link'}
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (open) onOpenChange(true);
        else close();
      }}
    >
      {isOpen && <LinkForm editor={editor} current={current} onDone={close} />}
    </Dialog>
  );
}

function LinkForm({
  editor,
  current,
  onDone,
}: {
  editor: Editor;
  current: string | undefined;
  onDone: () => void;
}) {
  const [href, setHref] = useState(current ?? '');
  const linked = usePageAt()(href.trim());
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const url = href.trim();
        if (url === '') editor.chain().focus().extendMarkRange('link').unsetLink().run();
        else if (current === undefined && editor.state.selection.empty) {
          // With nothing selected there are no words to link, so the page's title (or the address) goes in.
          const text = linked?.title ?? url;
          const marks = [{ type: 'link', attrs: { href: url } }];
          editor.chain().focus().insertContent({ type: 'text', text, marks }).run();
        } else editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
        onDone();
      }}
    >
      <PageList
        label="Page or web address"
        description={
          linked
            ? `Links to the page “${linked.title}”.`
            : 'Choose a page, search by title, or type an address such as https://example.com.'
        }
        value={href}
        onChange={setHref}
        noMatches="No page matches, so this is used as the address, just as it’s typed."
      />
      <div className="flex flex-wrap justify-end gap-3">
        {current && (
          <Button
            variant="quiet"
            onPress={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              onDone();
            }}
          >
            Remove link
          </Button>
        )}
        <Button type="submit" variant="primary">
          {current ? 'Update link' : 'Add link'}
        </Button>
      </div>
    </form>
  );
}

/** Alt text before an image goes into the body: required, unless it's decorative. */
function ImageAltDialog({
  path,
  previewUrl,
  onCancel,
  onInsert,
}: {
  path: string | null;
  previewUrl: string;
  onCancel: () => void;
  onInsert: (alt: string) => void;
}) {
  const [alt, setAlt] = useState('');
  const [decorative, setDecorative] = useState(false);
  const [missing, setMissing] = useState(false);
  return (
    <Dialog
      title="Describe the image"
      isOpen={path !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!decorative && alt.trim() === '') {
            setMissing(true);
            return;
          }
          onInsert(decorative ? '' : alt.trim());
          setAlt('');
          setDecorative(false);
          setMissing(false);
        }}
      >
        {previewUrl && (
          <img src={previewUrl} alt="" className="max-h-40 self-start rounded-md object-contain" />
        )}
        {path && (
          <p className="text-small text-content-muted">{path.slice(path.lastIndexOf('/') + 1)}</p>
        )}
        {!decorative && (
          <TextArea
            label="Alt text"
            isRequired
            description="Describe what this image communicates here."
            value={alt}
            onChange={(next) => {
              setAlt(next);
              setMissing(false);
            }}
            isInvalid={missing}
            errorMessage="Describe the image, or mark it decorative."
            rows={2}
          />
        )}
        <Checkbox isSelected={decorative} onChange={setDecorative}>
          Decorative image (it adds nothing a reader needs)
        </Checkbox>
        <div className="flex justify-end">
          <Button type="submit" variant="primary">
            Insert image
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
