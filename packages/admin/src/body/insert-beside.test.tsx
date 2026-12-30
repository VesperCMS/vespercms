// @vitest-environment jsdom
import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import type { EntryDocument } from '@vespercms/core';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { fakeApi, renderStudio } from '../test/helpers.tsx';

/* Insert with a whole block selected: a body that's a single tag has no text for the cursor. */

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

Object.assign(Range.prototype, {
  getClientRects: () => [],
  getBoundingClientRect: () => new DOMRect(),
});

const VIDEO = '{% youtube id="VsprDemo001" title="A tour" /%}';
const doc: EntryDocument = {
  collection: 'docs',
  id: 'getting-started',
  path: 'src/content/docs/getting-started.mdoc',
  version: 'v1',
  format: 'mdoc',
  status: 'editable',
  data: { title: 'Getting started', summary: 'Install it.' },
  body: `\n\n${VIDEO}\n`,
};

async function open() {
  const api = fakeApi({ documents: { 'docs/getting-started': doc } });
  renderStudio('#/c/docs/e/getting-started', { api });
  const body = await screen.findByRole('textbox', { name: 'Body' });
  const editor = (body as unknown as { editor?: Editor }).editor;
  if (!editor) throw new Error('no editor');
  return { api, editor, user: userEvent.setup() };
}

it('offers Insert when the body is one block, and puts the new block after it', async () => {
  const { api, editor, user } = await open();
  await user.click(screen.getByRole('button', { name: /Insert/ }));
  await user.click(await screen.findByRole('menuitem', { name: /^Callout/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Callout settings' });
  await user.click(within(dialog).getByRole('button', { name: 'Done' }));
  expect(editor.state.doc.childCount).toBe(2);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => {
    expect(api.saveEntry).toHaveBeenCalled();
  });
  expect(vi.mocked(api.saveEntry).mock.calls.at(-1)?.[0].body).toBe(
    `\n\n${VIDEO}\n\n{% callout %}\n{% /callout %}\n`,
  );
});

it('inserting the kind that’s selected opens the new one’s settings, not the old one’s', async () => {
  const { editor, user } = await open();
  act(() => {
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
  });
  await user.click(screen.getByRole('button', { name: /Insert/ }));
  await user.click(await screen.findByRole('menuitem', { name: /^YouTube video/ }));
  const dialog = await screen.findByRole('dialog', { name: 'YouTube video settings' });
  expect(within(dialog).getByRole('textbox', { name: /Video ID/ })).toHaveValue('');
  expect(editor.state.doc.childCount).toBe(2);
});
