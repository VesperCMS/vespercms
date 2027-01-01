import { Extension, type Editor, type JSONContent, type MarkdownToken } from '@tiptap/core';
import { Markdown, type MarkdownManager } from '@tiptap/markdown';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { findLinks, type InlineLink } from '@vespercms/core';
import { hasPlaceholderCharacters, restoreChips, withPlaceholders } from '../body/chips.ts';
import { dropEndBreaks, LineBreak } from '../body/hard-break.ts';
import { ToggleButton, ToolButton, Toolbar, ToolbarSeparator, cx } from '@vespercms/ui';
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { LinkDialog } from '../body/BodyEditor.tsx';
import { scrollClearOfToolbar } from '../body/scroll.ts';
import { stuckToolbar } from '../body/stuck-toolbar.ts';
import { shortcut } from '../body/shortcuts.ts';
import type { WidgetProps } from '../types.ts';
import type { ValuePath } from '../editor/values.ts';
import { inputClass } from './basic.tsx';
import { linkExtensions, useEntryLinks } from './entry-link.tsx';
import { oneOf, type LinkKind } from './link-places.ts';
import { focusFrame, LinesContext, type Line, type Lines } from './lines.ts';

/*
 * Markdown in frontmatter (spec §6.3.2): a compact editor for short rich
 * text, with bold, italic, code, links and (unless the field is inline)
 * paragraphs and lists. Nothing is rewritten until someone edits it. A
 * value that uses Markdown this editor can't show faithfully is edited as
 * plain text, and the field says so.
 *
 * A field can link to another collection's entries (widgets/entry-link.tsx),
 * and a list of one-line texts is edited as lines (widgets/lines.ts), where
 * the list has the frame, the toolbar and the keys between its lines.
 */

const ALLOWED = new Set([
  'doc',
  'paragraph',
  'text',
  'hardBreak',
  'bulletList',
  'orderedList',
  'listItem',
  // A link to an entry. Only text with links in it has one.
  'vesperInline',
]);
const INLINE_ALLOWED = new Set(['doc', 'paragraph', 'text', 'hardBreak', 'vesperInline']);

function nodeTypes(node: JSONContent, found = new Set<string>()): Set<string> {
  if (node.type) found.add(node.type);
  for (const child of node.content ?? []) nodeTypes(child, found);
  return found;
}

/*
 * The tokens of marked, the lexer Tiptap parses with, that the editor holds.
 * Tiptap's parser drops what no extension claims (a strikethrough's tildes,
 * an image, a quote, a rule, a table, a link definition, a list in a
 * one-line field), and the round trip can't see that: it's missing from both
 * sides. HTML is a token too, so a code span holding `<` is still code.
 */
const INLINE_TOKENS = new Set([
  'space',
  'paragraph',
  'text',
  'escape',
  'strong',
  'em',
  'codespan',
  'link',
  'br',
  'vesperInline',
]);
const TOKENS = new Set([...INLINE_TOKENS, 'list', 'list_item']);

/*
 * Text marked keeps as text that the editor would change: a GFM footnote,
 * which it writes back with the brackets escaped, and a named character
 * reference Tiptap doesn't decode (any but `&lt;`, `&gt;`, `&quot;` and
 * `&amp;`), which it shows as written and saves as `&amp;nbsp;`. Escaped
 * characters are tokens of their own, so `\[^1]` and `\&nbsp;` don't match.
 */
