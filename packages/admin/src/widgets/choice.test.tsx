// @vitest-environment jsdom
import type { CollectionManifest, EntryDocument, FieldModel, SaveRequest } from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoViolations, fakeApi, playgroundManifest, renderStudio } from '../test/helpers.tsx';

/*
 * A field with several kinds of answer (DECISIONS.md, "A field with several
 * kinds of answer is a choice"), as Starlight's own settings are.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

const text = (path: string[], label: string, more: Partial<FieldModel> = {}): FieldModel => ({
  path,
  kind: 'string',
  required: false,
  label,
  widget: 'text',
  ...more,
});

const editUrl: FieldModel = {
  path: ['editUrl'],
  kind: 'unknown',
  unknownReason: 'union',
  required: false,
  default: true,
  label: 'Edit URL',
  widget: 'choice',
  choices: [
    {
      value: 'string',
      label: 'Web address',
      field: text(['editUrl'], 'Edit URL', { format: 'url', widget: 'url' }),
    },
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ],
};

const next: FieldModel = {
  path: ['next'],
  kind: 'unknown',
  unknownReason: 'union',
  required: false,
  label: 'Next',
  widget: 'choice',
  choices: [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
    { value: 'string', label: 'Text', field: text(['next'], 'Next') },
    {
      value: 'object-2',
      label: 'Custom',
      field: {
        path: ['next'],
        kind: 'object',
        required: false,
        label: 'Next',
        widget: 'group',
        children: [text(['next', 'link'], 'Link'), text(['next', 'label'], 'Label')],
      },
    },
  ],
};

const pagefind: FieldModel = {
  path: ['pagefind'],
  kind: 'boolean',
  required: false,
  default: true,
  label: 'Pagefind',
  widget: 'switch',
};

const docs: CollectionManifest = {
  name: 'docs',
  label: 'Docs',
  editable: true,
  source: {
    loader: 'glob',
    base: 'src/content/docs',
    pattern: '**/*.md',
    generateId: 'default',
    formats: ['md'],
  },
  entryKind: 'content',
  fields: [text(['title'], 'Title', { required: true }), editUrl, next, pagefind],
  presentation: { listFields: ['title'] },
};

function open(data: Record<string, unknown> = {}, hash = '#/c/docs/e/intro') {
  const doc: EntryDocument = {
    collection: 'docs',
    id: 'intro',
    path: 'src/content/docs/intro.md',
    version: 'v1',
    format: 'md',
    status: 'editable',
    data: { title: 'Intro', ...data },
    body: '\n',
  };
  const entry = (path: string) => ({
    id: path.replace('.md', ''),
    path: `src/content/docs/${path}`,
    title: path,
    status: 'editable' as const,
    fields: {},
  });
  const api = fakeApi({
    documents: { 'docs/intro': doc },
    entries: {
      docs: [entry('intro.md'), entry('guides/setup.md'), entry('reference/api/index.md')],
    },
  });
  const user = userEvent.setup();
  renderStudio(hash, { api, manifest: { ...playgroundManifest, collections: [docs] } });
  const save = async () => {
    await user.click(screen.getByRole('button', { name: /^(Save|Create)/ }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    return api.saveEntry.mock.calls.at(-1)?.[0] as SaveRequest & { data: Record<string, unknown> };
  };
  return { user, save };
}

describe('a field with several kinds of answer', () => {
  it('shows the schema’s default as chosen, and writes the kind that’s picked', async () => {
    const { user, save } = open();
    const group = await screen.findByRole('group', { name: 'Edit URL (optional)' });
    expect(within(group).getByRole('radio', { name: 'Yes' })).toBeChecked();
    // Leaving it out means the default, so there's no "Not set".
    expect(within(group).queryByRole('radio', { name: 'Not set' })).toBeNull();
    await expectNoViolations();
    await user.click(within(group).getByRole('radio', { name: 'No' }));
    expect((await save()).data).toEqual({ title: 'Intro', editUrl: false });
  });

  it('takes an answer in words, and keeps it while another kind is tried', async () => {
    const { user, save } = open();
    const group = await screen.findByRole('group', { name: 'Edit URL (optional)' });
    await user.click(within(group).getByRole('radio', { name: 'Web address' }));
    const address = within(group).getByRole('textbox', { name: 'Web address' });
    await user.type(address, 'https://example.com/a');
    await user.click(within(group).getByRole('radio', { name: 'No' }));
    await user.click(within(group).getByRole('radio', { name: 'Web address' }));
    expect(within(group).getByRole('textbox', { name: 'Web address' })).toHaveValue(
      'https://example.com/a',
    );
    await user.clear(within(group).getByRole('textbox', { name: 'Web address' }));
    // Emptied, it's still the kind being answered.
    expect(within(group).getByRole('radio', { name: 'Web address' })).toBeChecked();
    await user.type(within(group).getByRole('textbox', { name: 'Web address' }), 'https://b.co');
    expect((await save()).data).toEqual({ title: 'Intro', editUrl: 'https://b.co' });
  });

  it('opens an object’s own fields, and unsets it again', async () => {
    const { user, save } = open({ next: { link: '/setup/', label: 'Set up' } });
    const group = await screen.findByRole('group', { name: 'Next (optional)' });
    expect(within(group).getByRole('textbox', { name: 'Link (optional)' })).toHaveValue('/setup/');
    await expectNoViolations();
    await user.click(within(group).getByRole('button', { name: /Custom/ }));
    await user.click(await screen.findByRole('option', { name: 'Not set' }));
    expect(within(group).queryByRole('textbox')).toBeNull();
    expect((await save()).data).toEqual({ title: 'Intro' });
  });

  it('shows a value of no kind it knows as text, and doesn’t change under the typing', async () => {
    const { user, save } = open({ next: ['a'] });
    const box = await screen.findByRole('textbox', { name: 'Next' });
    await user.clear(box);
    await user.type(box, 'Set up');
    expect(screen.getByRole('textbox', { name: 'Next' })).toHaveFocus();
    expect((await save()).data).toEqual({ title: 'Intro', next: 'Set up' });
  });

  it('shows a switch left out of the file as its default', async () => {
    const { user, save } = open();
    const toggle = await screen.findByRole('switch', { name: 'Pagefind' });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect((await save()).data).toEqual({ title: 'Intro', pagefind: false });
  });
});

describe('the folder a new entry goes in', () => {
  it('offers the folders that hold entries, and saves into the one chosen', async () => {
    const { user, save } = open({}, '#/c/docs/new');
    const folder = await screen.findByRole('button', { name: /Folder/ });
    expect(folder).toHaveTextContent('Top level');
    await expectNoViolations();
    await user.click(folder);
    // reference/api/index.md is the entry "reference/api", so it's in "reference".
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      'Top level',
      'guides',
      'reference',
    ]);
    await user.click(screen.getByRole('option', { name: 'guides' }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Deploy');
    expect(await save()).toMatchObject({ version: null, folder: 'guides' });
  });

  it('isn’t asked of an entry that has its place', async () => {
    open();
    await screen.findByRole('group', { name: 'Next (optional)' });
    expect(screen.queryByRole('button', { name: /Folder/ })).toBeNull();
  });
});
