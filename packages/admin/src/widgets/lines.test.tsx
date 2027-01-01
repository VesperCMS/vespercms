// @vitest-environment jsdom
import { getSchema, type Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import type { EntryDocument, EntrySummary, FieldModel, InlineLink } from '@vespercms/core';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EntryList } from '../app/entry-lists.ts';
import { entryRenamed } from '../app/entries-changed.ts';
import { referencesIn } from '../linked/references.ts';
import { expectNoViolations, fakeApi, renderStudio } from '../test/helpers.tsx';
import { choicesFor, oneOf, sourceFor, typedAt, type LinkKind } from './link-places.ts';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

// jsdom has no layout; ProseMirror asks for rectangles when it scrolls to the selection.
Object.assign(Range.prototype, {
  getClientRects: () => [],
  getBoundingClientRect: () => new DOMRect(),
});

const PRODUCT: InlineLink = {
  collection: 'products',
  saveAs: '[[product:{id}|{text}]]',
  text: 'words',
};
const product: LinkKind = { link: PRODUCT, label: 'Affiliate link', collection: undefined };
const term: LinkKind = {
  link: { collection: 'terms', saveAs: '{% term id="{id}" /%}' },
  label: 'Term',
  collection: undefined,
};

const entry = (id: string, title: string, words?: string) =>
  ({ id, title, fields: words ? { words } : {} }) as unknown as EntrySummary;
const whisk = entry('whisk', 'Balloon whisk', 'whisk');
const lists = new Map<string, EntryList>([
  [
    'products',
    {
      entries: [
        entry('large-pot', 'Large pot'),
        entry('pot-holder', 'Oven mitts'),
        entry('potholder', 'Pot holder'),
        whisk,
        entry('not|linkable', 'Pot, unlinkable'),
      ],
      complete: true,
      loading: false,
    },
  ],
]);

describe('a field’s links', () => {
  it('offer entries by title, then by the words they show, then by short name', () => {
    const titles = (query: string) =>
      choicesFor([product], lists, query).map((one) => one.entry.title);
    expect(titles('pot')).toEqual(['Pot holder', 'Large pot', 'Oven mitts']);
    expect(titles('WHISK')).toEqual(['Balloon whisk']);
    expect(titles('')).toHaveLength(4);
  });

  it('write words down only where they aren’t the entry’s own', () => {
    expect(sourceFor(PRODUCT, whisk)).toBe('[[product:whisk]]');
    expect(sourceFor(PRODUCT, whisk, ' whisk ')).toBe('[[product:whisk]]');
    expect(sourceFor(PRODUCT, whisk, 'small whisk')).toBe('[[product:whisk|small whisk]]');
    expect(sourceFor(term.link, whisk, 'small whisk')).toBe('{% term id="whisk" /%}');
  });

  it('are called what the site calls them', () => {
    expect(oneOf([product])).toBe('an affiliate link');
    expect(oneOf([{ ...product, label: 'FAQ' }])).toBe('a FAQ');
    expect(oneOf([product, term])).toBe('a link');
  });
});

describe('typing for a link', () => {
  const schema = getSchema([StarterKit]);
  const typed = (text: string, kinds: readonly LinkKind[] = [product, term], code = false) => {
    const marks = code ? [schema.mark('code')] : [];
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, text ? [schema.text(text, marks)] : []),
    ]);
    const state = EditorState.create({ doc, selection: TextSelection.atEnd(doc) });
    const found = typedAt(state, kinds);
    return found && { query: found.query, from: found.from, kinds: found.kinds.length };
  };

  it('starts at an "@" that begins a word', () => {
    expect(typed('1 cup @')).toEqual({ query: '', from: 7, kinds: 2 });
    expect(typed('1 cup (@large po')).toEqual({ query: 'large po', from: 8, kinds: 2 });
    expect(typed('me@example.com')).toBeNull();
    expect(typed('3 @ 20 minutes')).toBeNull();
    expect(typed('@whisk', [product], true)).toBeNull();
    expect(typed('@whisk', [])).toBeNull();
  });

  it('starts at the site’s own brackets too, and reads past its prefix', () => {
    expect(typed('a [[')).toMatchObject({ query: '', kinds: 1 });
    expect(typed('a [[prod')).toMatchObject({ query: '' });
    expect(typed('a [[product:whi')).toMatchObject({ query: 'whi', from: 3 });
    expect(typed('a [[whi')).toMatchObject({ query: 'whi' });
    expect(typed('a [[whi', [term])).toBeNull();
  });
});

