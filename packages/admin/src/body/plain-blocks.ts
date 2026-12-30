import Blockquote from '@tiptap/extension-blockquote';
import { ListItem } from '@tiptap/extension-list';
import type { ResolvedPos } from '@tiptap/pm/model';

/*
 * Lists and quotes hold only what Markdown itself writes. They're saved
 * whole, as Markdown, which has no words for a frame, a card or a table: one
 * inside a list item was left out of the file with everything in it. So the
 * schema keeps them out, however they come, and Insert puts them after.
 */
const PLAIN =
  '(paragraph | heading | bulletList | orderedList | blockquote | codeBlock | horizontalRule)';

export const PLAIN_BLOCKS = [
  ListItem.extend({ content: `paragraph ${PLAIN}*` }),
  Blockquote.extend({ content: `${PLAIN}+` }),
];

const HOLDERS = new Set(['listItem', 'bulletList', 'orderedList', 'blockquote']);

/** The depth of the whole list or quote a position is in, or null outside them. */
export function plainDepth($pos: ResolvedPos): number | null {
  let found: number | null = null;
  for (let depth = $pos.depth; depth > 0; depth -= 1)
    if (HOLDERS.has($pos.node(depth).type.name)) found = depth;
  return found;
}
