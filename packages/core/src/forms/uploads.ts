import { isPlainObject, type DataObject, type DataValue } from '../files/equal.ts';
import type { FieldModel } from '../field-model.ts';
import type { FormManifest } from '../manifest/types.ts';
import { fieldName, formControl, formLeaves } from './fields.ts';

/*
 * Files sent with a form (spec §7.6, D21; DECISIONS.md, "People can send
 * files with a form"): what a question takes, how much of it, and how an
 * answer holds what arrived. The file itself is in the cloud's private
 * store, under a random ID; the answer keeps its name, size and type.
 */

/** What a question can take: safe kinds only, no programs, archives, web pages or SVG (spec §7.6). */
export const UPLOAD_KINDS = [
  {
    kind: 'images',
    label: 'Pictures',
    formats: 'JPG, PNG, GIF, WebP, HEIC',
    extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif'],
  },
  { kind: 'pdf', label: 'PDFs', formats: 'PDF', extensions: ['pdf'] },
  {
    kind: 'office',
    label: 'Office documents',
    formats: 'Word, Excel, PowerPoint',
    extensions: ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt'],
  },
  { kind: 'text', label: 'Plain text', formats: 'TXT, CSV', extensions: ['txt', 'csv'] },
] as const;

export type UploadKind = (typeof UPLOAD_KINDS)[number]['kind'];

/** What the builder offers for the most files, and for the largest one in megabytes. */
export const UPLOAD_COUNTS = [1, 3, 5, 10] as const;
export const UPLOAD_SIZES = [2, 5, 10, 25] as const;
export const MAX_UPLOAD_COUNT = 10;
export const MAX_UPLOAD_MEGABYTES = 25;
export const MEGABYTE = 1024 * 1024;
/** Every file of one submission together. */
export const MAX_UPLOAD_TOTAL = 50 * MEGABYTE;

export type UploadLimits = { kinds: UploadKind[]; files: number; megabytes: number };
export const DEFAULT_UPLOAD: UploadLimits = { kinds: ['images', 'pdf'], files: 1, megabytes: 10 };

/** A file as its answer holds it. */
export type UploadedFile = { id: string; name: string; size: number; type: string };

/**
 * A file as it's checked: in the browser, before it's sent, by its name;
 * once it has arrived, by what it holds (`type`, null when that isn't one of
 * the question's kinds).
 */
export type PostedFile = { name: string; size: number; type?: string | null; id?: string };

const KINDS: ReadonlySet<string> = new Set(UPLOAD_KINDS.map((one) => one.kind));
const within = (value: unknown, most: number, otherwise: number): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1
    ? Math.min(value, most)
    : otherwise;

/** What an upload question takes, from its field's options. */
export function uploadLimits(field: Pick<FieldModel, 'widgetOptions'>): UploadLimits {
  const options = field.widgetOptions ?? {};
  const kinds = Array.isArray(options.kinds)
    ? options.kinds.filter((one): one is UploadKind => KINDS.has(String(one)))
    : [];
  return {
    kinds: kinds.length > 0 ? kinds : DEFAULT_UPLOAD.kinds,
    files: within(options.files, MAX_UPLOAD_COUNT, DEFAULT_UPLOAD.files),
    megabytes: within(options.megabytes, MAX_UPLOAD_MEGABYTES, DEFAULT_UPLOAD.megabytes),
  };
}

const kindsOf = (limits: Pick<UploadLimits, 'kinds'>) =>
  UPLOAD_KINDS.filter((one) => limits.kinds.includes(one.kind));

/** The file input's `accept`. */
export const uploadAccept = (limits: Pick<UploadLimits, 'kinds'>): string =>
  kindsOf(limits)
    .flatMap((one) => one.extensions.map((extension) => `.${extension}`))
    .join(',');