it('links in text are among what an entry refers to', () => {
  const field: FieldModel = {
    path: ['rows'],
    kind: 'array',
    required: false,
    label: 'Rows',
    children: [
      {
        path: ['rows', '[]'],
        kind: 'string',
        required: true,
        label: 'Row',
        widget: 'markdown',
        widgetOptions: { inline: true, links: [PRODUCT] },
      },
    ],
  };
  expect(referencesIn([field], { rows: ['A [[product:whisk|one]]', 'No links'] })).toEqual([
    { collection: 'products', id: 'whisk' },
  ]);
});

const NOTES = [
  'Ask [[person:ada]] first.',
  'Then `[[person:ada]]` as code.',
  'Or [[person:gone]].',
];

const event: EntryDocument = {
  collection: 'events',
  id: 'open-day',
  path: 'src/content/events/open-day.md',
  version: 'v1',
  format: 'md',
  status: 'editable',
  data: {
    title: 'Open day',
    summary: 'Come and see.',
    startsAt: { $date: '2026-11-07T19:00:00.000Z' },
    goodToKnow: NOTES,
  },
  body: '\n',
};

describe('a list of lines', () => {
  const setup = async () => {
    const api = fakeApi({
      documents: { 'events/open-day': event },
      entries: { authors: [entry('ada', 'Ada Moreno')] },
    });
    renderStudio('#/c/events/e/open-day', { api });
    await waitFor(
      () => {
        expect(line(1)).toHaveTextContent('Ask Ada Moreno first.');
      },
      { timeout: 5000 },
    );
    return api;
  };
  const line = (number: number) =>
    screen.getByRole('textbox', { name: `Good to know ${String(number)}` });
  const saved = (api: ReturnType<typeof fakeApi>) =>
    (api.saveEntry.mock.lastCall?.[0] as { data: { goodToKnow?: string[] } }).data.goodToKnow;

  it('shows links by name under one toolbar, and says which are missing', async () => {
    await setup();
    expect(screen.getAllByRole('toolbar', { name: 'Formatting for Good to know' })).toHaveLength(1);
    // A link inside code is code to Markdown, so that line keeps its text as it is.
    expect(line(2).tagName).toBe('TEXTAREA');
    expect(line(3)).toHaveTextContent('Or gone (not found).');
    await expectNoViolations();
  });

  it('follows an entry renamed while it’s open, and saves the new name', async () => {
    const api = await setup();
    act(() => {
      entryRenamed({ collection: 'authors', from: 'ada', to: 'ada-moreno' });
    });
    await waitFor(() => {
      expect(line(1)).toHaveTextContent('Ask ada-moreno');
    });
    // Typing in it must not put the old name back.
    act(() => {
      (line(1) as unknown as { editor: Editor }).editor.commands.insertContentAt(1, 'So: ');
    });
    await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(saved(api)?.[0]).toBe('So: Ask [[person:ada-moreno]] first.');
  });

  it('keeps an empty line at the end on the screen only', async () => {
    const api = await setup();
    await userEvent.click(screen.getByRole('button', { name: 'Add good to know' }));
    await waitFor(() => {
      expect(line(4)).toHaveFocus();
    });
    await userEvent.type(screen.getByRole('textbox', { name: 'Title' }), '!');
    await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    expect(saved(api)).toEqual(NOTES);
  });
});
