import {
  brandingNotes,
  deepEqual,
  readColor,
  type StudioBackgrounds,
  type StudioBranding,
} from '@vespercms/core';
import { Button, Checkbox, Dialog, FileButton, RadioGroup, TextField, cx } from '@vespercms/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { wearBranding } from '../app/brand.ts';
import { useStudio } from '../app/context.tsx';
import { Said, useSaving, useUnsaved } from './parts.tsx';
import { prepare } from './picture.ts';
import type { SettingProps } from './use-settings.ts';

type Look = {
  brand: string;
  useDark: boolean;
  dark: string;
  backgrounds: StudioBackgrounds;
  bar: StudioBranding['bar'];
  icon: NonNullable<StudioBranding['icon']> | null;
};

const lookOf = (branding: StudioBranding | null): Look => ({
  brand: branding?.brand ?? '',
  useDark: Boolean(branding?.dark),
  dark: branding?.dark ?? '',
  backgrounds: branding?.backgrounds ?? 'plain',
  bar: branding?.bar ?? 'plain',
  icon: branding?.icon ?? null,
});

/** The look as the studio can wear it, or null while its colour isn't one. */
function brandingOf(look: Look): StudioBranding | null {
  const brand = readColor(look.brand);
  if (brand === null) return null;
  const { backgrounds, bar, icon } = look;
  return { brand, dark: look.useDark ? readColor(look.dark) : null, backgrounds, bar, icon };
}

const PICTURES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

/**
 * The studio's own colours and picture. What's chosen shows on the studio
 * itself, and leaving without saving puts the saved look back.
 */
