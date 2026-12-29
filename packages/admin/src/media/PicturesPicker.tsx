import { isImagePath } from '@vespercms/core';
import { Button, Checkbox, Dialog, TextField } from '@vespercms/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { FileImage } from '../app/file-url.tsx';
import { formatCount } from '../app/format.ts';
import { useStudio } from '../app/context.tsx';
import { useLoad } from '../app/load.ts';
import { fileSize, megabytes, type PreparedUpload } from './hygiene.ts';
import { checkUpload, sendUpload } from './upload.ts';

export type PicturesPickerProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the list calls one picture and several: "photo" and "photos". */
  names: { one: string; many: string };
  /** The upload button's words. */
  uploadLabel: string;
  /** How many more the list takes. */
  room: number;
  /** Where new uploads go, site-relative. */
  folder: string;
  /**
   * Called with the pictures' site-relative paths, in the order they were chosen. `late` when an
   * upload under way as the dialog closed has ended since.
   */
  onAdd: (paths: readonly string[], late?: boolean) => void;
};

/**
 * Pictures for a list, several at once: uploaded together, or ticked among
 * the ones already in the site (DECISIONS.md, "A list of images adds several
 * at once").
 */
export function PicturesPicker({ isOpen, onOpenChange, names, ...rest }: PicturesPickerProps) {
  return (
    <Dialog title={`Add ${names.many}`} isOpen={isOpen} onOpenChange={onOpenChange}>
      {isOpen && (
        <PickerBody
          {...rest}
          names={names}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      )}
    </Dialog>
  );
}

/** A chosen file on its way in: it has a path once it's in the site. */
type Picked = { name: string; path?: string; upload?: PreparedUpload; large?: boolean };

type Step =
  | { step: 'working'; text: string }
  /** Something needs a decision or a word before the rest go in. */
  | { step: 'review'; picked: readonly Picked[]; problems: readonly string[]; failed: boolean };

