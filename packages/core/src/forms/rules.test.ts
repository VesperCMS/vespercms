import { describe, expect, it } from 'vitest';
import type { DataObject } from '../files/equal.ts';
import {
  checkMessage,
  checkWords,
  formFileData,
  formFileIssues,
  formOfFile,
  readFormFile,
  type FormFile,
  type FormQuestion,
} from './file.ts';
import { formHtml } from './html.ts';
import { readSubmission } from './read.ts';

/*
 * Questions asked only after a certain answer, and checks on an answer
 * (DECISIONS.md, "Questions can depend on an answer, and check one"), with
 * the shape of a library's interlibrary loan form.
 */

const LOAN: FormFile = {
  title: 'Borrow from another library',
  questions: [
    {
      name: 'card',
      label: 'Card number',
      kind: 'text',
      required: true,
      check: { digits: true, startsWith: '21991', min: 14, max: 14 },
    },
    { name: 'type', label: 'Type', kind: 'radio', required: true, choices: ['Book', 'Article'] },
    {
      name: 'title',
      label: 'Title',
      kind: 'text',
      required: true,
      showWhen: { question: 'type', equals: ['Book'] },
    },
    {
      name: 'journal',
      label: 'Journal',
      kind: 'text',
      showWhen: { question: 'type', equals: ['Article'] },
    },
    {
      name: 'pages',
      label: 'Pages',
      kind: 'text',
      required: true,
      showWhen: { question: 'journal', answered: true },
    },
    {
      name: 'format',
      label: 'Format',
      kind: 'checkboxes',
      choices: ['Print', 'Large print', 'Audio'],
      check: { min: 2 },
      showWhen: { question: 'card', answered: true },
    },
  ],
};
const CARD = '21991000123456';
const loan = formOfFile('loan', LOAN);
const post = (input: Record<string, string | string[]>) => {
  const { values, issues, hidden } = readSubmission(loan, input);
  return { values, hidden, issues: issues.map((one) => `${one.field}: ${one.message}`) };
};

describe('a question asked only after a certain answer', () => {
  it('is required only while it shows, and nothing is kept for it otherwise', () => {
    expect(post({ card: CARD, type: 'Book', title: '' }).issues).toEqual([
      'title: This is required.',
    ]);
    const article = post({ card: CARD, type: 'Article', title: 'Typed before', journal: '' });
    expect(article.issues).toEqual([]);
    expect(article.hidden).toEqual(['title', 'pages']);
    expect(article.values).toEqual({ card: CARD, type: 'Article', format: [] });
  });

  it('follows a question that’s hidden itself', () => {
    expect(post({ card: CARD, type: 'Article', journal: 'Nature' }).issues).toEqual([
      'pages: This is required.',
    ]);
    // The journal was typed, then the type changed: neither it nor what followed it counts.
    expect(post({ card: CARD, type: 'Book', title: 'T', journal: 'Nature' }).hidden).toEqual([
      'journal',
      'pages',
    ]);
  });

  it('waits for an answer that passes its check', () => {
    expect(post({ card: '123', type: 'Book', title: 'T' })).toMatchObject({
      hidden: ['journal', 'pages', 'format'],
      issues: ['card: Enter 14 digits, starting with 21991.'],
    });
  });

  it('never shows two that wait for each other', () => {
    const form = formOfFile('loop', {
      title: 'Loop',
      questions: [
        { name: 'a', label: 'A', kind: 'text', showWhen: { question: 'b', answered: true } },
        { name: 'b', label: 'B', kind: 'text', showWhen: { question: 'a', answered: true } },
      ],
    });
    expect(readSubmission(form, { a: 'x', b: 'y' })).toMatchObject({
      values: {},
      hidden: ['a', 'b'],
    });
  });

  it('is drawn with words for when it applies, and never as required by the browser', () => {
    const html = formHtml(loan, { action: '/x' });
    expect(html).toContain('Only if “Type” is Book.');
    expect(html).toContain('Only if you answered “Journal”.');
    const title = /<input id="vesper-form-loan-title"[^>]*>/.exec(html)?.[0] ?? '';
    expect(title).toContain('data-vesper-required');
    expect(title).not.toMatch(/ required/);
    expect(title).toContain('aria-describedby="vesper-form-loan-title-when"');
    expect(/<input id="vesper-form-loan-card"[^>]*>/.exec(html)?.[0]).toMatch(/ required/);
  });
});

