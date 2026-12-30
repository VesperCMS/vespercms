import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildManifest } from '../manifest/build.ts';
import type { FormManifest } from '../manifest/types.ts';
import { answersText } from './confirm.ts';
import { answerRows, submissionsCsv } from './inbox.ts';
import { readSubmission } from './read.ts';
import {
  MAX_UPLOAD_BODY,
  UploadError,
  joined,
  receiveForm,
  sniffType,
  type UploadSink,
} from './receive.ts';
import {
  MEGABYTE,
  attachment,
  cleanFileName,
  fileSize,
  filesIn,
  takesName,
  uploadIssue,
  uploadWords,
} from './uploads.ts';

const bytes = (text: string) => new TextEncoder().encode(text);
const PDF = '%PDF-1.7\nwords';

async function formOf(limits: Record<string, unknown> = {}): Promise<FormManifest> {
  const manifest = await buildManifest({
    site: { srcDir: 'src' },
    collections: [],
    forms: [
      {
        name: 'request',
        schema: z.object({
          topic: z.enum(['photo', 'other']).meta({ label: 'Topic' }),
          files: z
            .array(z.string())
            .min(1)
            .meta({
              label: 'Files',
              widget: 'upload',
              widgetOptions: { kinds: ['images', 'pdf'], files: 2, megabytes: 2, ...limits },
              showWhen: { field: 'topic', equals: 'photo' },
            }),
        }),
        options: {},
      },
    ],
  });
  return manifest.forms[0] as FormManifest;
}

/** A store in memory, which says what it holds and what was thrown away. */
function store() {
  const held = new Map<string, Uint8Array>();
  const aborted: string[] = [];
  let next = 0;
  const open = ({ name }: { name: string }): Promise<UploadSink> => {
    const id = `file_${String(++next)}`;
    const pieces: Uint8Array[] = [];
    return Promise.resolve({
      id,
      write: (piece) => {
        pieces.push(piece.slice());
        return Promise.resolve();
      },
      close: (size) => {
        const whole = joined(pieces);
        expect(whole.length).toBe(size);
        held.set(`${id} ${name}`, whole);
        return Promise.resolve();
      },
      abort: () => {
        aborted.push(id);
        return Promise.resolve();
      },
    });
  };
  return { held, aborted, open };
}

/** The bytes in pieces of `size`, as a network might bring them. */
function inPieces(whole: Uint8Array, size: number): ReadableStream<Uint8Array> {
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= whole.length) controller.close();
      else controller.enqueue(whole.slice(at, (at += size)));
    },
  });
}

async function encoded(data: FormData): Promise<{ body: Uint8Array; type: string }> {
  const request = new Request('https://example.edu', { method: 'POST', body: data });
  return {
    body: new Uint8Array(await request.arrayBuffer()),
    type: request.headers.get('content-type') ?? '',
  };
}