function PickerBody({
  names,
  uploadLabel,
  room,
  folder,
  onAdd,
  onClose,
}: Omit<PicturesPickerProps, 'isOpen' | 'onOpenChange'> & { onClose: () => void }) {
  const { api, siteName, manifest } = useStudio();
  const maxEdge = manifest.site.images?.maxUploadEdge;
  const [media] = useLoad(() => api.listMedia(), 'media');
  const [step, setStep] = useState<Step | null>(null);
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const uploadId = useId();
  // The button that started the work is disabled or gone meanwhile. Without focus in the
  // dialog, Escape would no longer close it.
  const work = (text: string) => {
    setStep({ step: 'working', text });
    status.current?.focus();
  };
  const files = media.state === 'ready' ? media.value : [];
  const count = (n: number) => formatCount(n, names.one, names.many);

  // Closing stops what hasn't been uploaded yet. What already was joins the list, so no
  // upload is left in the site with nothing using it.
  const closed = useRef(false);
  const uploaded = useRef<string[]>([]);
  const add = useRef(onAdd);
  useEffect(() => {
    add.current = onAdd;
  });
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      if (uploaded.current.length > 0) add.current(uploaded.current);
      uploaded.current = [];
    };
  }, []);

  const finish = (paths: readonly string[]) => {
    uploaded.current = [];
    onAdd([...ticked, ...paths]);
    onClose();
  };

  /** Uploads what isn't in the site yet, then adds everything, unless something failed. */
  const send = async (picked: readonly Picked[]) => {
    const total = picked.filter((one) => one.upload && !one.path).length;
    const done: Picked[] = [];
    const problems: string[] = [];
    let at = 0;
    for (const one of picked) {
      if (!one.upload || one.path) {
        done.push(one);
        continue;
      }
      work(`Uploading ${String(++at)} of ${String(total)}…`);
      // As from an image field: in GitHub mode they go out with the entry's next publish.
      const result = await sendUpload(api, one.upload, folder, { withNextSave: true }).catch(
        (error: unknown) => ({
          ok: false as const,
          message: error instanceof Error ? error.message : 'The upload didn’t finish.',
        }),
      );
      if (closed.current) {
        // The one that was on its way as the dialog closed.
        if (result.ok) add.current([result.path], true);
        return;
      }
      if (result.ok) {
        uploaded.current.push(result.path);
        done.push({ ...one, path: result.path });
      } else {
        problems.push(`${one.name}: ${result.message}`);
        done.push(one);
      }
    }
    if (problems.length > 0) setStep({ step: 'review', picked: done, problems, failed: true });
    else finish(pathsOf(done));
  };

  const choose = async (chosen: readonly File[]) => {
    const fitting = chosen.slice(0, room - ticked.length);
    const problems = chosen
      .slice(fitting.length)
      .map((file) => `${file.name} doesn’t fit: the list takes ${count(room)} more.`);
    const picked: Picked[] = [];
    // One at a time: decoding several large photos together can run a phone out of memory.
    for (const [index, file] of fitting.entries()) {
      work(`Preparing ${String(index + 1)} of ${String(fitting.length)}…`);
      const next = await checkUpload(file, files, {
        accept: 'image',
        ...(maxEdge ? { maxEdge } : {}),
      }).catch(() => ({ step: 'refused' as const, message: `${file.name} couldn’t be read.` }));
      if (closed.current) return;
      if (next.step === 'refused') {
        // Some messages don't name the file, and here there are several.
        problems.push(
          next.message.includes(file.name) ? next.message : `${file.name}: ${next.message}`,
        );
      } else if (next.step === 'duplicate') {
        picked.push({ name: file.name, path: next.existing });
      } else {
        picked.push({
          name: next.upload.name,
          upload: next.upload,
          large: next.step === 'confirm-large',
        });
      }
    }
    if (problems.length > 0 || picked.some((one) => one.large))
      setStep({ step: 'review', picked, problems, failed: false });
    else await send(picked);
  };

  const needle = query.trim().toLowerCase();
  const images = files.filter(
    (item) => isImagePath(item.path) && item.path.toLowerCase().includes(needle),
  );
  const working = step?.step === 'working';

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="pictures-upload" className="flex flex-col gap-3">
        <h3 id="pictures-upload" className="text-heading-3">
          Upload from your computer
        </h3>
        <p className="text-small text-content-muted">
          Choose as many as you like. Large photos are scaled down, turned upright, and stripped of
          location data before they’re added to {siteName}. One that’s already in the site is used
          as it is, not added twice.
        </p>
        <input
          ref={input}
          type="file"
          multiple={room - ticked.length > 1}
          accept="image/*,.heic,.heif"
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          onChange={(event) => {
            // Copied first: clearing the input empties its own list.
            const chosen = [...(event.target.files ?? [])];
            event.target.value = '';
            if (chosen.length > 0) void choose(chosen);
          }}
        />
        <div>
          <Button
            id={uploadId}
            icon="upload"
            // Until the site's files are known, a duplicate would go unnoticed.
            isDisabled={
              working ||
              step?.step === 'review' ||
              media.state === 'loading' ||
              ticked.length >= room
            }
            onPress={() => {
              input.current?.click();
            }}
          >
            {uploadLabel}
          </Button>
        </div>
        <p ref={status} role="status" tabIndex={-1} className="outline-none">
          {working ? step.text : ''}
        </p>
        {step?.step === 'review' && (
          <Review
            {...step}
            names={names}
            count={count}
            onSend={(picked) => void send(picked)}
            onCancel={() => {
              // What did upload stays with the list once the dialog closes.
              setStep(null);
              setTimeout(() => {
                document.getElementById(uploadId)?.focus();
              }, 0);
            }}
          />
        )}
      </section>

      <section aria-labelledby="pictures-existing" className="flex flex-col gap-3">
        <h3 id="pictures-existing" className="text-heading-3">
          Or choose from the ones already in the site
        </h3>
        <TextField
          label="Search by file name"
          type="search"
          icon="search"
          value={query}
          onChange={setQuery}
        />
        {media.state === 'loading' && (
          <p className="text-small text-content-muted">Loading files…</p>
        )}
        {media.state === 'failed' && (
          <p role="alert" className="text-danger">
            Couldn’t list files: {media.message}
          </p>
        )}
        {media.state === 'ready' && images.length === 0 && (
          <p className="text-content-muted">No images found.</p>
        )}
        <ul className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto p-2 -mx-2 sm:grid-cols-2">
          {images.map((item) => {
            const chosen = ticked.includes(item.path);
            return (
              <li key={item.path} className="rounded-md border border-border p-2">
                <Checkbox
                  isSelected={chosen}
                  isDisabled={working || (!chosen && ticked.length >= room)}
                  onChange={(on) => {
                    setTicked((now) =>
                      on ? [...now, item.path] : now.filter((path) => path !== item.path),
                    );
                  }}
                >
                  <FileImage
                    path={item.path}
                    loading="lazy"
                    className="size-12 shrink-0 rounded-md object-cover"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">
                      {item.path.slice(item.path.lastIndexOf('/') + 1)}
                    </span>
                    <span className="block font-mono text-caption break-words text-content-muted">
                      {item.path.slice(0, item.path.lastIndexOf('/'))} · {fileSize(item.size)}
                    </span>
                  </span>
                </Checkbox>
              </li>
            );
          })}
        </ul>
        <div>
          <Button
            isDisabled={ticked.length === 0 || step !== null}
            onPress={() => {
              finish([]);
            }}
          >
            {ticked.length === 0 ? `Add the chosen ${names.many}` : `Add ${count(ticked.length)}`}
          </Button>
        </div>
      </section>
    </div>
  );
}