export function BrandingSetting({ store, settings }: SettingProps) {
  const { siteName } = useStudio();
  const saved = settings.branding;
  const [draft, setDraft] = useState<Look | null>(null);
  const [colors, setColors] = useState<string[]>([]);
  const [problem, setProblem] = useState<{ field: 'brand' | 'dark'; message: string } | null>(null);
  const [resetting, setResetting] = useState(false);
  const saving = useSaving();
  const id = useId();
  const look = draft ?? lookOf(saved);
  const changed = draft !== null && !deepEqual(draft, lookOf(saved));
  useUnsaved(changed);

  // Half a colour typed: the last whole one stays on show.
  const worn = draft === null ? saved : brandingOf(draft);
  const wears = draft === null || worn !== null;
  useEffect(() => {
    if (wears) wearBranding(worn, siteName);
  });
  const last = useRef(saved);
  useEffect(() => {
    last.current = saved;
  });
  useEffect(
    () => () => {
      wearBranding(last.current, siteName);
    },
    [siteName],
  );

  const change = (patch: Partial<Look>) => {
    saving.say('');
    saving.fail(null);
    setProblem(null);
    setDraft((now) => ({ ...(now ?? lookOf(saved)), ...patch }));
  };
  const choose = async (file: File) => {
    let picture;
    try {
      picture = await prepare(file);
    } catch {
      saving.say('');
      saving.fail('That picture couldn’t be opened. Try a PNG, JPEG, WebP or SVG.');
      return;
    }
    const [first] = picture.colors;
    const fills = first !== undefined && look.brand.trim() === '';
    change({
      icon: { src: picture.src, light: picture.light },
      ...(fills ? { brand: first } : {}),
    });
    setColors(picture.colors);
    if (fills) saving.say(`The brand color is now ${first}, from your picture.`);
  };
  const save = async () => {
    const branding = brandingOf(look);
    const wrong = !branding ? 'brand' : look.useDark && !branding.dark ? 'dark' : null;
    if (!branding || wrong !== null) {
      setProblem({
        field: wrong ?? 'brand',
        message: `Enter a color code, such as ${wrong === 'dark' ? '#8ab8ff' : '#1a5fb4'}.`,
      });
      document.getElementById(`${id}-${wrong ?? 'brand'}`)?.focus();
      return;
    }
    const { icon, ...rest } = branding;
    // A picture that's kept isn't sent again.
    const picture =
      icon == null
        ? { icon: null }
        : icon.src === saved?.icon?.src
          ? {}
          : { icon: { data: icon.src.slice(icon.src.indexOf(',') + 1), light: icon.light } };
    const done = await saving.save(
      () => store.saveBranding({ ...rest, dark: rest.dark ?? null, ...picture }),
      'The branding is saved. Everyone sees it the next time they open the studio.',
    );
    if (done) {
      setDraft(null);
      setColors([]);
    }
  };
  const reset = async () => {
    const done = await saving.save(
      () => store.saveBranding(null),
      'The studio has Vesper’s own look again.',
    );
    setResetting(false);
    if (done) {
      setDraft(null);
      setColors([]);
    }
  };

  const colorField = (field: 'brand' | 'dark', label: string, description: string) => (
    <div className="flex items-start gap-2">
      <TextField
        id={`${id}-${field}`}
        label={label}
        description={description}
        className="max-w-xs flex-1"
        inputClassName="font-mono"
        autoComplete="off"
        spellCheck="false"
        value={look[field]}
        onChange={(value) => {
          change({ [field]: value });
        }}
        isRequired
        {...(problem?.field === field ? { isInvalid: true, errorMessage: problem.message } : {})}
      />
      <input
        type="color"
        aria-label={`Pick the ${label.toLowerCase()}`}
        value={readColor(look[field]) ?? (field === 'brand' ? '#1a5fb4' : '#8ab8ff')}
        onChange={(event) => {
          change({ [field]: event.target.value });
        }}
        className={cx(
          'relative top-1.5 mt-6 h-10 w-14 shrink-0 cursor-pointer rounded-md border border-border-strong bg-surface-raised p-1',
          // The browser's own input, so not React Aria's attribute for focus.
          'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus',
        )}
      />
    </div>
  );

  return (
    <form
      className="flex flex-col gap-8"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p>
        The studio changes as you choose. Everyone else sees it once you save, the next time they
        open it.
      </p>
      <div
        role="group"
        aria-labelledby={`${id}-picture`}
        className="flex flex-col items-start gap-3"
      >
        <p id={`${id}-picture`} className="text-label">
          Picture beside the site’s name (optional)
        </p>
        <p className="text-small text-content-muted">
          A square one works best, such as your logo’s symbol. It’s in the browser’s tab too.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {look.icon && (
            <img src={look.icon.src} alt="" className="size-10 rounded-sm object-contain" />
          )}
          <FileButton accept={PICTURES} onSelect={(file) => void choose(file)}>
            {look.icon ? 'Replace the picture…' : 'Choose a picture…'}
          </FileButton>
          {look.icon && (
            <Button
              variant="quiet"
              onPress={() => {
                change({ icon: null });
                setColors([]);
              }}
            >
              Remove the picture
            </Button>
          )}
        </div>
        {colors.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-small">Colors in it:</span>
            {colors.map((color) => (
              <Button
                key={color}
                onPress={() => {
                  change({ brand: color });
                }}
              >
                <span
                  aria-hidden="true"
                  className="size-4 rounded-sm border border-border-strong"
                  style={{ backgroundColor: color }}
                />
                Use {color}
              </Button>
            ))}
          </div>
        )}
      </div>
      {colorField('brand', 'Brand color', 'Its code. Your brand guidelines list it as “hex.”')}
      <div className="flex flex-col gap-4">
        <Checkbox
          isSelected={look.useDark}
          onChange={(useDark) => {
            change({ useDark });
          }}
        >
          Use a different color in dark mode
        </Checkbox>
        {look.useDark &&
          colorField('dark', 'Dark mode color', 'Otherwise Vesper lightens yours where it has to.')}
      </div>
      <RadioGroup
        label="Backgrounds"
        options={[
          { value: 'plain', label: 'White, and near-black in dark mode' },
          { value: 'tint', label: 'The same, with a hint of your color' },
          { value: 'sand', label: 'Vesper’s warm sand' },
        ]}
        value={look.backgrounds}
        onChange={(value) => {
          change({ backgrounds: value as StudioBackgrounds });
        }}
      />
      <RadioGroup
        label="Top bar"
        options={[
          { value: 'plain', label: 'Plain' },
          { value: 'brand', label: 'Your brand color' },
        ]}
        value={look.bar}
        onChange={(value) => {
          change({ bar: value as StudioBranding['bar'] });
        }}
      />
      {worn && (
        <div className="text-small text-content-muted">
          <p>What Vesper made of it, so everything can be read:</p>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-6">
            {brandingNotes(worn).map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}
      <Said {...saving} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" isDisabled={saving.busy || !changed}>
          Save changes
        </Button>
        {changed && (
          <Button
            variant="quiet"
            onPress={() => {
              setDraft(null);
              setColors([]);
              setProblem(null);
              saving.say('The saved look is back.');
            }}
          >
            Undo changes
          </Button>
        )}
        {saved && (
          <Button
            variant="quiet"
            className="sm:ml-auto"
            onPress={() => {
              setResetting(true);
            }}
          >
            Use Vesper’s own look…
          </Button>
        )}
      </div>
      <Dialog
        title="Use Vesper’s own look?"
        role="alertdialog"
        isOpen={resetting}
        onOpenChange={setResetting}
      >
        <p className="mb-6">Your color and picture are forgotten.</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            onPress={() => {
              setResetting(false);
            }}
          >
            Cancel
          </Button>
          <Button variant="danger" isDisabled={saving.busy} onPress={() => void reset()}>
            Use Vesper’s own look
          </Button>
        </div>
      </Dialog>
    </form>
  );
}