describe('receiveForm', () => {
  it('reads the same answers and files however the bytes are cut up', async () => {
    const form = await formOf();
    const data = new FormData();
    data.append('topic', 'photo');
    // A line that looks like a boundary's beginning, and one that ends in the middle of one.
    const tricky = `${PDF}\r\n--\r\n------WebKit\r\n`;
    data.append('files', new File([tricky], 'a "quoted" plan.pdf'));
    data.append('note', 'Ünïcode\r\nand lines');
    const { body, type } = await encoded(data);
    for (const size of [1, 2, 3, 7, 64, body.length]) {
      const kept = store();
      const read = await receiveForm(
        inPieces(body, size),
        type,
        () => Promise.resolve(form),
        kept.open,
      );
      expect([...read.fields]).toEqual([
        ['topic', 'photo'],
        ['note', 'Ünïcode\r\nand lines'],
      ]);
      expect(read.files.files).toEqual([
        { id: 'file_1', name: 'a _quoted_ plan.pdf', size: tricky.length, type: 'application/pdf' },
      ]);
      expect(kept.held.get('file_1 a _quoted_ plan.pdf')).toEqual(bytes(tricky));
    }
  });

  it('stores nothing it wouldn’t keep, and stops storing one that grows too large', async () => {
    const form = await formOf();
    const data = new FormData();
    data.append('files', new File(['MZ'], 'setup.exe'));
    data.append('files', new File(['<svg onload=…>'], 'logo.png'));
    data.append('elsewhere', new File([PDF], 'plan.pdf'));
    const refused = store();
    const { body, type } = await encoded(data);
    const read = await receiveForm(
      inPieces(body, 50),
      type,
      () => Promise.resolve(form),
      refused.open,
    );
    expect(refused.held.size).toBe(0);
    expect(read.files.files?.map((one) => one.type)).toEqual([null, null]);
    expect(read.files.elsewhere).toBeUndefined();

    const large = new FormData();
    large.append('files', new File([PDF, new Uint8Array(2 * MEGABYTE)], 'plan.pdf'));
    const grown = store();
    const again = await encoded(large);
    const said = await receiveForm(
      inPieces(again.body, 100_000),
      again.type,
      () => Promise.resolve(form),
      grown.open,
    );
    expect([grown.held.size, grown.aborted]).toEqual([0, ['file_1']]);
    expect(
      readSubmission(form, new URLSearchParams({ topic: 'photo' }), { files: said.files }).issues,
    ).toEqual([{ field: 'files', message: '“plan.pdf” is larger than 2 MB.' }]);
  });

  it('refuses a post cut short, one that isn’t what it says, and one past every limit', async () => {
    const form = await formOf();
    const data = new FormData();
    data.append('files', new File([PDF, new Uint8Array(200_000)], 'plan.pdf'));
    const { body, type } = await encoded(data);
    const kept = store();
    const receive = (sent: ReadableStream<Uint8Array>, as = type) =>
      receiveForm(sent, as, () => Promise.resolve(form), kept.open);
    await expect(receive(inPieces(body.slice(0, -40), 9000))).rejects.toMatchObject({
      reason: 'broken',
    });
    expect([kept.held.size, kept.aborted]).toEqual([0, ['file_1']]);
    await expect(receive(inPieces(bytes('nothing'), 3))).rejects.toThrow(UploadError);
    await expect(receive(inPieces(body, 9000), 'multipart/form-data')).rejects.toThrow(UploadError);

    const words = new FormData();
    words.append('topic', 'x'.repeat(70_000));
    const long = await encoded(words);
    await expect(receive(inPieces(long.body, 9000), long.type)).rejects.toMatchObject({
      reason: 'too-large',
    });
    // Whatever a post says of its size, it's cut off where the limit is.
    const head = bytes('--x\r\nContent-Disposition: form-data; name="other"; filename="a"\r\n\r\n');
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(sent === 0 ? head : new Uint8Array(MEGABYTE));
        sent += MEGABYTE;
      },
    });
    await expect(receive(endless, 'multipart/form-data; boundary=x')).rejects.toMatchObject({
      reason: 'too-large',
    });
    expect(sent).toBeLessThan(MAX_UPLOAD_BODY + 4 * MEGABYTE);
  });

  it('takes a file input left empty for no file', async () => {
    const form = await formOf();
    const empty =
      '--x\r\nContent-Disposition: form-data; name="files"; filename=""\r\nContent-Type: application/octet-stream\r\n\r\n\r\n--x--\r\n';
    const read = await receiveForm(
      inPieces(bytes(empty), 10),
      'multipart/form-data; boundary=x',
      () => Promise.resolve(form),
      store().open,
    );
    expect([[...read.fields], read.files.files]).toEqual([[], []]);
  });
});

describe('sniffType', () => {
  it('goes by what a file holds, for the kind its name claims', () => {
    const zip = (entry: string) => joined([Uint8Array.of(0x50, 0x4b, 3, 4), bytes(entry)]);
    const old = Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0);
    expect(sniffType(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), 'a.JPG')).toBe('image/jpeg');
    expect(sniffType(bytes('GIF89a..'), 'a.gif')).toBe('image/gif');
    expect(sniffType(bytes('RIFF1234WEBPVP8 '), 'a.webp')).toBe('image/webp');
    expect(sniffType(bytes('\0\0\0\x18ftypheic'), 'a.heic')).toBe('image/heic');
    expect(sniffType(zip('[Content_Types].xml'), 'a.docx')).toContain('wordprocessingml');
    expect(sniffType(old, 'a.xls')).toContain('excel');
    expect(sniffType(bytes('name,age\nAda,36'), 'a.csv')).toBe('text/csv');

    expect(sniffType(bytes(PDF), 'a.jpg')).toBeNull();
    expect(sniffType(zip('evil.exe'), 'a.docx')).toBeNull();
    expect(sniffType(bytes('MZ\0\0'), 'a.txt')).toBeNull();
    expect(sniffType(bytes('<html>'), 'a.html')).toBeNull();
    expect(sniffType(bytes('<svg>'), 'a.svg')).toBeNull();
  });
});