const pathsOf = (picked: readonly Picked[]) =>
  picked.flatMap((one) => (one.path ? [one.path] : []));

/** What can't go in, what's large enough to ask about, and the ways on from here. */
function Review({
  picked,
  problems,
  failed,
  names,
  count,
  onSend,
  onCancel,
}: Extract<Step, { step: 'review' }> & {
  names: PicturesPickerProps['names'];
  count: (n: number) => string;
  onSend: (picked: readonly Picked[]) => void;
  onCancel: () => void;
}) {
  const large = failed ? [] : picked.filter((one) => one.large);
  // After a failed upload, the rest is what did go up; before one, what isn't large.
  const rest = picked.filter((one) => (failed ? one.path : !one.large));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('button')?.focus();
  }, []);
  return (
    <div
      ref={box}
      role="alert"
      className="flex flex-col gap-3 rounded-md border border-warning bg-surface-raised p-4"
    >
      {problems.length > 0 && (
        <>
          <p>{failed ? 'These didn’t upload:' : 'These can’t be added:'}</p>
          <ul className="list-disc pl-6 text-small">
            {problems.map((problem, index) => (
              <li key={index} className="break-words">
                {problem}
              </li>
            ))}
          </ul>
        </>
      )}
      {large.length > 0 && (
        <>
          <p>
            {large.length === 1 ? 'This one is large' : 'These are large'}, which makes the site’s
            repository and pages heavier:
          </p>
          <ul className="list-disc pl-6 text-small">
            {large.map((one, index) => (
              <li key={index} className="break-words">
                {one.name}, {megabytes(one.upload?.bytes.length ?? 0)}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex flex-wrap gap-3">
        {failed && (
          <Button
            onPress={() => {
              onSend(picked);
            }}
          >
            Try again
          </Button>
        )}
        {large.length > 0 && (
          <Button
            onPress={() => {
              onSend(picked);
            }}
          >
            Add {count(picked.length)}, large ones too
          </Button>
        )}
        {rest.length > 0 && (
          <Button
            onPress={() => {
              onSend(rest);
            }}
          >
            {large.length > 0
              ? `Add ${count(rest.length)} without the large ones`
              : `Add the other ${rest.length === 1 ? names.one : count(rest.length)}`}
          </Button>
        )}
        {!(failed && rest.length > 0) && (
          <Button variant="quiet" onPress={onCancel}>
            {picked.length === 0 ? 'OK' : 'Cancel'}
          </Button>
        )}
      </div>
    </div>
  );
}
