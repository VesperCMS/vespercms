import { MARK, markIndex } from './preview-marks.ts';

/*
 * A preview's HTML, with its invisible marks (preview-marks.ts) turned into
 * comments around the text they were in: `<!--vesper:3-->Hello<!--/vesper:3-->`.
 * Nothing invisible is left for the page's own scripts to trip over. Where
 * a comment can't go (an attribute, the title, a script), marks are dropped,
 * and a picture whose alt text held one gets `data-vesper-field` instead.
 */

const PIECE =
  /<!--[\s\S]*?-->|<(script|style|title|textarea|option|template|iframe|noscript)\b[\s\S]*?<\/\1\s*>|<[a-z!/](?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+|</gi;

/** Marks as an address holds them, once a template has encoded one. */
const ENCODED = /%E2%81%A3(?:%E2%81%A[12])+%E2%81%A[34]/gi;

export function dropMarks(text: string): string {
  return text.replace(MARK, '').replace(ENCODED, '');
}

export function marksToComments(html: string): string {
  return html.replace(PIECE, (piece: string, rawText: string | undefined) => {
    if (piece.startsWith('<')) {
      const plain = dropMarks(piece);
      if (plain === piece || rawText || !/^<img\b/i.test(piece)) return plain;
      const [found] = piece.matchAll(MARK);
      return found
        ? plain.replace(
            /^<img\b/i,
            (tag) => `${tag} data-vesper-field="${String(markIndex(found[1] ?? ''))}"`,
          )
        : plain;
    }
    return piece.replace(MARK, (_mark, bits: string, end: string) =>
      end === '\u2063'
        ? `<!--vesper:${String(markIndex(bits))}-->`
        : `<!--/vesper:${String(markIndex(bits))}-->`,
    );
  });
}