const LOSSY_TEXT = /\[\^|&(?!(?:lt|gt|quot|amp);)[A-Za-z][A-Za-z0-9]*;/;

function holds(tokens: MarkdownToken[], allowed: Set<string>): boolean {
  return tokens.every(
    (token) =>
      allowed.has(token.type ?? '') &&
      // A list item's text token carries its line's raw source, escapes and all.
      !(token.type === 'text' && !token.tokens && LOSSY_TEXT.test(token.raw ?? '')) &&
      holds(token.tokens ?? [], allowed) &&
      holds(token.items ?? [], allowed),
  );
}

/** Whether the compact editor can own this value: only tokens and nodes it holds, and it reads back the same. */
function fits(markdown: MarkdownManager, value: string, inline: boolean): boolean {
  try {
    const tokens = markdown.instance.lexer(value) as MarkdownToken[];
    if (!holds(tokens, inline ? INLINE_TOKENS : TOKENS)) return false;
    const doc = markdown.parse(value);
    const allowed = inline ? INLINE_ALLOWED : ALLOWED;
    if (![...nodeTypes(doc)].every((type) => allowed.has(type))) return false;
    if (inline && (doc.content?.length ?? 0) > 1) return false;
    // A link inside a code span or a web address isn't one the editor can show.
    if (hasPlaceholderCharacters(JSON.stringify(doc))) return false;
    const again = markdown.parse(dropEndBreaks(markdown.serialize(doc)));
    return JSON.stringify(again) === JSON.stringify(doc);
  } catch {
    return false;
  }
}

/** Markdown as the parser sees it: each link to an entry as one character of its own. */
const forParser = (text: string, links: readonly InlineLink[]) =>
  links.length === 0 ? text : withPlaceholders(text, findLinks(text, links));

/** What an editor's document is in the file. */
function fileText(markdown: MarkdownManager, doc: JSONContent): string {
  return restoreChips(dropEndBreaks(markdown.serialize(doc))).trim();
}

/** A line of plain words as the editor holds it, its links to entries among them. */
function inlineContent(line: string, links: readonly InlineLink[]): JSONContent[] {
  const content: JSONContent[] = [];
  let at = 0;
  for (const { start, end } of findLinks(line, links)) {
    if (start > at) content.push({ type: 'text', text: line.slice(at, start) });
    content.push({ type: 'vesperInline', attrs: { source: line.slice(start, end) } });
    at = end;
  }
  if (at < line.length) content.push({ type: 'text', text: line.slice(at) });
  return content;
}

/** A bullet or a number before a pasted line: the list has its own. */
const BULLET = /^\s*(?:[-*+•▢☐◦·–]|\d{1,2}[.)])\s+/;

