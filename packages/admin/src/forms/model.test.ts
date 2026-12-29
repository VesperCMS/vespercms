import { describe, expect, it } from 'vitest';
import {
  fromFile,
  newForm,
  newQuestion,
  published,
  settled,
  toFile,
  withKind,
  type Form,
} from './model.ts';

const relabel = (form: Form, at: number, label: string): Form => ({
  ...form,
  questions: form.questions.map((one, i) => (i === at ? { ...one, label } : one)),
});

describe('a form in the builder', () => {
  it('starts with the questions most forms ask, and a confirmation', () => {
    const file = toFile({ ...newForm(), title: 'Ask us' });
    expect(file.questions.map((one) => one.name)).toEqual(['your-name', 'email', 'message']);
    expect(file.confirmation).toEqual({ emailField: 'email' });
  });

  it('names a new question from its words until they’re settled, then keeps the name', () => {
    let form = relabel(newForm(), 0, 'Full name');
    expect(toFile(form).questions[0]?.name).toBe('full-name');
    form = relabel(settled(form), 0, 'What should we call you?');
    expect(toFile(form).questions[0]).toMatchObject({
      name: 'full-name',
      label: 'What should we call you?',
    });
  });

  it('gives two questions with the same words different names', () => {
    const form = newForm();
    const again = newQuestion('email', { label: 'Email' });
    expect(
      toFile({ ...form, questions: [...form.questions, again] }).questions.map((q) => q.name),
    ).toEqual(['your-name', 'email', 'message', 'email-2']);
  });

  it('reads a file back as it was, and leaves blanks out', () => {
    const file = toFile({
      ...newForm(),
      title: ' Ask ',
      questions: [newQuestion('radio', { label: 'Room', choices: ['One', ' ', 'Two '] })],
      confirm: null,
    });
    expect(file).toMatchObject({ title: 'Ask', questions: [{ choices: ['One', 'Two'] }] });
    expect(toFile(fromFile(file))).toEqual(file);
  });

  it('knows which questions people were asked', () => {
    const file = toFile({ ...newForm(), title: 'Ask' });
    expect(fromFile(file, true).questions.every((one) => one.was === null)).toBe(true);
    expect(fromFile(file).questions[0]?.was).toBe('Your name');
    expect(published(newForm()).questions[0]).toMatchObject({ was: 'Your name', named: true });
  });

  it('keeps choices while the kind has none, and drops the confirmation with its question', () => {
    const question = newQuestion('select', { label: 'Room', choices: ['One'] });
    expect(withKind(withKind(question, 'date'), 'radio').choices).toEqual(['One']);
    const form = newForm();
    const without = { ...form, questions: form.questions.filter((q) => q.kind !== 'email') };
    expect(toFile(without).confirmation).toBeUndefined();
  });
});