describe('a check on an answer', () => {
  const ask = (
    kind: FormQuestion['kind'],
    check: FormQuestion['check'],
    posted: string | string[],
  ) =>
    readSubmission(
      formOfFile('f', {
        title: 'F',
        questions: [
          {
            name: 'q',
            label: 'Q',
            kind,
            ...(check ? { check } : {}),
            ...(kind === 'checkboxes' ? { choices: ['A', 'B', 'C'] } : {}),
          },
        ],
      }),
      { q: posted },
      { today: '2026-12-29' },
    ).issues[0]?.message;

  it('leaves an optional question unanswered', () => {
    expect(ask('text', { min: 5 }, '')).toBeUndefined();
    expect(ask('checkboxes', { min: 2 }, [])).toBeUndefined();
    expect(ask('checkboxes', { min: 2 }, ['A'])).toBe('Choose at least 2 choices.');
  });

  it('says its own words, or the form’s', () => {
    expect(ask('text', { startsWith: 'A.(1' }, 'B')).toBe('Enter an answer starting with A.(1.');
    expect(ask('text', { startsWith: 'A.(1' }, 'A.(1)')).toBeUndefined();
    expect(ask('text', { max: 4, message: 'A year has 4 digits.' }, '20266')).toBe(
      'A year has 4 digits.',
    );
    expect(ask('number', { min: 0, max: 40 }, '41')).toBe('Enter a number from 0 to 40.');
    expect(ask('number', { min: 0 }, '0')).toBeUndefined();
    expect(ask('number', { min: 1 }, 'many')).toBe('Enter a number.');
  });

  it('compares a date with the person’s own day', () => {
    expect(ask('date', { dates: 'future' }, '2026-12-28')).toBe(
      'Choose a date that’s today or later.',
    );
    expect(ask('date', { dates: 'future' }, '2026-12-29')).toBeUndefined();
    expect(ask('date', { dates: 'past' }, '2026-12-30')).toBe(
      'Choose a date that’s today or earlier.',
    );
  });

  it('is said in a few words', () => {
    expect(checkWords({ kind: 'text', check: { digits: true } })).toBe('only digits');
    expect(checkWords({ kind: 'textarea', check: { max: 250 } })).toBe('up to 250 characters');
    expect(checkWords({ kind: 'checkboxes', check: { max: 1 } })).toBe('up to 1 choice');
    // What a kind doesn't have is left out, as after a change of kind by hand.
    expect(checkWords({ kind: 'email', check: { max: 5 } })).toBe('');
    expect(checkMessage({ kind: 'text', check: { digits: true } })).toBe('Enter only digits.');
  });
});

describe('conditions and checks in a form’s file', () => {
  it('read back as they were written', () => {
    const data = formFileData(LOAN);
    expect(readFormFile(data)).toEqual(LOAN);
    expect((data.questions as DataObject[])[2]).toMatchObject({
      showWhen: { question: 'type', equals: ['Book'] },
    });
  });

  it('says what can’t work', () => {
    const [card, type, title] = LOAN.questions as [FormQuestion, FormQuestion, FormQuestion];
    const issues = (...questions: FormQuestion[]) =>
      formFileIssues({ title: 'F', questions }).map((one) => one.message);
    expect(issues(card, title, type)).toEqual([
      'It depends on “Type”, so it has to come after it.',
    ]);
    expect(issues(card, title)).toEqual(['The question it depends on isn’t in the form.']);
    expect(issues(type, { ...title, showWhen: { question: 'type', equals: ['Map'] } })).toEqual([
      '“Map” isn’t a choice of “Type”.',
    ]);
    expect(issues(type, { ...title, showWhen: { question: 'type', equals: [] } })).toEqual([
      'Choose an answer that shows it.',
    ]);
    expect(issues({ ...card, check: { min: 5, max: 2 } })).toEqual([
      'The most (2) is less than the fewest (5).',
    ]);
    expect(issues({ ...card, check: { digits: true, startsWith: 'A1' } })).toHaveLength(1);
    expect(issues({ ...card, check: { max: 900 } })).toHaveLength(1);
  });
});