describe('an upload question', () => {
  const limits = { kinds: ['images', 'pdf'] as ('images' | 'pdf')[], files: 2, megabytes: 5 };

  it('says what it takes and what’s wrong with what was chosen', () => {
    expect(uploadWords(limits)).toBe('Up to 2 files, 5 MB each. JPG, PNG, GIF, WebP, HEIC or PDF.');
    expect(uploadWords({ kinds: ['pdf'], files: 1, megabytes: 10 })).toBe(
      'One file, up to 10 MB. PDF.',
    );
    expect(takesName(limits, 'Scan.PDF')).toBe(true);
    expect(takesName(limits, 'scan.pdf.exe')).toBe(false);
    const file = (name: string, size = 10) => ({ name, size });
    expect(uploadIssue(limits, [file('a.pdf'), file('b.jpg')])).toBeNull();
    expect(
      uploadIssue(
        limits,
        ['a', 'b', 'c'].map((one) => file(`${one}.pdf`)),
      ),
    ).toBe('Choose at most 2 files.');
    expect(uploadIssue(limits, [file('a.zip')])).toContain('“a.zip” isn’t a kind of file');
    expect(uploadIssue(limits, [file('a.pdf', 0)])).toBe('“a.pdf” is empty.');
  });

  it('is required only while it shows, and its files are only an answer then', async () => {
    const form = await formOf();
    const files = { files: [{ id: 'file_1', name: 'a.pdf', size: 1.2 * MEGABYTE, type: 'x/y' }] };
    const read = (topic: string, sent = {}) =>
      readSubmission(form, new URLSearchParams({ topic }), { files: sent });
    expect(read('photo').issues).toEqual([{ field: 'files', message: 'Choose a file.' }]);
    expect(read('other').issues).toEqual([]);
    expect(filesIn(read('other', files).values)).toEqual([]);
    const { values, issues } = read('photo', files);
    expect(issues).toEqual([]);
    expect(filesIn(values)).toEqual(files.files);
    expect(answersText(form, values)).toContain('a.pdf (1.2 MB)');
    expect(answerRows(form, values)[1]).toMatchObject({ kind: 'files', files: files.files });
    const row = { id: 'sub_1', values, status: 'new' as const, createdAt: '2026-12-29' };
    expect(submissionsCsv(form, [row])).toContain('a.pdf (1.2 MB)');
    expect(submissionsCsv(form, [row], (one, file) => `/${one.id}/${file.id}`)).toContain(
      '/sub_1/file_1',
    );
    // An answer someone typed is never taken for a file.
    expect(
      filesIn(
        readSubmission(form, new URLSearchParams({ topic: 'photo', files: '{"id":"x"}' })).values,
      ),
    ).toEqual([]);
  });

  it('keeps a file’s name as text only', () => {
    expect(cleanFileName('C:\\Users\\Ada\\photo.jpg')).toBe('photo.jpg');
    expect(cleanFileName('../../etc/passwd')).toBe('passwd');
    expect(cleanFileName('annual\u202Efdp.exe')).toBe('annualfdp.exe');
    expect(cleanFileName('a\r\nSet-Cookie: x.pdf')).toBe('aSet-Cookie_ x.pdf');
    expect(cleanFileName(`${'é'.repeat(300)}.pdf`)).toBe(`${'é'.repeat(100)}.pdf`);
    expect(cleanFileName('')).toBe('file');
    expect(attachment('Übersicht 1’s.jpg')).toBe(
      'attachment; filename="_bersicht 1_s.jpg"; filename*=UTF-8\'\'%C3%9Cbersicht%201%E2%80%99s.jpg',
    );
    expect([fileSize(10), fileSize(340 * 1024), fileSize(10 * MEGABYTE)]).toEqual([
      '1 KB',
      '340 KB',
      '10 MB',
    ]);
  });
});
