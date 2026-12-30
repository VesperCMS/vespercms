import HardBreak from '@tiptap/extension-hard-break';
import { DOMParser, type Node, type ParseOptions } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';

/*
 * A line break inside a paragraph (Shift+Enter) is written `\` and a
 * newline, never Tiptap's two trailing spaces. Two breaks in a row as
 * spaces left a line of nothing but spaces, which Markdown reads as a blank
 * line: the paragraph came back as two, so the writing view kept it as
 * written, and a save from it split it (DECISIONS.md, "A line break is
 * written as a backslash"). A backslash line reads back as a break in
 * Markdown, MDX and Markdoc alike, and trailing spaces don't survive editors
 * that trim them.
 *
 * A newline that's only where the file's own line wraps stays a newline.
 * ProseMirror reads what's typed back from the page, and reads a newline in
 * it as the node marked `linebreakReplacement`, this one: a key in a wrapped
 * paragraph then wrote a break nobody asked for. Turning the mark off would
 * unwrap the line instead, and lose the breaks when text becomes a code
 * block or back, so only that reading is changed (`KeepNewlines`).
 */
export const LineBreak = HardBreak.extend({
  renderMarkdown: () => '\\\n',
  addProseMirrorPlugins() {
    const { schema } = this.editor;
    const domParser = new KeepNewlines(schema, DOMParser.fromSchema(schema).rules);
    return [new Plugin({ props: { domParser } })];
  },
});

/** Reads typed text with its newlines. Pasting goes through `parseSlice`, which is left as it is. */
class KeepNewlines extends DOMParser {
  override parse(dom: globalThis.Node, options: ParseOptions = {}): Node {
    return super.parse(
      dom,
      options.preserveWhitespace === true ? { ...options, preserveWhitespace: 'full' } : options,
    );
  }
}

/**
 * A break at the very end of a block shows nothing, and as a backslash it
 * would read back as a literal `\`: drop it, at the end of the text and
 * before a blank line (a paragraph's end inside a quote or list item).
 * An escaped backslash (`\\`) is text, and stays.
 */
export function dropEndBreaks(markdown: string): string {
  return markdown
    .replace(/(^|[^\\])((?:\\\\)*)\\(\n[ \t>]*)(?=\n)/g, '$1$2$3')
    .replace(/(^|[^\\])((?:\\\\)*)\\\s*$/, '$1$2');
}
