import type { FormManifest } from '../manifest/types.ts';
import { MAX_FORM_BODY } from './answer.ts';
import {
  MAX_UPLOAD_TOTAL,
  MEGABYTE,
  cleanFileName,
  extensionOf,
  takesName,
  uploadField,
  uploadLimits,
  type PostedFile,
} from './uploads.ts';

/*
 * Reading a post that carries files (`multipart/form-data`, RFC 7578), for
 * the cloud, its stand-in and the dev API (DECISIONS.md, "People can send
 * files with a form"). It's read as it streams in and never held whole: a
 * Worker has 128 MB for every request it's serving, and the size a post
 * claims to be is only a claim. A file goes to `open`'s store a piece at a
 * time, once its first bytes say it's a kind the question takes.
 */

/** A post with files is at most this many bytes: its files, its answers, and the lines between them. */
export const MAX_UPLOAD_BODY = MAX_UPLOAD_TOTAL + MAX_FORM_BODY + 64 * 1024;

const HEADER_CAP = 8 * 1024;
/** How much of a file is read to tell what it is. */
const HEAD = 64 * 1024;

/** Where one file is written. `close` says it's whole; `abort` throws away what was written. */
export type UploadSink = {
  id: string;
  write: (bytes: Uint8Array) => Promise<void>;
  close: (size: number) => Promise<void>;
  abort: () => Promise<void>;
};

export type ReceivedForm = {
  fields: URLSearchParams;
  /** By question, in the order they came, those that can't be kept included: `readSubmission` says why. */
  files: Record<string, PostedFile[]>;
};

export class UploadError extends Error {
  readonly reason: 'too-large' | 'broken';
  constructor(reason: 'too-large' | 'broken') {
    super(
      reason === 'too-large' ? 'The post is too large.' : 'The post ended before it was whole.',
    );
    this.reason = reason;
  }
}

export const isMultipart = (contentType: string | null): boolean =>
  contentType?.trim().toLowerCase().startsWith('multipart/form-data') ?? false;

/**
 * Reads a whole post. The form is asked for once the first file arrives, so
 * the answers before it, the manifest's hash among them, can say which one.
 * If it throws, what was stored is the caller's to throw away, as is a file
 * that turns out to be for a question that doesn't apply.
 */
export async function receiveForm(
  body: ReadableStream<Uint8Array>,
  contentType: string,
  formOf: (fields: URLSearchParams) => Promise<FormManifest | null>,
  open: (file: { field: string; name: string; type: string }) => Promise<UploadSink>,
): Promise<ReceivedForm> {
  const fields = new URLSearchParams();
  const files: Record<string, PostedFile[]> = {};
  const decoder = new TextDecoder();
  let form: FormManifest | null | undefined;
  let text = 0;
  for await (const part of partsOf(body, contentType)) {
    if (part.file === null) {
      const pieces: Uint8Array[] = [];
      for await (const piece of part.pieces) {
        text += piece.length;
        if (text > MAX_FORM_BODY) throw new UploadError('too-large');
        pieces.push(piece);
      }
      fields.append(part.name, decoder.decode(joined(pieces)));
      continue;
    }
    form ??= await formOf(fields);
    const field = form ? uploadField(form, part.name) : null;
    if (!field) {
      for await (const _ of part.pieces);
      continue;
    }
    const limits = uploadLimits(field);
    const list = (files[part.name] ??= []);
    const name = cleanFileName(part.file);
    // One too many is refused with the rest, so there's no use in keeping it.
    const room = list.length < limits.files && takesName(limits, name);
    const file = await receiveFile(part.pieces, name, limits.megabytes * MEGABYTE, (type) =>
      room ? open({ field: part.name, name, type }) : null,
    );
    // A file input left empty posts a file with no name and nothing in it.
    if (part.file !== '' || file.size > 0) list.push(file);
  }
  return { fields, files };
}

