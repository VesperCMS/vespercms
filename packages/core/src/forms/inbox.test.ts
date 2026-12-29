import { describe, expect, it } from 'vitest';
import { CONTACT_FORM } from '../cloud/forms-contract.ts';
import { answerRows, csvCell, ruleSentence, searchText, submissionsCsv } from './inbox.ts';

const values = {
  name: 'Ada',
  email: 'ada@example.edu',
  department: 'admissions',
  phone: '555 0100',
};

describe('answerRows', () => {
  it('reads answers in the form’s order, then those no longer asked', () => {
    expect(answerRows(CONTACT_FORM, values)).toEqual([
      { name: 'name', label: 'Your name', answer: 'Ada', kind: 'text' },
      { name: 'email', label: 'Email', answer: 'ada@example.edu', kind: 'email' },
      { name: 'department', label: 'Department', answer: 'Admissions', kind: 'text' },
      { name: 'phone', label: 'Phone', answer: '555 0100', kind: 'text', noLongerAsked: true },
    ]);
  });
});

describe('ruleSentence', () => {
  it('says a rule with the form’s own words', () => {
    const when = { field: 'department', op: 'is-one-of' as const, value: ['admissions', 'other'] };
    expect(ruleSentence({ id: 'a', when, notify: ['a@b.edu'] }, CONTACT_FORM)).toBe(
      'When Department is one of Admissions or Something else, notify a@b.edu.',
    );
    expect(
      ruleSentence({ id: 'b', when: { field: 'gone', op: 'is-empty' }, spam: true }, CONTACT_FORM),
    ).toBe('When gone is empty, mark it as spam.');
  });
});

describe('searchText', () => {
  it('is every answer in lower case, through groups and lists', () => {
    expect(searchText({ a: 'Ada', b: { c: ['Two', 3] }, d: true })).toBe('ada\ntwo\n3\ntrue');
  });
});

describe('submissionsCsv', () => {
  it('has a column for each question, and for each no longer asked', () => {
    const csv = submissionsCsv(CONTACT_FORM, [
      { values, status: 'handled', createdAt: '2026-12-29T12:00:00.000Z' },
    ]);
    expect(csv).toBe(
      '\uFEFFYour name,Email,Department,Message,Phone (no longer asked),Status,Sent\r\n' +
        'Ada,ada@example.edu,Admissions,,555 0100,Handled,2026-12-29T12:00:00.000Z\r\n',
    );
  });
  it('keeps a formula from running', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('a, "b"')).toBe('"a, ""b"""');
  });
});
