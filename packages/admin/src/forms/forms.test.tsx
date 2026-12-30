// @vitest-environment jsdom
import type { FormDocument, FormSummary } from '@vespercms/core';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dragFrom, layOutLists, rowTop } from '../test/drag.ts';
import { expectNoViolations, fakeApi, renderStudio } from '../test/helpers.tsx';

/*
 * The Forms screen in local mode, over a fake API: what's sent to be saved,
 * and what the keyboard, the pointer and a screen reader get. Drafts,
 * publishing and who may be here are cloud/forms-builder.spec.ts's.
 */

const forms: FormSummary[] = [
  {
    name: 'room',
    title: 'Book a room',
    questions: 3,
    source: 'file',
    path: 'src/forms/room.yaml',
  },
  { name: 'contact', title: 'Contact us', questions: 4, source: 'code' },
];
const room: FormDocument = {
  name: 'room',
  path: 'src/forms/room.yaml',
  version: 'v1',
  file: {
    title: 'Book a room',
    questions: [
      { name: 'name', label: 'Your name', kind: 'text', required: true },
      { name: 'day', label: 'Which day?', kind: 'date' },
      { name: 'room', label: 'Room', kind: 'radio', choices: ['Large', 'Small'] },
    ],
  },
  usedBy: [],
};
const open = (hash = '#/forms/f/room', doc = room) => {
  const api = fakeApi({ forms, formDocuments: { room: doc } });
  renderStudio(hash, { api });
  return api;
};
const saved = (api: ReturnType<typeof fakeApi>) =>
  (api.saveForm.mock.calls.at(-1)?.[0] as { file: FormDocument['file'] }).file;
const row = (name: RegExp) => screen.findByRole('button', { name });
const names = () =>
  [...document.querySelectorAll('[data-question] h3')].map(
    (one) => one.querySelector('.font-semibold')?.textContent,
  );

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the forms of a site', () => {
  it('lists them, and says which are in the site’s code', async () => {
    open('#/forms');
    const made = await screen.findByRole('link', { name: /^Book a room/ });
    expect(made).toHaveAttribute('href', '#/forms/f/room');
    expect(made).toHaveTextContent('3 questions');
    expect(screen.getByRole('link', { name: /^Contact us/ })).toHaveTextContent(
      '4 questions · from the site’s code',
    );
    expect(screen.getByRole('link', { name: 'New form' })).toHaveAttribute('href', '#/forms/new');
  });

  it('opens one in the site’s code read only', async () => {
    open('#/forms/f/contact');
    expect(await screen.findByText(/A developer wrote this form/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a question' })).toBeNull();
  });
});

