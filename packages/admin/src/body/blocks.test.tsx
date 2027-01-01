// @vitest-environment jsdom
import type { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { EntryDocument, FieldModel, SaveRequest } from '@vespercms/core';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dragFrom, layOutLists, rowTop } from '../test/drag.ts';
import { expectNoViolations, fakeApi, playgroundManifest, renderStudio } from '../test/helpers.tsx';

/*
 * Markdoc tags and MDX components in the writing view (spec §6.5.1,
 * §6.5.2): named groups with settings, every action by keyboard, the "/"
 * list as a combobox, and a body the site couldn't build is never saved.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

// jsdom has no layout; ProseMirror asks for rectangles when it scrolls to the selection.
Object.assign(Range.prototype, {
  getClientRects: () => [],
  getBoundingClientRect: () => new DOMRect(),
});

const BODY = [
  '{% $product.name %} builds its editor from your content collections. {% .lead %}',
  '{% if $product.beta %}\nThis is a beta.\n{% else /%}\nThis release is stable.\n{% /if %}',
  'The {% abbr title="content management system" %}CMS{% /abbr %} appears.',
  '{% callout type="tip" title="Before you start" %}\nYou’ll need:\n\n- Astro 6 or 7\n{% /callout %}',
  '{% youtube id="VsprDemo001" title="A tour" /%}',
  '{% partial file="_support-hours.mdoc" /%}',
].join('\n\n');

const doc: EntryDocument = {
  collection: 'docs',
  id: 'getting-started',
  path: 'src/content/docs/getting-started.mdoc',
  version: 'v1',
  format: 'mdoc',
  status: 'editable',
  data: { title: 'Getting started', summary: 'Install it.' },
  body: `\n\n${BODY}\n`,
};

const PARTIALS = ['src/content/docs/_support-hours.mdoc', 'src/content/docs/getting-started.mdoc'];

function setup(entry: EntryDocument = doc) {
  const api = fakeApi({
    documents: { [`${entry.collection}/${entry.id}`]: entry },
    partials: PARTIALS,
  });
  renderStudio(`#/c/${entry.collection}/e/${entry.id}`, { api });
  return { api, user: userEvent.setup() };
}

async function editorOf(): Promise<Editor> {
  const body = await screen.findByRole('textbox', { name: 'Body' });
  const editor = (body as unknown as { editor?: Editor }).editor;
  if (!editor) throw new Error('no editor');
  return editor;
}

/** Position of the first node whose type starts with `type` and whose attributes match. */
function findNode(
  editor: Editor,
  type: string,
  match: (attrs: Record<string, unknown>) => boolean = () => true,
) {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found === -1 && node.type.name.startsWith(type) && match(node.attrs)) found = pos;
    return found === -1;
  });
  if (found === -1) throw new Error(`no ${type}`);
  return found;
}

function selectNode(editor: Editor, pos: number) {
  act(() => {
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
    editor.view.focus();
  });
}

function cursorAt(editor: Editor, pos: number) {
  act(() => {
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
    editor.view.focus();
  });
}

/** The body the last save sent, without the line breaks after the frontmatter. */
function savedBody(api: ReturnType<typeof setup>['api']): string {
  const request: SaveRequest | undefined = api.saveEntry.mock.calls.at(-1)?.[0];
  return (request?.body ?? '').replace(/^\n+/, '');
}

