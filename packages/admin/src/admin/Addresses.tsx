import { deepEqual, readAddresses } from '@vespercms/core';
import { Button, TextArea, TextField } from '@vespercms/ui';
import { useId, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import type { SitePeople } from '../cloud/site-people.ts';
import { Waiting, useConfirming } from './confirm.tsx';
import { Fact, Facts, Said, useSaving, useUnsaved } from './parts.tsx';
import type { SettingProps } from './use-settings.ts';

/**
 * Where the site is. The cloud reads who may change what from the live site
 * and takes forms from these addresses, so a change waits for Vesper's window.
 */
export function AddressesSetting(props: SettingProps) {
  const people = useStudio().cloud?.people;
  return people ? <Form {...props} people={people} /> : null;
}

function Form({ store, settings: { addresses }, people }: SettingProps & { people: SitePeople }) {
  const { studio, ...saved } = addresses;
  const [draft, setDraft] = useState<{ production: string; others: string } | null>(null);
  const [problem, setProblem] = useState<{ field: string; message: string } | null>(null);
  const saving = useSaving();
  const id = useId();
  const typed = draft ?? {
    production: saved.production ?? '',
    others: saved.others.join('\n'),
  };
  const read = readAddresses(typed.production, typed.others.split('\n'));
  const changed = !read.ok || !deepEqual(read.addresses, saved);
  useUnsaved(draft !== null && changed);
  const confirming = useConfirming(people, () => {
    void store.refresh().then(() => {
      setDraft(null);
      saving.say('The addresses are saved.');
    });
  });
  const change = (patch: Partial<typeof typed>) => {
    saving.say('');
    saving.fail(null);
    setProblem(null);
    setDraft({ ...typed, ...patch });
  };
  const save = async () => {
    if (!read.ok) {
      setProblem(read);
      document.getElementById(`${id}-${read.field}`)?.focus();
      return;
    }
    await saving.save(async () => {
      if (await confirming.ask(() => store.changeAddresses(read.addresses), true)) setDraft(null);
    }, '');
  };
  const invalid = (field: string) =>
    problem?.field === field ? { isInvalid: true, errorMessage: problem.message } : {};

  if (confirming.waiting && read.ok) {
    return (
      <>
        <Facts>
          <Fact term="The live site">{read.addresses.production ?? 'None'}</Fact>
          <Fact term="Other addresses">{read.addresses.others.join(', ') || 'None'}</Fact>
        </Facts>
        <Waiting link={confirming.waiting} onCancel={confirming.cancel} />
      </>
    );
  }
  return (
    <form
      className="flex flex-col gap-8"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextField
        id={`${id}-production`}
        label="The live site"
        description="Vesper reads the site’s collections and forms from here. If the site is in a folder, include it."
        type="url"
        inputMode="url"
        autoComplete="off"
        value={typed.production}
        onChange={(production) => {
          change({ production });
        }}
        {...invalid('production')}
      />
      <TextArea
        id={`${id}-others`}
        label="Other addresses (optional)"
        description="Previews and development, one on each line. The site’s forms work there too."
        value={typed.others}
        onChange={(others) => {
          change({ others });
        }}
        {...invalid('others')}
      />
      {studio !== null && (
        <Facts>
          <Fact term="This studio">{studio.replace(/^https?:\/\//, '')}</Fact>
        </Facts>
      )}
      <Said said={saving.said} failed={saving.failed} />
      {confirming.ended !== null && <p role="alert">{confirming.ended}</p>}
      <div className="flex flex-col gap-3">
        <div>
          <Button type="submit" variant="primary" isDisabled={saving.busy || !changed}>
            Save changes…
          </Button>
        </div>
        <p className="text-small text-content-muted">Vesper’s window opens to confirm it.</p>
      </div>
    </form>
  );
}
