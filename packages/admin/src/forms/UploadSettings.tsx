import {
  MAX_UPLOAD_TOTAL,
  MEGABYTE,
  UPLOAD_COUNTS,
  UPLOAD_KINDS,
  UPLOAD_SIZES,
  type UploadLimits,
} from '@vespercms/core/forms';
import { Checkbox, Select } from '@vespercms/ui';

/*
 * What a file upload takes (spec §7.6; DECISIONS.md, "People can send files
 * with a form"). Only safe kinds are offered, and every form's files share
 * one limit, which is said here so nobody sets one that can't be reached.
 */

/** The choices offered, and what's set when it was written by hand and isn't one of them. */
const withNow = (offered: readonly number[], now: number): number[] =>
  offered.includes(now) ? [...offered] : [...offered, now].sort((a, b) => a - b);

export function UploadSettings({
  id,
  upload,
  issue,
  onChange,
}: {
  id: string;
  upload: UploadLimits;
  issue: string | undefined;
  onChange: (upload: UploadLimits) => void;
}) {
  const { kinds, files, megabytes } = upload;
  return (
    <>
      <fieldset
        className="m-0 flex flex-col items-start gap-2 border-0 p-0"
        {...(issue ? { 'aria-describedby': `${id}-error` } : {})}
      >
        <legend className="mb-2 p-0 text-label text-content">What people can send</legend>
        {UPLOAD_KINDS.map(({ kind, label, formats }, index) => (
          <Checkbox
            key={kind}
            {...(index === 0 ? { id: `${id}-first` } : {})}
            isSelected={kinds.includes(kind)}
            onChange={(on) => {
              onChange({
                ...upload,
                kinds: UPLOAD_KINDS.map((one) => one.kind).filter((one) =>
                  one === kind ? on : kinds.includes(one),
                ),
              });
            }}
          >
            {label}
            {formats !== 'PDF' && <span className="text-content-muted"> · {formats}</span>}
          </Checkbox>
        ))}
        {issue && (
          <p id={`${id}-error`} className="text-small text-danger">
            {issue}
          </p>
        )}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Most files"
          options={withNow(UPLOAD_COUNTS, files).map((one) => ({
            value: String(one),
            label: one === 1 ? '1 file' : `${String(one)} files`,
          }))}
          value={String(files)}
          onChange={(next) => {
            if (next !== null) onChange({ ...upload, files: Number(next) });
          }}
        />
        <Select
          label="Largest file"
          options={withNow(UPLOAD_SIZES, megabytes).map((one) => ({
            value: String(one),
            label: `${String(one)} MB`,
          }))}
          value={String(megabytes)}
          onChange={(next) => {
            if (next !== null) onChange({ ...upload, megabytes: Number(next) });
          }}
        />
      </div>
      <p className="text-small text-content-muted">
        Everything sent at once can add up to {MAX_UPLOAD_TOTAL / MEGABYTE} MB. Files are kept
        privately with the submission, and deleted with it.
      </p>
    </>
  );
}