describe('Markdoc tags in the writing view', () => {
  it('shows tags as named groups with Settings buttons, chips by name, and passes axe', async () => {
    setup();
    await editorOf();
    expect(screen.getByRole('group', { name: 'Callout · Tip' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'YouTube video · A tour' })).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'Shared text · _support-hours.mdoc' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'Conditional content · shown when $product.beta' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Otherwise' })).toBeInTheDocument();
    expect(screen.getByText('Abbreviation · CMS')).toBeInTheDocument();
    expect(screen.getByText('{% $product.name %}')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings for Callout' })).toBeInTheDocument();
    // Out of the Tab order: Enter on a selected block is the keyboard's way in.
    expect(screen.getByRole('button', { name: 'Settings for YouTube video' })).toHaveAttribute(
      'tabindex',
      '-1',
    );
    await expectNoViolations();
  });

  it('marks nothing non-editable inside a chip, so ⌘← and ⌘→ can move past it', async () => {
    setup();
    await editorOf();
    // ProseMirror makes the chip's own element non-editable. A second
    // non-editable element inside looks to it like a widget to step over,
    // which stopped ⌘← and ⌘→ beside a chip at either end of a line
    // (DECISIONS.md); the e2e test presses the keys on a Mac.
    const chip = screen.getByText('Abbreviation · CMS').closest('.node-vesperInline');
    expect(chip).not.toBeNull();
    expect(chip?.querySelectorAll('[contenteditable]')).toHaveLength(0);
  });

  it('by keyboard: Escape selects the frame, Enter opens its settings, a change rewrites only the opening', async () => {
    const { api, user } = setup();
    const editor = await editorOf();
    const callout = findNode(editor, 'vesperTag', (a) => a.name === 'callout');
    cursorAt(editor, callout + 3);
    await user.keyboard('{Escape}');
    expect(
      await screen.findByText('Callout selected. Press Enter for its settings.'),
    ).toBeInTheDocument();
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Callout settings' });
    // Focus starts on the chosen option, as Tab would put it.
    await waitFor(() => {
      expect(within(dialog).getByRole('radio', { name: 'Tip' })).toHaveFocus();
    });
    await user.keyboard('{ArrowLeft}');
    expect(within(dialog).getByRole('radio', { name: 'Warning' })).toBeChecked();
    await expectNoViolations();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe(`${BODY.replace('type="tip"', 'type="warning"')}\n`);
  });

  /** A FAQ tag whose `items` attribute is a list of objects, from a schema hint, in the body. */
  function withFaq() {
    const manifest = structuredClone(playgroundManifest);
    const items: FieldModel = {
      path: ['items'],
      kind: 'array',
      label: 'Questions',
      required: true,
      inferredWidget: 'repeater',
      children: [
        {
          path: ['items', '[]'],
          kind: 'object',
          label: 'Item',
          required: true,
          inferredWidget: 'group',
          children: [
            {
              path: ['items', '[]', 'question'],
              kind: 'string',
              label: 'Question',
              required: true,
            },
            { path: ['items', '[]', 'answer'], kind: 'string', label: 'Answer', required: true },
          ],
        },
      ],
    };
    manifest.markdoc?.tags.push({
      name: 'faq',
      label: 'FAQ',
      selfClosing: true,
      attributes: [{ name: 'items', types: ['Array'], required: true }],
      fields: [items],
    });
    const faq = [
      '{% faq items=[',
      '  { question: "Open late?", answer: "Until ten." },',
      '  { question: "Parking?", answer: "Behind the library." }',
      '] /%}',
    ].join('\n');
    const api = fakeApi({
      documents: { 'docs/getting-started': { ...doc, body: `\n\n${faq}\n` } },
      partials: PARTIALS,
    });
    renderStudio('#/c/docs/e/getting-started', { api, manifest });
    return { api, faq };
  }

  it('picks an image and an entry in a tag’s settings: a path from the site’s root, and an ID', async () => {
    const manifest = structuredClone(playgroundManifest);
    const photo: FieldModel = {
      path: ['photo'],
      kind: 'object',
      label: 'Photo',
      required: false,
      widget: 'image',
      widgetOptions: { path: 'root' },
      children: [
        { path: ['photo', 'src'], kind: 'image', label: 'Src', required: true },
        { path: ['photo', 'alt'], kind: 'string', label: 'Alt', required: true },
        { path: ['photo', 'decorative'], kind: 'boolean', label: 'Decorative', required: false },
      ],
    };
    const person: FieldModel = {
      path: ['person'],
      kind: 'reference',
      label: 'Person',
      required: false,
      inferredWidget: 'reference',
      reference: { collection: 'authors' },
    };
    manifest.markdoc?.tags.push({
      name: 'profile',
      label: 'Profile',
      selfClosing: true,
      attributes: [
        { name: 'photo', types: ['Object'], required: false },
        { name: 'person', types: ['String'], required: false },
      ],
      fields: [photo, person],
    });
    const api = fakeApi({
      documents: { 'docs/getting-started': { ...doc, body: '\n\n{% profile /%}\n' } },
      entries: {
        authors: [{ id: 'ada', path: 'x', title: 'Ada Moreno', status: 'editable', fields: {} }],
      },
      media: [{ path: 'src/assets/docs/barn.jpg', size: 1000, hash: 'd'.repeat(64), usedBy: [] }],
      partials: PARTIALS,
    });
    renderStudio('#/c/docs/e/getting-started', { api, manifest });
    const user = userEvent.setup();
    const editor = await editorOf();
    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => a.name === 'profile'),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Profile settings' });
    await user.click(within(dialog).getByRole('button', { name: 'Choose image' }));
    const picker = await screen.findByRole('dialog', { name: 'Choose an image' });
    await user.click(await within(picker).findByRole('button', { name: /barn\.jpg/ }));
    await user.type(await within(dialog).findByRole('textbox', { name: /Alt/ }), 'A red barn');
    await user.click(within(dialog).getByRole('combobox', { name: /Person/ }));
    await user.click(await screen.findByRole('option', { name: 'Ada Moreno' }));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe(
      '{% profile photo={src: "/src/assets/docs/barn.jpg", alt: "A red barn"} person="ada" /%}\n',
    );
  });

  it('edits a list attribute shaped by a schema hint as rows, and saves only the changed item’s line', async () => {
    const { api, faq } = withFaq();
    const user = userEvent.setup();
    const editor = await editorOf();
    // A self-closing tag is a card.
    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => a.name === 'faq'),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'FAQ settings' });
    const parking = within(dialog).getByRole('button', { name: 'Parking?, Behind the library.' });
    await user.click(parking);
    const answer = within(within(dialog).getByRole('group', { name: 'Parking?' })).getByRole(
      'textbox',
      { name: 'Answer' },
    );
    await user.clear(answer);
    await user.type(answer, 'In the garage.');
    await expectNoViolations();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe(
      `${faq.replace(
        '  { question: "Parking?", answer: "Behind the library." }',
        '  {question: "Parking?", answer: "In the garage."}',
      )}\n`,
    );
  });

  it('keeps YAML that can’t be read when its settings are closed, and loses it only when told to', async () => {
    const manifest = structuredClone(playgroundManifest);
    manifest.markdoc?.tags.push({
      name: 'chart',
      label: 'Chart',
      selfClosing: true,
      attributes: [{ name: 'data', types: ['Object'], required: false }],
      fields: [
        {
          path: ['data'],
          kind: 'unknown',
          label: 'Data',
          required: false,
          widget: 'raw',
          inferredWidget: 'raw',
          unknownReason: 'record',
        },
      ],
    });
    const api = fakeApi({
      documents: { 'docs/getting-started': { ...doc, body: '\n\n{% chart data={a: 1} /%}\n' } },
      partials: PARTIALS,
    });
    renderStudio('#/c/docs/e/getting-started', { api, manifest });
    const user = userEvent.setup();
    const editor = await editorOf();
    const open = async () => {
      selectNode(editor, findNode(editor, 'vesperCard'));
      await user.keyboard('{Enter}');
      const dialog = await screen.findByRole('dialog', { name: 'Chart settings' });
      return { dialog, data: within(dialog).getByRole('textbox', { name: /^Data/ }) };
    };
    // In one step: an empty box is a value of its own, which clears the setting.
    const retype = (box: HTMLElement, text: string) => {
      fireEvent.change(box, { target: { value: text } });
    };

    const { dialog, data } = await open();
    retype(data, 'a: [2');
    // Ctrl+S mustn't say all of it was saved.
    await user.keyboard('{Control>}s{/Control}');
    expect(api.saveEntry).not.toHaveBeenCalled();
    for (const close of [
      () => user.click(within(dialog).getByRole('button', { name: 'Done' })),
      () => user.click(within(dialog).getByRole('button', { name: 'Close' })),
      () => user.keyboard('{Escape}'),
    ]) {
      await close();
      expect(dialog).toBeInTheDocument();
      expect(data).toHaveValue('a: [2');
      expect(data).toHaveFocus();
    }
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/closing now would lose it/);
    await expectNoViolations();

    // Once it reads, it closes as ever.
    retype(data, 'a: [2]');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    const again = await open();
    retype(again.data, 'a: [3');
    await user.click(within(again.dialog).getByRole('button', { name: 'Done' }));
    await user.click(within(again.dialog).getByRole('button', { name: 'Close without it' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe('{% chart data={a: [2]} /%}\n');
  });

  it('keeps a condition that can’t be read when its settings are closed', async () => {
    const { user } = setup();
    const editor = await editorOf();
    selectNode(
      editor,
      findNode(editor, '', (a) => String(a.open).startsWith('{% if')),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Conditional content' });
    const when = within(dialog).getByRole('textbox', { name: 'Shown when' });
    await user.clear(when);
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(when).toHaveFocus();
    await user.type(when, '$product.stable');
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('drags a list attribute’s row in the tag’s settings, and saves the items moved as written', async () => {
    layOutLists();
    const { api } = withFaq();
    const user = userEvent.setup();
    const editor = await editorOf();
    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => a.name === 'faq'),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'FAQ settings' });
    const list = within(dialog).getByRole('list');
    const [open, parking] = list.querySelectorAll(':scope > li');
    const handle = parking?.querySelector('[draggable="true"]');
    if (!open || !handle) throw new Error('no rows');
    // Above the middle of the first row.
    const drag = await dragFrom(handle, open, rowTop(0) + 5);
    drag.drop();
    expect(within(dialog).getByText('Moved Parking? to position 1 of 2.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    // Each item keeps its own text; only the comma between them stays where it was.
    expect(savedBody(api)).toBe(
      `${[
        '{% faq items=[',
        '  { question: "Parking?", answer: "Behind the library." },',
        '  { question: "Open late?", answer: "Until ten." }',
        '] /%}',
      ].join('\n')}\n`,
    );
  });

  it('moves and removes a tag from its settings, by keyboard alone', async () => {
    const { api, user } = setup();
    const editor = await editorOf();
    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => a.name === 'youtube'),
    );
    await user.keyboard('{Enter}');
    let dialog = await screen.findByRole('dialog', { name: 'YouTube video settings' });
    await user.click(within(dialog).getByRole('button', { name: 'Move up' }));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalledTimes(1);
    });
    const youtube = '{% youtube id="VsprDemo001" title="A tour" /%}';
    const callout = BODY.slice(BODY.indexOf('{% callout'), BODY.indexOf('{% /callout %}') + 14);
    expect(savedBody(api)).toBe(
      `${BODY.replace(`${callout}\n\n${youtube}`, `${youtube}\n\n${callout}`)}\n`,
    );

    // Alt+Down moves it back; then Remove takes it out.
    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => a.name === 'youtube'),
    );
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => a.name === 'youtube'),
    );
    await user.keyboard('{Enter}');
    dialog = await screen.findByRole('dialog', { name: 'YouTube video settings' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalledTimes(2);
    });
    expect(savedBody(api)).toBe(`${BODY.replace(`${youtube}\n\n`, '')}\n`);
  });

  it('opens with the caret in the first text, so Insert is offered before the body has had focus', async () => {
    setup();
    const editor = await editorOf();
    // The body ends with a partial, which the editor once opened selected: outlined, with no Insert.
    expect(await screen.findByRole('button', { name: /Insert/ })).toBeInTheDocument();
    expect(editor.isFocused).toBe(false);
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.selection.$from.parent.textContent).toMatch(/builds its editor/);
    expect(document.querySelector('.ProseMirror-selectednode')).toBeNull();
  });

  it('Ctrl+End reaches the block that ends the body, and Ctrl+Home the text’s start', async () => {
    const { user } = setup();
    const editor = await editorOf();
    cursorAt(editor, 5);
    // The browser's own move can't land on a block, and left the caret where it was.
    await user.keyboard('{Control>}{End}{/Control}');
    expect(
      await screen.findByText('Shared text selected. Press Enter for its settings.'),
    ).toBeInTheDocument();
    await user.keyboard('{Control>}{Home}{/Control}');
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.selection.from).toBe(1);
  });

  it('inserts a tag from the toolbar and opens its settings; a missing required attribute blocks saving', async () => {
    const { api, user } = setup();
    const editor = await editorOf();
    // An empty line at the end of the body.
    cursorAt(editor, editor.state.doc.content.size);
    act(() => {
      editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'paragraph' });
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    });
    await user.click(screen.getByRole('button', { name: /Insert/ }));
    await user.click(await screen.findByRole('menuitem', { name: /^YouTube video/ }));
    let dialog = await screen.findByRole('dialog', { name: 'YouTube video settings' });
    expect(within(dialog).getByText('Video ID is required.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(dialog).getByRole('textbox', { name: /Video ID/ })).toHaveFocus();
    });
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    // The card says what's missing, inline.
    expect(
      within(screen.getByRole('group', { name: 'YouTube video' })).getByText(
        'YouTube video: Video ID is required.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    const summary = await screen.findByRole('alert');
    expect(summary).toHaveTextContent('The entry wasn’t saved');
    expect(summary).toHaveTextContent('YouTube video: Video ID is required.');
    expect(summary).toHaveTextContent('YouTube video: Title is required.');
    expect(api.saveEntry).not.toHaveBeenCalled();

    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => String(a.source).startsWith('{% youtube /%}')),
    );
    await user.keyboard('{Enter}');
    dialog = await screen.findByRole('dialog', { name: 'YouTube video settings' });
    await user.type(within(dialog).getByRole('textbox', { name: /Video ID/ }), 'abc');
    await user.type(within(dialog).getByRole('textbox', { name: /^Title/ }), 'T');
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe(`${BODY}\n\n{% youtube id="abc" title="T" /%}\n`);
  });

  it('the "/" list is a combobox over the text, filtered to what fits there', async () => {
    const { user } = setup();
    const editor = await editorOf();
    const body = screen.getByRole('textbox', { name: 'Body' });
    act(() => {
      editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'paragraph' });
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
      editor.view.focus();
    });
    const from = editor.state.selection.from;
    act(() => {
      editor.view.someProp('handleTextInput', (f) =>
        f(editor.view, from, from, '/', () => editor.state.tr.insertText('/', from, from)),
      );
    });
    const combobox = screen.getByRole('combobox', { name: 'Body' });
    expect(combobox).toBe(body);
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    const listbox = screen.getByRole('listbox', { name: 'Insert a block' });
    expect(combobox).toHaveAttribute('aria-controls', listbox.id);
    expect(
      within(listbox)
        .getAllByRole('group')
        .map((group) => [
          group.getAttribute('aria-label'),
          ...within(group)
            .getAllByRole('option')
            .map((o) => o.firstChild?.textContent),
        ]),
    ).toEqual([
      ['Text and layout', 'Abbreviation (in this line)', 'Callout', 'Form', 'Shared text', 'Table'],
      ['Pictures and video', 'Picture gallery', 'YouTube video'],
    ]);
    // What it does is read with its name.
    expect(
      within(listbox).getByRole('option', {
        name: /^Callout ?A box for a note, a warning or a tip\.$/,
      }),
    ).toBeInTheDocument();
    expect(combobox).toHaveAttribute(
      'aria-activedescendant',
      within(listbox).getAllByRole('option')[0]?.id,
    );
    await user.keyboard('{ArrowDown}');
    expect(combobox).toHaveAttribute(
      'aria-activedescendant',
      within(listbox).getAllByRole('option')[1]?.id,
    );
    await expectNoViolations();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Body' })).toBe(body);
  });

  it('offers a part only inside its whole', async () => {
    const markdoc = playgroundManifest.markdoc;
    if (!markdoc) throw new Error('no tags');
    renderStudio(`#/c/docs/e/${doc.id}`, {
      api: fakeApi({ documents: { [`docs/${doc.id}`]: doc }, partials: PARTIALS }),
      manifest: {
        ...playgroundManifest,
        markdoc: {
          ...markdoc,
          tags: markdoc.tags.map((tag) =>
            tag.name === 'abbr' ? { ...tag, inside: ['callout'] } : tag,
          ),
        },
      },
    });
    const user = userEvent.setup();
    const editor = await editorOf();
    const names = async () => {
      await user.click(await screen.findByRole('button', { name: /^Insert/ }));
      const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
      await user.keyboard('{Escape}');
      return items.join(' ');
    };
    cursorAt(editor, 1);
    expect(await names()).not.toContain('Abbreviation');
    const callout = findNode(editor, 'vesperTag', (a) => a.name === 'callout');
    cursorAt(editor, callout + 3);
    expect(await names()).toContain('Abbreviation');
  });

  it('inside a callout, offers only what the callout may hold', async () => {
    setup();
    const editor = await editorOf();
    const callout = findNode(editor, 'vesperTag', (a) => a.name === 'callout');
    cursorAt(editor, callout + 3);
    const from = editor.state.selection.from;
    act(() => {
      editor.commands.splitBlock();
      editor.view.someProp('handleTextInput', (f) =>
        f(editor.view, from + 2, from + 2, '/', () =>
          editor.state.tr.insertText('/', from + 2, from + 2),
        ),
      );
    });
    const listbox = screen.getByRole('listbox', { name: 'Insert a block' });
    // A callout holds paragraphs and lists: no block tags, only inline ones.
    expect(
      within(listbox)
        .getAllByRole('option')
        .map((o) => o.firstChild?.textContent),
    ).toEqual(['Abbreviation (in this line)', 'Person (in this line)']);
  });

  it('edits a variable as raw text, and keeps every other byte', async () => {
    const { api, user } = setup();
    const editor = await editorOf();
    selectNode(
      editor,
      findNode(editor, 'vesperInline', (a) => a.source === '{% $product.name %}'),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Edit variable as text' });
    const field = within(dialog).getByRole('textbox', { name: 'Variable' });
    await user.clear(field);
    await user.type(field, '{{% $product.tier %}');
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe(`${BODY.replace('$product.name', '$product.tier')}\n`);
  });
});