export function MarkdownWidget(props: WidgetProps<string> & { path: ValuePath }) {
  const { value, onChange, field, id, describedBy, invalid, disabled, path } = props;
  const inline = field.widgetOptions?.inline === true;
  const lines = useContext(LinesContext);
  const index = Number(path.at(-1));
  const [plain, setPlain] = useState(false);
  const [ready, setReady] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const entryLinks = useEntryLinks(field, path, disabled);
  const hint = entryLinks.kinds.length > 0 ? `Type, or @ for ${oneOf(entryLinks.kinds)}` : '';
  // A line's list says it once for them all.
  const describes =
    [describedBy, lines ? undefined : `${id}-md`].filter(Boolean).join(' ') || undefined;
  const links = entryLinks.kinds.map((kind) => kind.link);
  const onChangeRef = useRef(onChange);
  const indexRef = useRef(index);
  const idRef = useRef(id);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    indexRef.current = index;
    idRef.current = id;
  });
  const toolbar = useRef<HTMLDivElement>(null);
  const own = useRef<Editor | null>(null);
  const mounted = useRef(false);
  /** Whether the editor was ready before the field was on the page. */
  const created = useRef(false);
  /** Values handed on that haven't come back as the field's own yet. */
  const sent = useRef<(string | undefined)[]>([]);
  const [extras] = useState(() =>
    Extension.create({
      name: 'vesperCompactKeys',
      addKeyboardShortcuts() {
        const { editor: own } = this;
        const text = (from: number, to: number) =>
          fileText(
            own.markdown as MarkdownManager,
            own.state.doc.cut(from, to).toJSON() as JSONContent,
          );
        const step = (by: -1 | 1) => () =>
          own.state.selection.empty &&
          own.view.endOfTextblock(by === -1 ? 'up' : 'down') &&
          lines !== null &&
          lines.actions.step(lines.indexOf(own), by);
        return {
          'Mod-k': () => {
            setLinkOpen(true);
            return true;
          },
          Escape: () => {
            if (lines) lines.actions.tools();
            else toolbar.current?.querySelector<HTMLElement>('button')?.focus();
            return true;
          },
          // An inline field is one paragraph.
          ...(inline ? { Enter: () => true, 'Shift-Enter': () => true } : {}),
          ...(lines
            ? {
                Enter: () => {
                  const { from, to } = own.state.selection;
                  // An empty line already is the next one.
                  if (!own.isEmpty)
                    lines.actions.replace(
                      lines.indexOf(own),
                      [text(0, from), text(to, own.state.doc.content.size)],
                      'start',
                    );
                  return true;
                },
                Backspace: () => {
                  if (!own.isEmpty) return false;
                  lines.actions.drop(lines.indexOf(own));
                  return true;
                },
                ArrowUp: step(-1),
                ArrowDown: step(1),
              }
            : {}),
        };
      },
    }),
  );

  /** Several lines pasted into one become lines of their own, as the words they are. */
  const pasteLines = (own: Editor, pasted: string): boolean => {
    if (!lines || !/[\r\n]/.test(pasted)) return false;
    const found = pasted
      .split(/\r?\n|\r/)
      .map((line) => line.replace(BULLET, '').trimEnd())
      .filter(Boolean)
      .map((line) => inlineContent(line, links));
    const { doc, selection } = own.state;
    const [first, ...rest] = found;
    if (!first) return true;
    const last = rest.pop();
    if (!last) {
      own.commands.insertContent(first);
      return true;
    }
    const contentOf = (from: number, to: number) =>
      (doc.cut(from, to).toJSON() as JSONContent).content?.[0]?.content ?? [];
    lines.actions.replace(
      index,
      [
        [...contentOf(0, selection.from), ...first],
        ...rest,
        [...last, ...contentOf(selection.to, doc.content.size)],
      ].map((content) =>
        fileText(own.markdown as MarkdownManager, {
          type: 'doc',
          content: [{ type: 'paragraph', content }],
        }),
      ),
      'end',
    );
    return true;
  };

  const editor = useEditor({
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        trailingNode: false,
        hardBreak: false,
        ...(inline
          ? { bulletList: false, orderedList: false, listItem: false, listKeymap: false }
          : {}),
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      }),
      LineBreak,
      Markdown,
      ...(links.length > 0 ? linkExtensions(links) : []),
      extras,
    ],
    editorProps: {
      handleScrollToSelection: (view) =>
        scrollClearOfToolbar(view, lines ? lines.toolbar : toolbar.current),
      handleKeyDown: entryLinks.onKeyDown,
      handleTextInput: (_view, _from, _to, text) => lines?.hold(text) ?? false,
      handleClickOn: (_view, _pos, node, nodePos) => entryLinks.onClickOn(nodePos, node),
      handlePaste: (_view, event): boolean =>
        own.current !== null &&
        pasteLines(own.current, event.clipboardData?.getData('text/plain') ?? ''),
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': inline ? 'false' : 'true',
        'aria-labelledby': `${id}-label`,
        ...(describes ? { 'aria-describedby': describes } : {}),
        ...(hint ? { 'aria-placeholder': hint } : {}),
        ...entryLinks.aria,
        ...(invalid ? { 'aria-invalid': 'true' } : {}),
        ...(field.required ? { 'aria-required': 'true' } : {}),
        class: cx(
          'vesper-body w-full px-3 text-body text-content outline-none',
          lines ? 'min-h-11 py-2' : inline ? 'min-h-10 py-2' : 'min-h-24 py-2',
        ),
      },
    },
    onCreate: () => {
      // Tiptap's timer can run while React is still drawing a long list for the first time,
      // and what's set then is lost.
      if (mounted.current) start();
      else created.current = true;
    },
    onUpdate: ({ editor: updated }) => {
      const text = fileText(updated.markdown as MarkdownManager, updated.getJSON());
      const next = text === '' && !field.required ? undefined : text;
      sent.current.push(next);
      onChangeRef.current(next);
    },
    onTransaction: ({ editor: changed, transaction }) => {
      entryLinks.onTransaction(changed, transaction);
    },
    onFocus: () => {
      lines?.enter(index);
    },
    onBlur: entryLinks.onBlur,
  });

  /** Puts a value in the editor. False where it has to be edited as plain text. */
  const fill = (into: Editor, from: string | undefined): boolean => {
    const text = typeof from === 'string' ? from : '';
    const markdown = into.markdown as MarkdownManager;
    const readable = forParser(text, links);
    if (text !== '' && !fits(markdown, readable, inline)) {
      return false;
    }
    into
      .chain()
      .setMeta('addToHistory', false)
      .setContent(markdown.parse(readable), { emitUpdate: false })
      .run();
    return true;
  };
  const start = () => {
    if (!fill(editor, value)) setPlain(true);
    setReady(true);
  };
  useEffect(() => {
    mounted.current = true;
    // Not at once: a link is drawn by React, which can't draw inside an effect.
    const timer = created.current ? setTimeout(start, 0) : undefined;
    return () => {
      mounted.current = false;
      clearTimeout(timer);
    };
    // Once, as the field comes to the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The value changed from outside: a linked entry got a new short name, or a line was split in two.
  useEffect(() => {
    if (!ready || plain) return;
    const held = typeof value === 'string' ? value : '';
    if (held === fileText(editor.markdown as MarkdownManager, editor.getJSON())) {
      sent.current = [];
      return;
    }
    // What's typed comes back a moment later, perhaps with more typed since.
    const known = sent.current.indexOf(value ?? undefined);
    if (known !== -1) {
      sent.current.splice(0, known + 1);
      return;
    }
    let stale = false;
    // After this effect, for the same reason.
    queueMicrotask(() => {
      if (!stale && !fill(editor, value)) setPlain(true);
    });
    return () => {
      stale = true;
    };
    // Only the value: the rest is the same from one drawing to the next.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ready]);

  const { attach, search } = entryLinks;
  useEffect(() => {
    own.current = editor;
    attach(plain ? null : editor);
  }, [attach, editor, plain]);

  // This line, for its list. Made once it can be typed in.
  const searchRef = useRef(search);
  useLayoutEffect(() => {
    searchRef.current = search;
  });
  useEffect(() => {
    if (!lines || !ready) return;
    const made: Line = {
      get index() {
        return indexRef.current;
      },
      editor: plain ? null : editor,
      focus: (end) => {
        if (plain) document.getElementById(idRef.current)?.focus();
        else {
          // At once: Tiptap's own focus waits for the next frame, and a key can come before it.
          editor.commands.setTextSelection(end === 'start' ? 0 : editor.state.doc.content.size);
          editor.view.focus();
        }
      },
      type: (text) => {
        if (!plain) editor.view.dispatch(editor.state.tr.insertText(text));
      },
      link: () => {
        setLinkOpen(true);
      },
      search: (kind) => {
        searchRef.current(kind);
      },
    };
    return lines.add(made);
  }, [lines, ready, plain, editor]);

  const empty = useEditorState({ editor, selector: ({ editor: e }) => e.isEmpty });

  if (plain) {
    return (
      <>
        <textarea
          id={id}
          rows={inline ? 2 : 5}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => {
            onChange(event.target.value === '' && !field.required ? undefined : event.target.value);
          }}
          aria-describedby={[describedBy, `${id}-md`].filter(Boolean).join(' ')}
          onFocus={() => {
            lines?.enter(index);
          }}
          aria-invalid={invalid || undefined}
          aria-required={field.required || undefined}
          disabled={disabled}
          className={cx(inputClass, 'resize-y font-mono text-small')}
        />
        <p id={`${id}-md`} className="text-small text-content-muted">
          This uses Markdown the compact editor can’t show, so it’s edited as text.
        </p>
      </>
    );
  }

  const text = (
    <div className="relative">
      {entryLinks.wrap(<EditorContent editor={editor} />)}
      {hint && ready && empty && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 truncate px-3 py-2 text-body text-content-muted"
        >
          {hint}
        </span>
      )}
    </div>
  );
  const linkDialog = <LinkDialog editor={editor} isOpen={linkOpen} onOpenChange={setLinkOpen} />;
  if (lines) {
    return (
      <>
        {text}
        {linkDialog}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {/* Framed like the body: the toolbar and the text in one hairline box. */}
      <div
        className={cx(
          'rounded-md border border-border-strong bg-surface-raised',
          invalid && 'border-danger',
          disabled && 'opacity-60',
          focusFrame,
        )}
      >
        {/* Stuck below the bar while a long value scrolls, as the body's is. */}
        <div ref={toolbar} className={stuckToolbar}>
          <FormattingTools
            label={`Formatting for ${field.label}`}
            editor={editor}
            disabled={disabled}
            kinds={entryLinks.kinds}
            onLink={() => {
              setLinkOpen(true);
            }}
            onSearch={search}
          />
        </div>
        {text}
      </div>
      <p id={`${id}-md`} className="text-small text-content-muted">
        Saved as Markdown. Escape moves to the formatting buttons.
      </p>
      {linkDialog}
    </div>
  );
}

const NO_STATE = { bold: false, italic: false, code: false, link: false };

function FormattingTools({
  label,
  editor,
  disabled,
  kinds,
  onLink,
  onSearch,
}: {
  label: string;
  /** Null where the text is edited as plain text. */
  editor: Editor | null;
  disabled: boolean;
  kinds: readonly LinkKind[];
  onLink: () => void;
  onSearch: (kind: LinkKind) => void;
}) {
  const state =
    useEditorState({
      editor,
      selector: ({ editor: e }) =>
        e
          ? {
              bold: e.isActive('bold'),
              italic: e.isActive('italic'),
              code: e.isActive('code'),
              link: e.isActive('link'),
            }
          : NO_STATE,
    }) ?? NO_STATE;
  const off = disabled || !editor;
  return (
    <Toolbar label={label}>
      <ToggleButton
        icon="bold"
        label="Bold"
        shortcut={shortcut('Mod', 'B')}
        isDisabled={off}
        isSelected={state.bold}
        onChange={() => editor?.chain().focus().toggleBold().run()}
      />
      <ToggleButton
        icon="italic"
        label="Italic"
        shortcut={shortcut('Mod', 'I')}
        isDisabled={off}
        isSelected={state.italic}
        onChange={() => editor?.chain().focus().toggleItalic().run()}
      />
      <ToggleButton
        icon="code"
        label="Code"
        shortcut={shortcut('Mod', 'E')}
        isDisabled={off}
        isSelected={state.code}
        onChange={() => editor?.chain().focus().toggleCode().run()}
      />
      <ToolButton
        icon="link"
        label={state.link ? 'Edit link' : 'Link'}
        shortcut={shortcut('Mod', 'K')}
        isDisabled={off}
        isActive={state.link}
        onPress={onLink}
      />
      {kinds.length > 0 && <ToolbarSeparator />}
      {kinds.map((kind) => (
        <ToolButton
          key={kind.link.saveAs}
          isDisabled={off}
          onPress={() => {
            onSearch(kind);
          }}
        >
          {kind.label}
        </ToolButton>
      ))}
    </Toolbar>
  );
}

/** A list of lines' one toolbar, for whichever line is being typed in. */
export function LineTools({
  lines,
  label,
  kinds,
}: {
  lines: Lines;
  label: string;
  kinds: readonly LinkKind[];
}) {
  const active = useSyncExternalStore(lines.subscribe, lines.active);
  return (
    <FormattingTools
      label={label}
      editor={active?.editor ?? null}
      disabled={false}
      kinds={kinds}
      onLink={() => {
        active?.link();
      }}
      onSearch={(kind) => {
        active?.search(kind);
      }}
    />
  );
}
