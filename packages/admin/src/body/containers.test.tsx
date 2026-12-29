// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import type { EntryDocument, Manifest, MarkdocTagManifest } from '@vespercms/core';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import StarterKit from '@tiptap/starter-kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app/App.tsx';
import { expectNoViolations, fakeApi, playgroundManifest } from '../test/helpers.tsx';
import { catalogOf, insertable } from './catalog.ts';
import { insertBlock, newNode, removeBlock } from './commands.ts';
import { SourceBlock, VesperCard, VesperInline, VesperTable, containerTypes } from './nodes.ts';

/*
 * Tags that hold only other blocks, such as columns: a new one starts with
 * content its tag allows (ProseMirror throws on any other), and an error in
 * one part of the studio stays there.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

Object.assign(Range.prototype, {
  getClientRects: () => [],
  getBoundingClientRect: () => new DOMRect(),
});

const TEXT = ['paragraph', 'heading', 'list', 'tag'];
const tag = (name: string, label: string, children: string[], title = false) =>
  ({
    name,
    label,
    selfClosing: false,
    children,
    attributes: title ? [{ name: 'title', types: ['String'], required: true }] : [],
    fields: title ? [{ path: ['title'], kind: 'string', required: true, label: 'Title' }] : [],
  }) as MarkdocTagManifest;

const TAGS = [
  tag('columns', 'Columns', ['tag']),
  tag('column', 'Column', TEXT),
  tag('accordion', 'Accordion', ['tag']),
  tag('accordion-item', 'Accordion section', TEXT, true),
  tag('grid', 'Grid', ['tag']),
  tag('steps', 'Steps', ['list']),
  tag('banner', 'Banner', ['heading']),
  tag('sample', 'Sample', ['fence']),
  tag('rule', 'Rule', ['hr']),
];
const markdoc = playgroundManifest.markdoc;
if (!markdoc) throw new Error('the playground has Markdoc');
const manifest: Manifest = {
  ...playgroundManifest,
  markdoc: { ...markdoc, tags: [...markdoc.tags, ...TAGS] },
};

describe('a new block', () => {
  const catalog = catalogOf(manifest, 'mdoc');
  const containers = containerTypes(catalog);
  const blocks = insertable(catalog).filter((kind) => kind.block !== null);

  it.each(blocks.map((kind) => [kind.label, kind] as const))(
    '%s: starts with content its tag allows',
    (_label, kind) => {
      const editor = new Editor({
        extensions: [
          StarterKit.configure({ underline: false, trailingNode: false }),
          SourceBlock,
          VesperCard,
          VesperInline,
          VesperTable,
          ...containers.extensions,
        ],
      });
      const shape = kind.block ?? 'card';
      expect(() => {
        editor.schema.nodeFromJSON(newNode(kind, shape, containers)).check();
      }).not.toThrow();
      expect(insertBlock(editor, kind, shape, containers)).not.toBeNull();
      editor.state.doc.check();
      editor.destroy();
    },
  );
});

const doc: EntryDocument = {
  collection: 'docs',
  id: 'getting-started',
  path: 'src/content/docs/getting-started.mdoc',
  version: 'v1',
  format: 'mdoc',
  status: 'editable',
  data: { title: 'Getting started', summary: 'Install it.' },
  body: '\n\n',
};

async function open(body: string) {
  const api = fakeApi({ documents: { 'docs/getting-started': { ...doc, body: `\n\n${body}` } } });
  window.location.hash = '#/c/docs/e/getting-started';
  render(<App manifest={manifest} siteName="Playground" api={api} />);
  const text = await screen.findByRole('textbox', { name: 'Body' });
  const editor = (text as unknown as { editor?: Editor }).editor;
  if (!editor) throw new Error('no editor');
  return { api, editor, user: userEvent.setup() };
}

const savedBody = (api: ReturnType<typeof fakeApi>) =>
  vi.mocked(api.saveEntry).mock.calls.at(-1)?.[0].body;

describe('in the studio', () => {
  it('Columns opens as two columns, with the cursor in the first, and saves', async () => {
    const { api, editor, user } = await open('');
    await user.click(screen.getByRole('button', { name: /Insert/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Columns' }));
    await waitFor(() => {
      expect(screen.getAllByRole('group', { name: 'Column' })).toHaveLength(2);
    });
    expect(editor.state.selection.$from.node(2).attrs.name).toBe('column');
    editor.commands.insertContent('Left');
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)?.trim()).toBe(
      '{% columns %}\n{% column %}\nLeft\n{% /column %}\n\n{% column %}\n{% /column %}\n{% /columns %}',
    );
  });

  it('Accordion opens with one section, and asks for its title', async () => {
    const { user } = await open('');
    await user.click(screen.getByRole('button', { name: /Insert/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Accordion' }));
    expect(
      await screen.findByRole('dialog', { name: 'Accordion section settings' }),
    ).toBeInTheDocument();
  });

  it('opens a body whose columns are empty, and keeps them as written', async () => {
    const { editor } = await open('{% columns %}\n{% /columns %}\n\nAfter.\n');
    expect(screen.getByRole('group', { name: 'Columns' })).toBeInTheDocument();
    editor.state.doc.check();
  });

  it('removing the only column leaves columns that still save', async () => {
    const { api, editor, user } = await open(
      '{% columns %}\n{% column %}\nOnly\n{% /column %}\n{% /columns %}\n\nAfter.\n',
    );
    act(() => {
      removeBlock(editor, 1);
    });
    editor.state.doc.check();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe('\n\n{% columns %}\n{% /columns %}\n\nAfter.\n');
  });

  it('an error while drawing the body stays there, and the text is kept', async () => {
    const { editor, user } = await open('First.\n');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    editor.commands.insertContentAt(0, 'Typed before. ');
    // The toolbar asks this as it draws.
    const broken = vi.spyOn(editor, 'isActive').mockImplementation(() => {
      throw new Error('broken');
    });
    editor.commands.insertContentAt(1, '!');
    expect(await screen.findByText(/The writing view stopped working/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    await expectNoViolations();
    broken.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Open it again' }));
    expect(await screen.findByRole('textbox', { name: 'Body' })).toHaveTextContent('Typed before.');
  });
});
