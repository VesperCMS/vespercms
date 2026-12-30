import { describe, expect, it } from 'vitest';
import type { FieldModel } from '../field-model.ts';
import type { FormFile } from '../forms/file.ts';
import type { CollectionManifest, Manifest } from '../manifest/types.ts';
import { decodeUtf8 } from '../files/text.ts';
import { MemoryStorage } from '../storage/memory.ts';
import { FormService } from './forms.ts';
import { ContentService } from './service.ts';

const choosesForm: FieldModel = {
  path: ['form'],
  kind: 'enum',
  required: true,
  label: 'Form',
  choosesForm: true,
};
const pages: CollectionManifest = {
  name: 'pages',
  label: 'Pages',
  editable: true,
  source: {
    loader: 'glob',
    base: 'src/content/pages',
    pattern: '**/*.mdoc',
    generateId: 'default',
    formats: ['mdoc'],
  },
  entryKind: 'content',
  fields: [
    { path: ['title'], kind: 'string', required: true, label: 'Title' },
    {
      path: ['blocks'],
      kind: 'array',
      required: false,
      label: 'Blocks',
      children: [
        {
          path: ['blocks', '[]'],
          kind: 'object',
          required: true,
          label: 'Block',
          children: [{ ...choosesForm, path: ['blocks', '[]', 'form'] }],
        },
      ],
    },
  ],
  presentation: {},
};
const manifest = {
  manifestVersion: 1,
  generator: { name: 'test', version: '0' },
  hash: 'x',
  site: { srcDir: 'src', formsFolder: 'src/forms' },
  collections: [pages],
  forms: [{ name: 'contact', fields: null, options: { title: 'Contact us' } }],
  markdoc: { tags: [{ name: 'form', fields: [{ ...choosesForm, path: ['name'] }] }] },
  diagnostics: [],
} as unknown as Manifest;

const BOOKING = `title: Room booking
questions:
  - name: email
    label: Email
    kind: email
`;
const setUp = async (files: Record<string, string> = {}) => {
  const storage = await MemoryStorage.create({ 'src/forms/room-booking.yaml': BOOKING, ...files });
  const service = new FormService(storage, manifest, new ContentService(storage, manifest));
  return { storage, service };
};
const file: FormFile = {
  title: 'Contact us!',
  questions: [{ name: 'email', label: 'Email', kind: 'email', required: true }],
};