async function receiveFile(
  pieces: AsyncIterable<Uint8Array>,
  name: string,
  most: number,
  open: (type: string) => Promise<UploadSink> | null,
): Promise<PostedFile> {
  let size = 0;
  let head: Uint8Array[] | null = [];
  // In an object, since TypeScript doesn't see what `start` sets.
  const out: { type: string | null; sink: UploadSink | null } = { type: null, sink: null };
  const start = async (held: Uint8Array[]) => {
    const first = joined(held);
    out.type = first.length > 0 ? sniffType(first, name) : null;
    out.sink = out.type === null || size > most ? null : await open(out.type);
    await out.sink?.write(first);
  };
  try {
    for await (const piece of pieces) {
      size += piece.length;
      if (head) {
        head.push(piece);
        if (size < HEAD) continue;
        const held = head;
        head = null;
        await start(held);
      } else if (out.sink && size > most) {
        await out.sink.abort();
        out.sink = null;
      } else await out.sink?.write(piece);
    }
    if (head) await start(head);
    await out.sink?.close(size);
    // An empty file, or one too large, is told so rather than called another kind.
    const known = size === 0 || size > most ? {} : { type: out.type };
    return { name, size, ...known, ...(out.sink ? { id: out.sink.id } : {}) };
  } catch (error) {
    await out.sink?.abort().catch(() => undefined);
    throw error;
  }
}

type Part = { name: string; file: string | null; pieces: AsyncGenerator<Uint8Array, void> };

/** The parts of a multipart body, one after another: each part's pieces are read before the next part. */
async function* partsOf(
  body: ReadableStream<Uint8Array>,
  contentType: string,
): AsyncGenerator<Part, void> {
  const boundary = /;\s*boundary=(?:"([^"]{1,70})"|([^\s;"]{1,70}))/i.exec(contentType);
  if (!boundary) throw new UploadError('broken');
  const line = new TextEncoder().encode(`\r\n--${boundary[1] ?? boundary[2] ?? ''}`);
  const reader = body.getReader();
  // The first boundary has no line break before it, so one is put there.
  let held: Uint8Array = Uint8Array.of(13, 10);
  let total = 0;
  const more = async (): Promise<void> => {
    const { done, value } = await reader.read();
    if (done) throw new UploadError('broken');
    total += value.length;
    if (total > MAX_UPLOAD_BODY) throw new UploadError('too-large');
    held = held.length === 0 ? value : joined([held, value]);
  };
  /** What comes before `mark`, which is dropped with it. */
  const until = async (mark: Uint8Array, cap: number): Promise<Uint8Array> => {
    for (;;) {
      const at = find(held, mark);
      if (at >= 0) {
        const before = held.subarray(0, at);
        held = held.subarray(at + mark.length);
        return before;
      }
      if (held.length > cap) throw new UploadError('broken');
      await more();
    }
  };
  async function* pieces(): AsyncGenerator<Uint8Array, void> {
    for (;;) {
      const at = find(held, line);
      if (at >= 0) {
        const last = held.subarray(0, at);
        held = held.subarray(at + line.length);
        if (last.length > 0) yield last;
        return;
      }
      // The end of what's held could be the start of a boundary.
      const safe = held.length - line.length + 1;
      if (safe > 0) {
        const piece = held.subarray(0, safe);
        held = held.subarray(safe);
        yield piece;
      }
      await more();
    }
  }

  try {
    await until(line, HEADER_CAP);
    for (;;) {
      while (held.length < 2) await more();
      if (held[0] === 45 && held[1] === 45) return;
      await until(LINE_BREAK, HEADER_CAP);
      const head = new TextDecoder().decode(await until(HEADERS_END, HEADER_CAP));
      const disposition = /^content-disposition:\s*form-data\s*;(.*)$/im.exec(head)?.[1] ?? '';
      const name = parameter(disposition, 'name');
      if (name === null) throw new UploadError('broken');
      yield { name, file: parameter(disposition, 'filename'), pieces: pieces() };
    }
  } finally {
    // Nothing more is wanted, whether it was all read or refused part way.
    await reader.cancel().catch(() => undefined);
  }
}

