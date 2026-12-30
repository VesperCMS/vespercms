import { describe, expect, it } from 'vitest';
import {
  fromFile,
  newForm,
  newQuestion,
  orderProblem,
  published,
  settled,
  toFile,
  whenWords,
  withChange,
  withKind,
  withoutQuestion,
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

describe('a question that depends on another', () => {
  const type = newQuestion('radio', { label: 'Type', choices: ['Book', 'Article'] });
  const title = newQuestion('text', {
    label: 'Title',
    when: { key: type.key, equals: ['Book'] },
    check: { digits: false, startsWith: '', min: '', max: '14', dates: null, message: '' },
  });
  const both = [type, title];
  const fileOf = (questions: typeof both) =>
    toFile({ ...newForm(), title: 'F', confirm: null, questions });

  it('is written with its condition and check, and read back', () => {
    const file = fileOf(both);
    expect(file.questions[1]).toMatchObject({
      showWhen: { question: 'type', equals: ['Book'] },
      check: { max: 14 },
    });
    expect(toFile(fromFile(file))).toEqual(file);
    expect(whenWords(title, both)).toBe('When “Type” is Book');
  });

  it('follows its choice through new words, and loses one that’s removed', () => {
    const renamed = withChange(both, type.key, { choices: ['A book', 'Article'] });
    expect(renamed[1]?.when?.equals).toEqual(['A book']);
    const removed = withChange(both, type.key, { choices: ['Article'] });
    expect(removed[1]?.when?.equals).toEqual([]);
  });

  it('follows a change of kind', () => {
    const ticked = withChange(both, type.key, withKind(type, 'checkbox'));
    expect(fileOf(ticked).questions[1]?.showWhen).toEqual({ question: 'type', equals: true });
    const written = withChange(both, type.key, withKind(type, 'text'));
    expect(fileOf(written).questions[1]?.showWhen).toEqual({ question: 'type', answered: true });
    const back = withChange(written, type.key, withKind({ ...type, kind: 'text' }, 'select'));
    expect(back[1]?.when?.equals).toEqual(['Book']);
  });

  it('can’t come before it, and always shows once it’s gone', () => {
    expect(orderProblem(both)).toBeNull();
    expect(orderProblem([title, type])).toBe('“Title” depends on “Type”, so it stays after it.');
    expect(withoutQuestion(both, type.key)[0]?.when).toBeNull();
  });
});
