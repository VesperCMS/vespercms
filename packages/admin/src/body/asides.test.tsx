// @vitest-environment jsdom
import type { Editor } from '@tiptap/core';
import type { EntryDocument, Manifest } from '@vespercms/core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../app/App.tsx';
import { expectNoViolations, fakeApi, playgroundManifest } from '../test/helpers.tsx';

/* Starlight's `:::tip` boxes in the editor: shown, changed and inserted. */

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

Object.assign(Range.prototype, {
  getClientRects: () => [],
  getBoundingClientRect: () => new DOMRect(),
});

const manifest: Manifest = {
  ...playgroundManifest,
  collections: playgroundManifest.collections.map((c) =>
    c.name === 'docs' ? { ...c, asides: true } : c,
  ),
};

const BODY = '\n\nBefore.\n\n:::tip[Did *you* know?]{icon="star"}\nSome __text__.\n:::\n';

async function open(body: string, site = manifest) {
  const doc: EntryDocument = {
    collection: 'docs',
    id: 'getting-started',
    path: 'src/content/docs/getting-started.md',
    version: 'v1',
    format: 'md',
    status: 'editable',
    data: { title: 'Getting started', summary: 'Install it.' },
    body,
  };
  const api = fakeApi({ documents: { 'docs/getting-started': doc } });
  window.location.hash = '#/c/docs/e/getting-started';
  render(<App manifest={site} siteName="Playground" api={api} />);
  await screen.findByRole('textbox', { name: 'Body' });
  return { api, user: userEvent.setup() };
}

const savedBody = (api: ReturnType<typeof fakeApi>) =>
  vi.mocked(api.saveEntry).mock.calls.at(-1)?.[0].body;

it('shows its kind and title, and a new kind changes only that word', async () => {
  const { api, user } = await open(BODY);
  await expectNoViolations();
  await user.click(screen.getByRole('button', { name: 'Settings for Tip' }));
  const dialog = await screen.findByRole('dialog', { name: 'Note or tip settings' });
  expect(within(dialog).getByRole('radio', { name: 'Tip' })).toHaveProperty('checked', true);
  await expectNoViolations();
  await user.click(within(dialog).getByRole('radio', { name: 'Danger' }));
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => {
    expect(savedBody(api)).toBe(BODY.replace(':::tip', ':::danger'));
  });
});

it('can be inserted, and asks for its title', async () => {
  const { api, user } = await open('\n\nBefore.\n');
  await user.click(screen.getByRole('button', { name: /Insert/ }));
  await user.click(await screen.findByRole('menuitem', { name: /^Note or tip/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Note or tip settings' });
  await user.type(within(dialog).getByRole('textbox', { name: /^Title/ }), 'Mind [[the] gap');
  await user.click(within(dialog).getByRole('button', { name: 'Done' }));
  // The cursor is inside the new box, which a key typed must not replace.
  const { editor } = screen.getByRole('textbox', { name: 'Body' }) as unknown as {
    editor: Editor;
  };
  await waitFor(() => {
    expect(editor.isFocused).toBe(true);
    expect(editor.state.selection.$from.node(1).type.name).toMatch(/^vesperTag\d+_aside$/);
  });
  editor.commands.insertContent('It moves.');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => {
    expect(savedBody(api)).toContain(':::note[Mind [the] gap]\nIt moves.\n:::');
  });
});

it('isn’t offered where the site has no such boxes', async () => {
  const { user } = await open('\n\nBefore.\n', playgroundManifest);
  await user.click(screen.getByRole('button', { name: /Insert/ }));
  await screen.findByRole('menuitem', { name: /^Divider|^Table|^Image|^Picture/ });
  expect(screen.queryByRole('menuitem', { name: /^Note or tip/ })).toBeNull();
});