/** "JPG, PNG or PDF": the formats a question takes, in words. */
function formatsOf(limits: Pick<UploadLimits, 'kinds'>): string {
  const words = kindsOf(limits).flatMap((one) => one.formats.split(', '));
  return words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} or ${words.at(-1) ?? ''}`;
}

/** What someone is told before they choose: "Up to 3 files, 10 MB each. JPG, PNG or PDF." */
export function uploadWords(limits: UploadLimits): string {
  const size = `${String(limits.megabytes)} MB`;
  const most =
    limits.files === 1
      ? `One file, up to ${size}`
      : `Up to ${String(limits.files)} files, ${size} each`;
  return `${most}. ${formatsOf(limits)}.`;
}

export const hasUploads = (form: Pick<FormManifest, 'fields'>): boolean =>
  formLeaves(form.fields).some((field) => formControl(field) === 'upload');

export const extensionOf = (name: string): string =>
  /\.([a-z0-9]{1,8})$/i.exec(name.trim())?.[1]?.toLowerCase() ?? '';

/** Whether a question takes a file with this name. */
export function takesName(limits: Pick<UploadLimits, 'kinds'>, name: string): boolean {
  const extension = extensionOf(name);
  return kindsOf(limits).some((one) => (one.extensions as readonly string[]).includes(extension));
}

/** Why the files chosen for a question can't be sent, or null. */
export function uploadIssue(limits: UploadLimits, files: readonly PostedFile[]): string | null {
  if (files.length > limits.files)
    return limits.files === 1
      ? 'Choose only one file.'
      : `Choose at most ${String(limits.files)} files.`;
  for (const { name, size, type } of files) {
    if (type === null || !takesName(limits, name))
      return `“${name}” isn’t a kind of file you can send here. Choose ${formatsOf(limits)}.`;
    if (size > limits.megabytes * MEGABYTE)
      return `“${name}” is larger than ${String(limits.megabytes)} MB.`;
    if (size === 0) return `“${name}” is empty.`;
  }
  return null;
}

/** A size as people say it: "340 KB", "1.2 MB". */
export function fileSize(bytes: number): string {
  if (bytes < MEGABYTE) return `${String(Math.max(1, Math.round(bytes / 1024)))} KB`;
  const size = Math.round((bytes / MEGABYTE) * 10) / 10;
  return `${String(size)} MB`;
}

function isUploaded(value: unknown): value is UploadedFile {
  return (
    isPlainObject(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.size === 'number' &&
    typeof value.type === 'string'
  );
}

/** The files in an answer, or null for any other answer. */
export function uploadedFiles(value: unknown): UploadedFile[] | null {
  return Array.isArray(value) && value.length > 0 && value.every(isUploaded) ? value : null;
}

/** A posted form's answers and files, from its `FormData`: an empty file input has one with no name. */
export function formParts(body: Iterable<[string, string | { name: string; size: number }]>): {
  answers: URLSearchParams;
  files: Record<string, PostedFile[]>;
} {
  const answers = new URLSearchParams();
  const files: Record<string, PostedFile[]> = {};
  for (const [key, value] of body) {
    if (typeof value === 'string') answers.append(key, value);
    else if (value.name !== '') (files[key] ??= []).push({ name: value.name, size: value.size });
  }
  return { answers, files };
}

/** Every file in a submission's answers, asked for still or not. */
export function filesIn(values: DataObject): UploadedFile[] {
  const visit = (value: DataValue | undefined): UploadedFile[] =>
    uploadedFiles(value) ?? (isPlainObject(value) ? Object.values(value).flatMap(visit) : []);
  return visit(values);
}

/** The question a posted file is for, or null for a name the form has no upload question for. */
export const uploadField = (form: FormManifest, name: string): FieldModel | null =>
  formLeaves(form.fields).find(
    (field) => fieldName(field) === name && formControl(field) === 'upload',
  ) ?? null;

/**
 * A file's name as it's kept and shown: no folders, no control or
 * direction-changing characters, which could make a name read as another.
 */
export function cleanFileName(name: string): string {
  const plain = (name.split(/[\\/]/).at(-1) ?? '')
    // eslint-disable-next-line no-control-regex -- these are what it takes out
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/["<>|:*?]/g, '_')
    .trim();
  const extension = extensionOf(plain);
  const end = extension ? `.${extension}` : '';
  const stem = plain.slice(0, plain.length - end.length);
  return `${Array.from(stem).slice(0, 100).join('') || 'file'}${end}`;
}

/** `Content-Disposition` for a download, the name in plain letters and then whole (RFC 6266). */
export function attachment(name: string): string {
  const plain = name.replace(/[^\x20-\x7e]|["\\%]/g, '_');
  const whole = encodeURIComponent(name.replace(/\p{Surrogate}/gu, '_')).replace(
    /['()*]/g,
    (one) => `%${one.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${plain}"; filename*=UTF-8''${whole}`;
}
