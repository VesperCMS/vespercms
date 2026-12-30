import {
  PERSON_ROLES,
  canNarrow,
  describeGrant,
  grantFromChoice,
  type PeopleResponse,
} from '@vespercms/core';
import { Checkbox, MultiCombobox, OptionalMark, RadioGroup } from '@vespercms/ui';
import { useId, useState } from 'react';
import { useStudio } from '../app/context.tsx';
import type { AccessDraft } from './access-form.ts';

type FieldsProps = {
  value: AccessDraft;
  onChange: (patch: Partial<AccessDraft>) => void;
  site: Pick<PeopleResponse, 'choices' | 'forms'>;
};

const legend = 'mb-2 p-0 text-label text-content';
const toggled = (list: readonly string[], item: string, on: boolean) =>
  on ? [...list, item] : list.filter((each) => each !== item);

/** What someone may do: their role, the parts of the site it covers, and the forms they handle. */
export function AccessFields({
  value,
  onChange,
  site,
  problem,
}: FieldsProps & {
  /** Why the forms chosen won't do. */
  problem: string | null;
}) {
  // A form they were given that the site no longer has stays listed, so it can be unticked.
  const [forms] = useState(() => [
    ...site.forms,
    ...value.someForms
      .filter((name) => !site.forms.some((form) => form.name === name))
      .map((name) => ({ name, title: `${name} (no longer on the site)` })),
  ]);
  const roles = PERSON_ROLES.filter(
    ({ role }) => role !== 'forms' || forms.length > 0 || value.role === 'forms',
  );
  const problemId = useId();

  return (
    <>
      <RadioGroup
        label="Role"
        options={roles.map(({ role, label, hint }) => ({ value: role, label, hint }))}
        value={value.role}
        onChange={(role) => {
          onChange({
            role: role as AccessDraft['role'],
            // Forms are all they'd have, so there's no "None" to leave chosen.
            ...(role === 'forms' && value.forms === 'none' ? { forms: 'some' } : {}),
          });
        }}
      />
      {canNarrow(value.role) && <Parts value={value} onChange={onChange} site={site} />}
      {value.role === 'admin' && (
        <p className="text-content-muted">Site admins see every form’s submissions.</p>
      )}
      {value.role !== 'admin' && (forms.length > 0 || value.role === 'forms') && (
        <div className="flex flex-col gap-3">
          <RadioGroup
            label="Form submissions"
            options={[
              ...(value.role === 'forms' ? [] : [{ value: 'none', label: 'None' }]),
              { value: 'all', label: 'Every form, and any added later' },
              { value: 'some', label: 'Only these forms' },
            ]}
            value={value.forms}
            onChange={(chosen) => {
              onChange({ forms: chosen as AccessDraft['forms'] });
            }}
          />
          {value.forms === 'some' && (
            <fieldset className="m-0 ml-8 min-w-0 border-0 p-0" aria-describedby={problemId}>
              <legend className="sr-only">Which forms</legend>
              <div className="flex flex-col items-start gap-2">
                {forms.map((form) => (
                  <Checkbox
                    key={form.name}
                    isSelected={value.someForms.includes(form.name)}
                    onChange={(on) => {
                      onChange({ someForms: toggled(value.someForms, form.name, on) });
                    }}
                  >
                    {form.title}
                  </Checkbox>
                ))}
              </div>
              <div id={problemId}>
                {problem && (
                  <p role="alert" className="mt-2 text-small text-danger">
                    {problem}
                  </p>
                )}
              </div>
            </fieldset>
          )}
        </div>
      )}
    </>
  );
}

const isFolder = (choice: string) => !choice.endsWith('|');

/** The collections, then their folders by name: a site can have hundreds. */
function Parts({ value, onChange, site }: FieldsProps) {
  const { manifest } = useStudio();
  const [choices] = useState(() => {
    const listed = new Set(site.choices.map((choice) => choice.value));
    const held = value.parts.flatMap((part) => {
      const grant = listed.has(part) ? null : grantFromChoice(part, false);
      return grant ? [{ value: part, label: describeGrant(grant, manifest) }] : [];
    });
    return [...site.choices, ...held];
  });
  const folders = choices.filter((choice) => isFolder(choice.value));
  const chosen = value.parts.filter(isFolder);
  const hint = useId();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" aria-describedby={hint}>
      <legend className={legend}>Can change</legend>
      <p id={hint} className="mb-3 text-small text-content-muted">
        {value.parts.length === 0
          ? 'Nothing is chosen, so they can change the whole site.'
          : 'Only what’s chosen here.'}
      </p>
      <div className="flex flex-col items-start gap-2">
        {choices
          .filter((choice) => !isFolder(choice.value))
          .map((choice) => {
            const name = choice.value.slice(0, -1);
            const label = manifest.collections.find((each) => each.name === name)?.label;
            return (
              <Checkbox
                key={choice.value}
                isSelected={value.parts.includes(choice.value)}
                onChange={(on) => {
                  onChange({ parts: toggled(value.parts, choice.value, on) });
                }}
              >
                {label ?? choice.label}
              </Checkbox>
            );
          })}
      </div>
      {folders.length > 0 && (
        <MultiCombobox
          label={
            <>
              Folders
              <OptionalMark />
            </>
          }
          description="Each one with everything under it."
          itemName="folder"
          className="mt-4 max-w-md"
          options={folders}
          values={chosen}
          onChange={(next) => {
            onChange({ parts: [...value.parts.filter((part) => !isFolder(part)), ...next] });
          }}
        />
      )}
      {value.role === 'editor' && value.parts.length > 0 && (
        <Checkbox
          className="mt-4"
          isSelected={value.needsApproval}
          onChange={(needsApproval) => {
            onChange({ needsApproval });
          }}
        >
          <span>
            Publishing needs approval
            <span className="block text-small text-content-muted">
              Their changes wait for an approver.
            </span>
          </span>
        </Checkbox>
      )}
    </fieldset>
  );
}
