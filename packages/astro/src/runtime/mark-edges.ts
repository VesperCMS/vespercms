/*
 * Where a field's marks go in its text: just outside its first and last
 * letter or digit, so Markdown around them (`**Free!**`, `- item`) still
 * reads the same. Shared by the server, which puts them there
 * (preview-marks.ts), and the page, which has to know that a sentence's
 * full stop is outside them (preview-overlay.ts). No imports: it runs in
 * the browser.
 */
export function markEdges(text: string): { start: number; end: number } | null {
  const first = /[\p{L}\p{N}]/u.exec(text);
  if (!first) return null;
  const last = /[\p{L}\p{N}]\p{M}*(?=[^\p{L}\p{N}]*$)/u.exec(text);
  return { start: first.index, end: last ? last.index + last[0].length : text.length };
}

/** The part of a text its marks go around: all of it where there's nothing to mark. */
export function markedPart(text: string): string {
  const edges = markEdges(text);
  return edges ? text.slice(edges.start, edges.end) : text;
}