describe('a block’s pictures', () => {
  const GALLERY = (count: number) =>
    `{% pictures items=[${Array.from({ length: count }, (_, i) => `{image: {src: "/src/assets/p${String(i)}.jpg", alt: "Picture ${String(i)}"}}`).join(', ')}] /%}`;

  function open(body: string, preview?: string | false) {
    const markdoc = playgroundManifest.markdoc;
    if (!markdoc) throw new Error('no tags');
    const entry = { ...doc, body: `\n${body}\n` };
    const api = fakeApi({ documents: { [`docs/${doc.id}`]: entry }, partials: PARTIALS });
    renderStudio(`#/c/docs/e/${doc.id}`, {
      api,
      manifest: {
        ...playgroundManifest,
        markdoc: {
          ...markdoc,
          tags: markdoc.tags.map((tag) => (preview === undefined ? tag : { ...tag, preview })),
        },
      },
    });
    return api;
  }

  it('show in the block with nothing configured, by their alt text', async () => {
    const api = open(GALLERY(2));
    await editorOf();
    const block = screen.getByRole('group', { name: 'Picture gallery' });
    expect(await within(block).findByRole('img', { name: 'Picture 0' })).toBeInTheDocument();
    expect(within(block).getByRole('img', { name: 'Picture 1' })).toBeInTheDocument();
    expect(api.fileUrl).toHaveBeenCalledWith('src/assets/p0.jpg');
    await expectNoViolations();
  });

  it('stop at six, and say how many more there are', async () => {
    open(GALLERY(8));
    await editorOf();
    const block = screen.getByRole('group', { name: 'Picture gallery' });
    await waitFor(() => {
      expect(within(block).getAllByRole('img')).toHaveLength(6);
    });
    expect(within(block).getByText('and 2 more')).toBeInTheDocument();
  });

  it('a file that can’t be shown is named', async () => {
    open('{% pictures items=[{image: {src: "/src/assets/gone.jpg"}}] /%}');
    await editorOf();
    const block = screen.getByRole('group', { name: 'Picture gallery' });
    await waitFor(() => {
      expect(block.querySelector('img')).not.toBeNull();
    });
    const img = block.querySelector('img');
    if (img) fireEvent.error(img);
    expect(within(block).getByText('Image: gone.jpg')).toBeInTheDocument();
  });

  it('are left out where the site says `preview: false`', async () => {
    open(GALLERY(1), false);
    await editorOf();
    const block = screen.getByRole('group', { name: 'Picture gallery' });
    expect(within(block).queryByText(/Image:/)).not.toBeInTheDocument();
    expect(block.querySelector('img')).toBeNull();
  });

  it('come from a text setting, in a frame too, when the site’s `preview` names it', async () => {
    open('{% callout title="/photos/barn.jpg" %}\nWords.\n{% /callout %}', 'title');
    await editorOf();
    const block = screen.getByRole('group', { name: 'Callout · Note' });
    await waitFor(() => {
      expect(block.querySelector('img')).not.toBeNull();
    });
  });
});

