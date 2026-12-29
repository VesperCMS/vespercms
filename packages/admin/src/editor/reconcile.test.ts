import { encodeValue, type EntryDocument, type FieldModel } from '@vespercms/core';
import { describe, expect, it } from 'vitest';
import { reconcile, type FormState } from './reconcile.ts';

const fields = ['title', 'summary'].map((key): FieldModel => ({
  path: [key],
  label: key,
  kind: 'string',
  widget: 'text',
  required: false,
}));

const doc = (over: Partial<EntryDocument> = {}): EntryDocument => ({
  collection: 'blog',
  id: 'a',
  path: 'src/content/blog/a.md',
  version: 'v2',
  format: 'md',
  status: 'editable',
  data: encodeValue({ title: 'A', summary: 'S' }),
  body: '\nText.\n',
  ...over,
});

const base: FormState = { values: { title: 'A', summary: 'S' }, body: 'Text.\n', raw: '' };

describe('reconcile', () => {
  it('takes their body when only they changed it, whatever its line endings', () => {
    const found = reconcile(fields, base, base, doc({ body: '\r\nTheirs.\r\n' }));
    expect(found.form.body).toBe('Theirs.\n');
    expect(found.taken).toEqual({ fields: [], body: true, raw: false });
    expect(found.clashes).toEqual([]);
  });

  it('keeps my body, and asks when both changed it', () => {
    const mine = { ...base, body: 'Mine.\n' };
    expect(reconcile(fields, base, mine, doc()).form.body).toBe('Mine.\n');
    expect(reconcile(fields, base, mine, doc()).clashes).toEqual([]);
    const both = reconcile(fields, base, mine, doc({ body: '\nTheirs.\n' }));
    expect(both.form.body).toBe('Mine.\n');
    expect(both.clashes).toEqual([{ kind: 'body', theirs: 'Theirs.\n' }]);
    // What the next save is measured from is the entry as it's saved now.
    expect(both.saved.body).toBe('Theirs.\n');
  });

  it('treats a source-only entry’s frontmatter as one text', () => {
    const from = { ...base, raw: 'title: A' };
    const theirs = doc({ status: 'source-only', rawFrontmatter: '\ntitle: T' });
    const both = reconcile(fields, from, { ...from, raw: 'title: M' }, theirs);
    expect(both.clashes).toEqual([{ kind: 'raw', theirs: 'title: T' }]);
    expect(both.form.raw).toBe('title: M');
    expect(reconcile(fields, from, from, theirs).form.raw).toBe('title: T');
  });
});