const LINE_BREAK = Uint8Array.of(13, 10);
const HEADERS_END = Uint8Array.of(13, 10, 13, 10);

/** A quoted parameter, with the three characters browsers write as percents put back. */
function parameter(disposition: string, name: string): string | null {
  const found = new RegExp(`(?:^|[;\\s])${name}="([^"]*)"`, 'i').exec(disposition)?.[1];
  return found === undefined
    ? null
    : found.replace(/%(22|0D|0A)/gi, (_whole, code: string) =>
        String.fromCharCode(parseInt(code, 16)),
      );
}

function find(bytes: Uint8Array, mark: Uint8Array): number {
  const first = mark[0] ?? 0;
  for (let at = bytes.indexOf(first); at >= 0; at = bytes.indexOf(first, at + 1)) {
    if (at + mark.length > bytes.length) return -1;
    let i = 1;
    while (i < mark.length && bytes[at + i] === mark[i]) i += 1;
    if (i === mark.length) return at;
  }
  return -1;
}

export function joined(pieces: readonly Uint8Array[]): Uint8Array {
  if (pieces.length === 1 && pieces[0]) return pieces[0];
  const all = new Uint8Array(pieces.reduce((size, one) => size + one.length, 0));
  let at = 0;
  for (const one of pieces) {
    all.set(one, at);
    at += one.length;
  }
  return all;
}

const OFFICE: Record<string, { type: string; folder?: string }> = {
  docx: {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    folder: 'word/',
  },
  xlsx: {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    folder: 'xl/',
  },
  pptx: {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    folder: 'ppt/',
  },
  doc: { type: 'application/msword' },
  xls: { type: 'application/vnd.ms-excel' },
  ppt: { type: 'application/vnd.ms-powerpoint' },
};
const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

/**
 * A file's type from its first bytes (spec §7.6: by content, not by name),
 * or null when they aren't what its name says it is. The name's ending has
 * to agree, since that's what opens it later: a program called `photo.jpg`
 * and a picture called `photo.exe` are both refused.
 */
export function sniffType(head: Uint8Array, name: string): string | null {
  const extension = extensionOf(name);
  const starts = (...bytes: number[]) => bytes.every((byte, i) => head[i] === byte);
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  switch (extension) {
    case 'jpg':
    case 'jpeg':
      return starts(0xff, 0xd8, 0xff) ? 'image/jpeg' : null;
    case 'png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? 'image/png' : null;
    case 'gif':
      return /^GIF8[79]a$/.test(ascii(0, 6)) ? 'image/gif' : null;
    case 'webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP' ? 'image/webp' : null;
    case 'heic':
    case 'heif':
      return ascii(4, 8) === 'ftyp' && HEIC_BRANDS.has(ascii(8, 12)) ? 'image/heic' : null;
    case 'pdf':
      return ascii(0, 5) === '%PDF-' ? 'application/pdf' : null;
    case 'docx':
    case 'xlsx':
    case 'pptx': {
      // A zip whose first entries are an Office document's own, and not any other archive.
      if (!starts(0x50, 0x4b, 0x03, 0x04)) return null;
      const entries = new TextDecoder('latin1').decode(head);
      const own = OFFICE[extension];
      return entries.includes('[Content_Types].xml') || entries.includes(own?.folder ?? '\0')
        ? (own?.type ?? null)
        : null;
    }
    case 'doc':
    case 'xls':
    case 'ppt':
      return starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)
        ? (OFFICE[extension]?.type ?? null)
        : null;
    case 'txt':
    case 'csv':
      return head.includes(0) && !starts(0xff, 0xfe) && !starts(0xfe, 0xff)
        ? null
        : extension === 'csv'
          ? 'text/csv'
          : 'text/plain';
    default:
      return null;
  }
}