describe('MDX components', () => {
  const page: EntryDocument = {
    collection: 'pages',
    id: 'campus-life',
    path: 'src/content/pages/campus-life.mdx',
    version: 'v1',
    format: 'mdx',
    status: 'editable',
    data: { title: 'Campus life' },
    body: '\nimport Gallery from \'../../components/Gallery.astro\';\n\nBusy afternoons.\n\n<Callout type="tip" title="Visiting?">\n  Tours leave at 10 and 2.\n</Callout>\n\n<Gallery caption="A year" items={[\'a\']} />\n',
  };

  it('shows a declared component as a frame with props from its schema, and an undeclared one as protected', async () => {
    const { api, user } = setup(page);
    const editor = await editorOf();
    expect(screen.getByRole('group', { name: 'Callout · Tip' })).toBeInTheDocument();
    expect(screen.getByText(/^Component, kept as written/)).toBeInTheDocument();
    selectNode(
      editor,
      findNode(editor, 'vesperTag', (a) => a.name === 'Callout'),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'Callout settings' });
    // Note is the schema's default: choosing it takes the prop out of the tag.
    await user.click(within(dialog).getByRole('radio', { name: 'Note' }));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(savedBody(api)).toBe(
      (page.body ?? '')
        .replace(/^\n+/, '')
        .replace('<Callout type="tip" title="Visiting?">', '<Callout title="Visiting?">'),
    );
  });
});

describe('leaving the editor', () => {
  it('closing a block’s settings and leaving at once leaves nothing running', async () => {
    const { user } = setup();
    const editor = await editorOf();
    selectNode(
      editor,
      findNode(editor, 'vesperCard', (a) => a.name === 'youtube'),
    );
    await user.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: 'YouTube video settings' });
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    // Leave before the editor takes the block's selection back (it waits up
    // to 500 ms for focus). A late callback touching the destroyed editor
    // throws, and Vitest fails the run on that unhandled error.
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(editor.isDestroyed).toBe(true);
  });
});
