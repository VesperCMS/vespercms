import { describe, expect, it } from 'vitest';
import { readDataFile, writeDataFile } from '../files/data-file.ts';
import { decodeUtf8 } from '../files/text.ts';
import { buildManifest, type ManifestInput } from '../manifest/build.ts';
import {
  formFileData,
  formFileIssues,
  formOfFile,
  formShapeIssues,
  nameFrom,
  readFormFile,
  type FormFile,
} from './file.ts';
import { formHtml } from './html.ts';
import { readSubmission } from './read.ts';

const FILE = `# Made by hand first
title: Room booking
successMessage: Thanks. We’ll confirm by email.
confirmation:
  emailField: email
questions:
  - name: name
    label: Your name
    kind: text
    required: true
  - name: email
    label: Email
    kind: email
    required: true
  - name: room
    label: Which room?
    kind: radio
    # Asked for by the front desk
    choices: [Study room, Hall]
  - name: extras
    label: What do you need?
    kind: checkboxes
    help: Tick all that apply.
    choices:
      - Projector
      - Chairs
  - name: read
    label: I’ve read the rules
    kind: checkbox
    note: kept
`;
const bytes = (text: string) => new TextEncoder().encode(text);
const read = (text: string): FormFile => readFormFile(readDataFile(bytes(text), 'yaml').value);

describe('a form file', () => {
  it('is a form that draws and reads as one written in code does', () => {
    const file = read(FILE);
    expect(formFileIssues(file)).toEqual([]);
    const form = formOfFile('room-booking', file);
    const html = formHtml(form, { action: '/x' });
    expect(html).toContain('Which room?');
    expect(html).toContain('type="radio"');
    expect(html).toContain('autocomplete="name"');
    const good = readSubmission(
      form,
      new URLSearchParams([
        ['name', 'Ada'],
        ['email', 'ada@example.com'],
        ['room', 'Hall'],
        ['extras', 'Chairs'],
      ]),
    );
    expect(good.issues).toEqual([]);
    expect(good.values).toMatchObject({ name: 'Ada', room: 'Hall', extras: ['Chairs'] });
    const bad = readSubmission(form, new URLSearchParams([['room', 'Attic']]));
    expect(bad.issues.map((issue) => issue.field)).toEqual(['name', 'email', 'room']);
  });

  it('asks for an answer to a required choice', () => {
    const form = formOfFile('x', {
      title: 'X',
      questions: [
        { name: 'some', label: 'Some', kind: 'checkboxes', required: true, choices: ['A'] },
        { name: 'one', label: 'One', kind: 'select', required: true, choices: ['A'] },
        { name: 'n', label: 'N', kind: 'number', required: true },
        { name: 'd', label: 'D', kind: 'date', required: true },
        { name: 't', label: 'T', kind: 'time', required: true },
        { name: 'long', label: 'Long', kind: 'textarea', required: true },
      ],
    });
    const issues = readSubmission(form, new URLSearchParams()).issues;
    expect(issues.map((issue) => issue.field)).toEqual(['some', 'one', 'n', 'd', 't', 'long']);
  });

  it('saves one change as one change, and keeps what the builder doesn’t know', () => {
    const file = read(FILE);
    const before = readDataFile(bytes(FILE), 'yaml').value;
    expect(writeDataFile(bytes(FILE), 'yaml', formFileData(file, before)).changed).toBe(false);
    const questions = file.questions.map((one) =>
      one.name === 'room' ? { ...one, label: 'Which space?' } : one,
    );
    const written = writeDataFile(
      bytes(FILE),
      'yaml',
      formFileData({ ...file, questions }, before),
    );
    expect(decodeUtf8(written.bytes)).toBe(FILE.replace('Which room?', 'Which space?'));
  });

  it('says what stops it', () => {
    const issues = formFileIssues({
      title: ' ',
      confirmation: { emailField: 'gone' },
      questions: [
        { name: 'a', label: '', kind: 'text' },
        { name: 'A', label: 'Again', kind: 'radio', choices: [' '] },
        { name: '_vesper_hp', label: 'Trap', kind: 'text' },
        { name: 'c', label: 'C', kind: 'select', choices: ['One', 'One '] },
      ],
    });
    expect(issues.map((issue) => issue.path.join('.'))).toEqual([
      'title',
      'questions.0.label',
      'questions.1.name',
      'questions.1.choices',
      'questions.2.name',
      'questions.3.choices',
      'confirmation',
    ]);
    expect(formShapeIssues({ questions: [{ kind: 'signature' }] })).toHaveLength(1);
    expect(formShapeIssues('words')).toHaveLength(1);
  });

  it('names a question from its words', () => {
    expect(nameFrom('Your name', [], 'question')).toBe('your-name');
    expect(nameFrom('What’s your café?', [], 'question')).toBe('whats-your-cafe');
    expect(nameFrom('Email', ['email', 'EMAIL-2'], 'question')).toBe('email-3');
    expect(nameFrom('2nd choice', [], 'question')).toBe('question-2nd-choice');
    expect(nameFrom('お名前', [], 'question')).toBe('question');
    expect(nameFrom('Config', [], 'form')).toBe('config-2');
  });
});

describe('form files in the manifest', () => {
  const input = (more: Partial<ManifestInput>): ManifestInput => ({
    generator: { name: 'test', version: '0' },
    site: { srcDir: 'src', formsFolder: 'src/forms' },
    collections: [],
    ...more,
  });
  const value = readDataFile(bytes(FILE), 'yaml').value;

  it('are forms of the site, after the ones in its code', async () => {
    const manifest = await buildManifest(
      input({ formFiles: [{ name: 'room-booking', path: 'src/forms/room-booking.yaml', value }] }),
    );
    expect(manifest.site.formsFolder).toBe('src/forms');
    expect(manifest.forms.map((form) => [form.name, form.fromFile])).toEqual([
      ['room-booking', true],
    ]);
    expect(manifest.diagnostics.filter((d) => d.level === 'error')).toEqual([]);
  });

  it('leave out one that can’t be built, and one named as a form in the code', async () => {
    const manifest = await buildManifest(
      input({
        forms: [{ name: 'contact', schema: null }],
        formFiles: [
          { name: 'contact', path: 'src/forms/contact.yaml', value },
          { name: 'empty', path: 'src/forms/empty.yaml', value: { title: 'Empty', questions: [] } },
          { name: 'broken', path: 'src/forms/broken.yaml', problem: 'It isn’t YAML.' },
        ],
      }),
    );
    expect(manifest.forms.map((form) => form.name)).toEqual(['contact']);
    expect(manifest.diagnostics.filter((d) => d.code === 'form-file')).toHaveLength(3);
  });

  it('aren’t kept where a collection already reads the folder', async () => {
    const manifest = await buildManifest(
      input({
        collections: [
          {
            name: 'forms',
            loader: { kind: 'glob', base: 'src/forms', pattern: '*.yaml', customId: false },
            schema: null,
          },
        ],
        formFiles: [{ name: 'a', path: 'src/forms/a.yaml', value }],
      }),
    );
    expect(manifest.site.formsFolder).toBeUndefined();
    expect(manifest.forms).toEqual([]);
  });
});