describe('FormService', () => {
  it('lists the site’s forms by title, with where each is from', async () => {
    const { service } = await setUp({
      'src/forms/odd.yaml': 'just words\n',
      'src/forms/readme.md': '#',
    });
    expect(await service.list()).toEqual([
      expect.objectContaining({ name: 'contact', title: 'Contact us', source: 'code' }),
      expect.objectContaining({ name: 'odd', source: 'problem' }),
      expect.objectContaining({ name: 'room-booking', title: 'Room booking', questions: 1 }),
    ]);
    expect(await service.read('odd')).toBeNull();
    expect(await service.read('../content/pages/a')).toBeNull();
    expect(await service.read('contact')).toBeNull();
  });

  it('names a new form from its title, clear of the forms there are', async () => {
    const { storage, service } = await setUp();
    const saved = await service.save({ name: null, version: null, file });
    expect(saved).toMatchObject({
      ok: true,
      name: 'contact-us',
      path: 'src/forms/contact-us.yaml',
    });
    const again = await service.save({
      name: null,
      version: null,
      file: { ...file, title: 'Contact' },
    });
    expect(again).toMatchObject({ ok: true, name: 'contact-2' });
    const stored = await storage.read('src/forms/contact-us.yaml');
    expect(decodeUtf8(stored?.bytes ?? new Uint8Array())).toBe(
      'title: Contact us!\nquestions:\n  - name: email\n    label: Email\n    kind: email\n    required: true\n',
    );
  });

  it('saves over the version it read, and refuses over another', async () => {
    const { storage, service } = await setUp();
    const doc = await service.read('room-booking');
    if (!doc) throw new Error('no form');
    const change = { ...doc.file, title: 'Book a room' };
    const saved = await service.save({ name: doc.name, version: doc.version, file: change });
    expect(saved).toMatchObject({ ok: true, name: 'room-booking' });
    expect(decodeUtf8((await storage.read(doc.path))?.bytes ?? new Uint8Array())).toBe(
      BOOKING.replace('Room booking', 'Book a room'),
    );
    expect(
      await service.save({ name: doc.name, version: doc.version, file: change }),
    ).toMatchObject({
      ok: false,
      reason: 'conflict',
    });
    expect(
      await service.save({
        name: doc.name,
        version: doc.version,
        file: { ...change, questions: [] },
      }),
    ).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('won’t delete a form a page shows, in its text or in a field', async () => {
    const { storage, service } = await setUp({
      'src/content/pages/rooms.mdoc': '---\ntitle: Rooms\n---\n\n{% form name="room-booking" /%}\n',
      'src/content/pages/hire.mdoc': '---\ntitle: Hire\nblocks:\n  - form: room-booking\n---\n',
      'src/content/pages/other.mdoc': '---\ntitle: Other\n---\n\n{% form name="room" /%}\n',
    });
    const doc = await service.read('room-booking');
    if (!doc) throw new Error('no form');
    expect(doc.usedBy.map((use) => use.title).sort()).toEqual(['Hire', 'Rooms']);
    expect(await service.remove(doc.name, doc.version)).toMatchObject({
      ok: false,
      reason: 'used',
    });
    expect(await storage.read(doc.path)).not.toBeNull();

    const alone = await setUp();
    expect(await alone.service.remove(doc.name, 'other')).toMatchObject({ reason: 'conflict' });
    expect(await alone.service.remove(doc.name, doc.version)).toEqual({ ok: true });
    expect(await alone.storage.read(doc.path)).toBeNull();
  });
});

describe('a form’s history', () => {
  const edited = (title: string, questions = file.questions): FormFile => ({ title, questions });
  const phone = { name: 'phone', label: 'Phone', kind: 'tel' as const };

  it('lists its versions with what changed, and says which one was restored', async () => {
    const { service } = await setUp({});
    const email = { name: 'email', label: 'Email', kind: 'email' as const };
    let version = (await service.read('room-booking'))?.version ?? null;
    for (const next of [
      edited('Room booking', [email, phone]),
      edited('Book a room', [phone, { ...email, required: true }]),
      edited('Room booking', [email, phone]),
    ]) {
      const saved = await service.save({ name: 'room-booking', version, file: next });
      if (!saved.ok) throw new Error('not saved');
      ({ version } = saved);
    }
    const history = await service.history('room-booking');
    expect(history?.versions.map((one) => one.changed)).toEqual([
      ['Form name', '“Email”', 'Order of questions'],
      ['Form name', '“Email”', 'Order of questions'],
      ['“Phone”'],
      [],
    ]);
    expect(history?.versions[0]?.restores?.commit).toBe(history?.versions[2]?.commit);
    expect(history?.versions.at(-1)).toMatchObject({
      first: true,
      file: { title: 'Room booking' },
    });
    expect(await service.history('nothing')).toBeNull();
    expect(await service.history('../content/pages/a')).toBeNull();
  });

  it('brings a deleted form back, byte for byte, under its own name', async () => {
    const { storage, service } = await setUp();
    const version = (await service.read('room-booking'))?.version ?? '';
    await service.remove('room-booking', version);
    const { forms } = await service.removed();
    expect(forms).toMatchObject([{ id: 'room-booking', title: 'Room booking' }]);
    const commit = forms[0]?.commit ?? '';
    expect(await service.restore({ name: 'room-booking', commit })).toMatchObject({
      ok: true,
      name: 'room-booking',
      version,
    });
    const stored = await storage.read('src/forms/room-booking.yaml');
    expect(decodeUtf8(stored?.bytes ?? new Uint8Array())).toBe(BOOKING);
    expect(await service.removed()).toEqual({ forms: [] });
    expect(await service.restore({ name: 'room-booking', commit })).toMatchObject({
      ok: false,
      reason: 'conflict',
    });
  });
});