describe('the builder', () => {
  it('saves a new form once it has a name, and says what’s missing before', async () => {
    const user = userEvent.setup();
    const api = open('#/forms/new');
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(api.saveForm).not.toHaveBeenCalled();
    const problems = await screen.findByRole('alert');
    expect(problems).toHaveFocus();
    await user.click(
      within(problems).getByRole('link', { name: 'Form name: Give the form a name.' }),
    );
    const title = screen.getByRole('textbox', { name: 'Form name' });
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    await user.type(title, 'Ask a librarian');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.saveForm).toHaveBeenCalledWith(
      expect.objectContaining({ name: null, version: null }),
    );
    expect(saved(api)).toMatchObject({
      title: 'Ask a librarian',
      confirmation: { emailField: 'email' },
    });
    await waitFor(() => {
      expect(window.location.hash).toBe('#/forms/f/new-form');
    });
  });

  it('keeps what’s typed while it saves: unsaved, saved by the next save, and carried into a new form’s own page', async () => {
    const user = userEvent.setup();
    const api = open();
    let finish: (version: string) => void = () => undefined;
    const slowly = (name: string) =>
      api.saveForm.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = (version) => {
              resolve({ ok: true, name, path: `src/forms/${name}.yaml`, version });
            };
          }),
      );
    slowly('room');
    const title = await screen.findByRole('textbox', { name: 'Form name' });
    await user.type(title, ' today');
    await user.keyboard('{Control>}s{/Control}');
    await user.type(title, ', please');
    // A save asked for meanwhile waits its turn, then saves the rest.
    await user.keyboard('{Control>}s{/Control}');
    expect(api.saveForm).toHaveBeenCalledTimes(1);
    act(() => {
      finish('v2');
    });
    await waitFor(() => {
      expect(api.saveForm).toHaveBeenCalledTimes(2);
    });
    expect(api.saveForm).toHaveBeenLastCalledWith(expect.objectContaining({ version: 'v2' }));
    expect(saved(api).title).toBe('Book a room today, please');
    cleanup();

    slowly('room');
    renderStudio('#/forms/new', { api });
    const name = await screen.findByRole('textbox', { name: 'Form name' });
    await user.type(name, 'Book');
    await user.keyboard('{Control>}s{/Control}');
    await user.type(name, ' a kayak');
    act(() => {
      finish('v1');
    });
    await waitFor(() => {
      expect(window.location.hash).toBe('#/forms/f/room');
    });
    expect(await screen.findByDisplayValue('Book a kayak')).toBeVisible();
    expect(screen.getByText('Unsaved changes')).toBeVisible();
  });

  it('adds a question, opens it and goes to its words', async () => {
    const user = userEvent.setup();
    const api = open();
    await user.click(await screen.findByRole('button', { name: 'Add a question' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Choose several' }));
    const label = await screen.findByRole('textbox', { name: 'Question' });
    await waitFor(() => {
      expect(label).toHaveFocus();
    });
    await user.type(label, 'What do you need?');
    const choice = screen.getByRole('textbox', { name: 'Choice 2' });
    await user.clear(choice);
    // Enter goes on to a choice of its own.
    await user.type(choice, 'A screen{Enter}');
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Choice 3' })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(saved(api).questions[3]).toEqual({
      name: 'what-do-you-need',
      label: 'What do you need?',
      kind: 'checkboxes',
      choices: ['First choice', 'A screen'],
    });
  });

  it('sets what a file upload takes, and offers one only where the site’s Vesper has it', async () => {
    const user = userEvent.setup();
    const api = open();
    await user.click(await screen.findByRole('button', { name: 'Add a question' }));
    await user.click(await screen.findByRole('menuitem', { name: 'File upload' }));
    await user.type(await screen.findByRole('textbox', { name: 'Question' }), 'Photos');
    const kinds = screen.getByRole('group', { name: 'What people can send' });
    expect(within(kinds).getByRole('checkbox', { name: /^PDFs/ })).toBeChecked();
    await user.click(within(kinds).getByRole('checkbox', { name: /^PDFs/ }));
    await user.click(within(kinds).getByRole('checkbox', { name: /^Pictures/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const summary = await screen.findByRole('link', { name: 'Photos: Choose a kind of file.' });
    await user.click(summary);
    await waitFor(() => {
      expect(within(kinds).getByRole('checkbox', { name: /^Pictures/ })).toHaveFocus();
    });
    await expectNoViolations();
    await user.click(within(kinds).getByRole('checkbox', { name: /^Pictures/ }));
    await user.click(screen.getByRole('button', { name: /Most files/ }));
    await user.click(await screen.findByRole('option', { name: '5 files' }));
    await user.click(screen.getByRole('button', { name: /Largest file/ }));
    await user.click(await screen.findByRole('option', { name: '2 MB' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(saved(api).questions[3]).toEqual({
        name: 'photos',
        label: 'Photos',
        kind: 'upload',
        upload: { kinds: ['images'], files: 5, megabytes: 2 },
      });
    });
  });

  it('keeps a question’s name when its words change, and says the answers stay', async () => {
    const user = userEvent.setup();
    const api = open();
    await user.click(await row(/^Your name/));
    const label = await screen.findByRole('textbox', { name: 'Question' });
    await user.clear(label);
    await user.type(label, 'Who’s asking?');
    expect(label).toHaveAccessibleDescription(
      'Answers people already gave stay with this question.',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(saved(api).questions[0]).toMatchObject({ name: 'name', label: 'Who’s asking?' });
  });

  it('moves a question with Alt+arrows and its menu, says where it went, and keeps focus', async () => {
    const user = userEvent.setup();
    open();
    const day = await row(/^Which day\?/);
    act(() => {
      day.focus();
    });
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(names()).toEqual(['Which day?', 'Your name', 'Room']);
    expect(screen.getByText('Moved Which day? to position 1 of 3.')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await row(/^Which day\?/)).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Actions for Which day?' }));
    expect(await screen.findByRole('menuitem', { name: 'Move up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('menuitem', { name: 'Move down' }));
    expect(names()).toEqual(['Your name', 'Which day?', 'Room']);
  });

  it('moves a question by its handle', async () => {
    open();
    await row(/^Your name/);
    layOutLists();
    const list = document.querySelector('ol:has([data-question])') as HTMLElement;
    const handle = list.querySelector('[data-question] [draggable="true"]') as HTMLElement;
    const drag = await dragFrom(handle, list, rowTop(2) + 30);
    drag.drop();
    await waitFor(() => {
      expect(names()).toEqual(['Which day?', 'Room', 'Your name']);
    });
  });

  it('asks before it removes a question people were asked, and not one that’s new', async () => {
    const user = userEvent.setup();
    const api = open();
    await user.click(await screen.findByRole('button', { name: 'Actions for Room' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove…' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Remove “Room”?' });
    expect(ask).toHaveTextContent('marked “No longer asked”');
    await user.click(within(ask).getByRole('button', { name: 'Keep it' }));
    expect(names()).toHaveLength(3);
    await user.click(await screen.findByRole('button', { name: 'Actions for Room' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove…' }));
    await user.click(await screen.findByRole('button', { name: 'Remove question' }));
    expect(names()).toEqual(['Your name', 'Which day?']);

    await user.click(screen.getByRole('button', { name: 'Actions for Which day?' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
    expect(names()).toEqual(['Your name', 'Which day?', 'Which day? (copy)']);
    await user.click(screen.getByRole('button', { name: 'Actions for Which day? (copy)' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(saved(api).questions.map((one) => one.name)).toEqual(['name', 'day']);
  });

  it('goes to a problem in a closed question', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await row(/^Which day\?/));
    await user.clear(await screen.findByRole('textbox', { name: 'Question' }));
    await user.click(screen.getByRole('button', { name: /^New question/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(
      await screen.findByRole('link', { name: 'New question: Write the question.' }),
    );
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Question' })).toHaveFocus();
    });
  });

  it('won’t delete a form a page shows, and says which', async () => {
    const user = userEvent.setup();
    const api = open('#/forms/f/room', {
      ...room,
      usedBy: [{ collection: 'pages', id: 'rooms', title: 'Study rooms' }],
    });
    await user.click(await screen.findByRole('button', { name: 'More actions for Book a room' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete…' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: '“Book a room” is still on a page',
    });
    expect(within(dialog).getByRole('link', { name: 'Study rooms' })).toHaveAttribute(
      'href',
      '#/c/pages/e/rooms',
    );
    expect(within(dialog).queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(api.deleteForm).not.toHaveBeenCalled();
  });
});
