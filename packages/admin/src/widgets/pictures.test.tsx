// @vitest-environment jsdom
import {
  gitBlobSha,
  type DataValue,
  type EntryDocument,
  type FieldModel,
  type Manifest,
  type SaveRequest,
} from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoViolations, fakeApi, playgroundManifest, renderStudio } from '../test/helpers.tsx';

/* A list of images adds several at once (DECISIONS.md, "A list of images adds several at once"). */

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

const quad = { src: '../../assets/events/quad.jpg', alt: 'The quad in fall' };

const concert = (photos?: DataValue[]): EntryDocument => ({
  collection: 'events',
  id: 'harvest-concert',
  path: 'src/content/events/harvest-concert.md',
  version: 'v1',
  format: 'md',
  status: 'editable',
  data: {
    title: 'Harvest concert',
    summary: 'Outdoors.',
    startsAt: { $date: '2026-11-08T00:00:00.000Z' },
    ...(photos ? { photos } : {}),
  },
  body: '\n',
});

/** An SVG needs no canvas, so jsdom can prepare it. `size` pads it past the warning. */
const svgText = (id: string, size = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1" id="${id}${'x'.repeat(size)}"></rect></svg>`;
const svg = (name: string, size = 0) =>
  new File([svgText(name, size)], `${name}.svg`, { type: 'image/svg+xml' });

const media = ['barn', 'field', 'stage'].map((name, i) => ({
  path: `src/assets/events/${name}.jpg`,
  size: 1000,
  hash: String(i).repeat(40),
  usedBy: [],
}));

function withPhotos(change: (photos: FieldModel) => void) {
  const manifest = structuredClone(playgroundManifest);
  const photos = manifest.collections
    .find((c) => c.name === 'events')
    ?.fields?.find((f) => f.path.join('.') === 'photos');
  if (!photos) throw new Error('the playground’s events have no photos');
  change(photos);
  return manifest;
}

async function open(
  options: { photos?: DataValue[]; manifest?: Manifest; api?: ReturnType<typeof fakeApi> } = {},
) {
  const api = options.api ?? fakeApi({ media });
  api.readEntry.mockResolvedValue(concert(options.photos));
  renderStudio('#/c/events/e/harvest-concert', {
    api,
    ...(options.manifest ? { manifest: options.manifest } : {}),
  });
  const user = userEvent.setup();
  const add = await screen.findByRole('button', { name: /^Add (photos|images)$/ });
  await user.click(add);
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('checkbox', { name: /barn\.jpg/ });
  const input = dialog.querySelector('input[type=file]') as HTMLInputElement;
  return { api, user, dialog, input };
}

const gone = () =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });

async function savedPhotos(
  user: ReturnType<typeof userEvent.setup>,
  api: ReturnType<typeof fakeApi>,
) {
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => {
    expect(api.saveEntry).toHaveBeenCalled();
  });
  return ((api.saveEntry.mock.calls[0]?.[0] as unknown as SaveRequest).data as { photos: unknown })
    .photos;
}

describe('adding several pictures to a list', () => {
  it('uploads them in order, after the ones it has, and goes to the first one’s alt text', async () => {
    const { api, user, input } = await open({ photos: [quad] });
    expect(input.multiple).toBe(true);
    await expectNoViolations();
    await user.upload(input, [svg('one'), svg('two'), svg('three')]);
    await gone();
    expect(screen.getByText('Added 3 photos.')).toBeInTheDocument();
    // Each waits for the entry's publish, in the folder of the list's own pictures.
    expect(api.upload.mock.calls.map((call) => call.slice(1))).toEqual(
      ['one', 'two', 'three'].map((name) => [
        `${name}.svg`,
        'src/assets/events',
        { withNextSave: true },
      ]),
    );
    const boxes = screen.getAllByRole('textbox', { name: 'Alt text' });
    await waitFor(() => {
      expect(boxes[0]).toHaveFocus();
    });
    expect(screen.getByRole('button', { name: /^The quad in fall/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expectNoViolations();
    expect(await savedPhotos(user, api)).toEqual([
      quad,
      { src: '../../assets/events/one.svg' },
      { src: '../../assets/events/two.svg' },
      { src: '../../assets/events/three.svg' },
    ]);
  });

  it('adds the ticked ones already in the site, in the order they were ticked', async () => {
    const { api, user, dialog } = await open();
    expect(within(dialog).getByRole('button', { name: 'Add the chosen photos' })).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: /stage\.jpg/ }));
    await user.click(within(dialog).getByRole('checkbox', { name: /barn\.jpg/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add 2 photos' }));
    await gone();
    expect(api.upload).not.toHaveBeenCalled();
    expect(await savedPhotos(user, api)).toEqual([
      { src: '../../assets/events/stage.jpg' },
      { src: '../../assets/events/barn.jpg' },
    ]);
  });

  it('uses a picture that’s already in the site instead of uploading it again', async () => {
    const bytes = new TextEncoder().encode(svgText('one'));
    const api = fakeApi({
      media: [
        ...media,
        { path: 'src/assets/logo.svg', size: 9, hash: await gitBlobSha(bytes), usedBy: [] },
      ],
    });
    const { user, input } = await open({ api });
    await user.upload(input, [svg('one'), svg('two')]);
    await gone();
    expect(api.upload).toHaveBeenCalledTimes(1);
    expect(await savedPhotos(user, api)).toEqual([
      { src: '../../assets/logo.svg' },
      { src: '../../assets/events/two.svg' },
    ]);
  });

  it('knows a picture a developer added, with the metadata an upload loses', async () => {
    const bytes = new Uint8Array(
      readFileSync(join(process.cwd(), 'apps/playground/fixtures/uploads/portrait-exif-6.jpg')),
    );
    const path = 'src/assets/band.jpg';
    const api = fakeApi({
      media: [...media, { path, size: 9, hash: await gitBlobSha(bytes), usedBy: [] }],
    });
    const { user, input } = await open({ api });
    await user.upload(input, new File([bytes], 'IMG_1.jpg', { type: 'image/jpeg' }));
    await gone();
    expect(api.upload).not.toHaveBeenCalled();
    expect(await savedPhotos(user, api)).toEqual([{ src: '../../assets/band.jpg' }]);
  });

  it('says which can’t be added and which are large, before anything is uploaded', async () => {
    const { api, user, dialog, input } = await open();
    const heic = new File([new Uint8Array([1, 2, 3])], 'notes.png', { type: 'image/png' });
    await user.upload(input, [svg('one'), heic, svg('huge', 6 * 1024 * 1024), svg('two')]);
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('notes.png isn’t an image this site can use');
    expect(alert).toHaveTextContent(/huge\.svg, 6\.0 MB/);
    expect(api.upload).not.toHaveBeenCalled();
    // The question takes focus in an effect, which can run just after it's drawn.
    await waitFor(() => {
      expect(within(alert).getAllByRole('button')[0]).toHaveFocus();
    });
    await expectNoViolations();
    await user.click(
      within(alert).getByRole('button', { name: 'Add 2 photos without the large ones' }),
    );
    await gone();
    expect(api.upload.mock.calls.map((call) => call[1] as unknown)).toEqual(['one.svg', 'two.svg']);
  });

  it('keeps the order when one upload fails and is tried again', async () => {
    const api = fakeApi({ media });
    api.upload
      .mockResolvedValueOnce({ ok: true, path: 'src/assets/events/one.svg', reused: false })
      .mockRejectedValueOnce(new Error('Vesper couldn’t reach GitHub.'));
    const { user, dialog, input } = await open({ api });
    await user.upload(input, [svg('one'), svg('two'), svg('three')]);
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('two.svg: Vesper couldn’t reach GitHub.');
    expect(within(alert).getByRole('button', { name: 'Add the other 2 photos' })).toBeVisible();
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    await gone();
    expect(api.upload).toHaveBeenCalledTimes(4);
    expect(await savedPhotos(user, api)).toEqual([
      { src: '../../assets/events/one.svg' },
      { src: '../../assets/events/two.svg' },
      { src: '../../assets/events/three.svg' },
    ]);
  });

  it('closed part way, stops there, and keeps what was already uploaded', async () => {
    const api = fakeApi({ media });
    let finish: (value: unknown) => void = () => undefined;
    api.upload
      .mockResolvedValueOnce({ ok: true, path: 'src/assets/events/one.svg', reused: false })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }) as never,
      );
    const { user, dialog, input } = await open({ api });
    await user.upload(input, [svg('one'), svg('two'), svg('three')]);
    expect(await within(dialog).findByText('Uploading 2 of 3…')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await gone();
    finish({ ok: true, path: 'src/assets/events/two.svg', reused: false });
    await screen.findByRole('button', { name: /^two\.svg/ });
    expect(api.upload).toHaveBeenCalledTimes(2);
    expect(await savedPhotos(user, api)).toEqual([
      { src: '../../assets/events/one.svg' },
      { src: '../../assets/events/two.svg' },
    ]);
  });

  it('takes no more than the list holds', async () => {
    const manifest = withPhotos((photos) => {
      photos.constraints = { ...photos.constraints, max: 3 };
    });
    const { api, user, dialog, input } = await open({ photos: [quad], manifest });
    await user.upload(input, [svg('one'), svg('two'), svg('three')]);
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('three.svg doesn’t fit: the list takes 2 photos more.');
    await user.click(within(alert).getByRole('button', { name: 'Add the other 2 photos' }));
    await gone();
    expect(api.upload).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Add photos' })).toBeDisabled();
    expect(screen.getByText('At most 3 photos.')).toBeInTheDocument();
  });

  it('stores plain image() items as paths, and goes to the first new row', async () => {
    const manifest = withPhotos((photos) => {
      photos.label = 'Gallery';
      photos.children = [
        { path: ['photos', '[]'], kind: 'image', label: 'Item', required: true, widget: 'image' },
      ];
    });
    const { api, user, input } = await open({ manifest });
    await user.upload(input, [svg('one'), svg('two')]);
    await gone();
    expect(screen.getByText('Added 2 images.')).toBeInTheDocument();
    const row = screen.getByRole('button', { name: /^\S*one\.svg$/ });
    await waitFor(() => {
      expect(row).toHaveFocus();
    });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(await savedPhotos(user, api)).toEqual([
      '../../assets/events/one.svg',
      '../../assets/events/two.svg',
    ]);
  });

  /** The photos as a gallery of captioned pictures: an image, then its caption. */
  const captioned = (image: Partial<FieldModel>, itemKey = 'picture') =>
    withPhotos((photos) => {
      const [item] = photos.children ?? [];
      const under = (field: FieldModel): FieldModel => ({
        ...field,
        path: ['photos', '[]', itemKey, ...field.path.slice(2)],
        ...(field.children ? { children: field.children.map(under) } : {}),
      });
      if (!item) return;
      photos.children = [
        {
          path: ['photos', '[]'],
          kind: 'object',
          label: 'Item',
          required: true,
          children: [
            { ...under(item), label: 'Picture', ...image },
            {
              path: ['photos', '[]', 'caption'],
              kind: 'string',
              label: 'Caption',
              required: false,
              widget: 'text',
            },
          ],
        },
      ];
    });

  it('starts captioned pictures from their pictures, with room for the captions', async () => {
    const { api, user, input } = await open({ manifest: captioned({}) });
    expect(screen.getByRole('button', { name: 'Upload images' })).toBeInTheDocument();
    await user.upload(input, [svg('one'), svg('two')]);
    await gone();
    expect(screen.getByText('Added 2 photos.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByRole('textbox', { name: 'Alt text' })[0]).toHaveFocus();
    });
    const [first] = screen.getAllByRole('textbox', { name: /^Caption/ });
    if (!first) throw new Error('no caption');
    await user.type(first, 'The band');
    await expectNoViolations();
    expect(await savedPhotos(user, api)).toEqual([
      { picture: { src: '../../assets/events/one.svg' }, caption: 'The band' },
      { picture: { src: '../../assets/events/two.svg' } },
    ]);
  });

  it('goes to the caption where the picture is a plain image()', async () => {
    const plain = { kind: 'image' as const, widget: 'image', children: [] };
    const { api, user, input } = await open({ manifest: captioned(plain) });
    await user.upload(input, [svg('one')]);
    await gone();
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /^Caption/ })).toHaveFocus();
    });
    expect(await savedPhotos(user, api)).toEqual([{ picture: '../../assets/events/one.svg' }]);
  });

  it('adds an empty item where the picture is optional', async () => {
    const api = fakeApi({ media });
    api.readEntry.mockResolvedValue(concert());
    renderStudio('#/c/events/e/harvest-concert', { api, manifest: captioned({ required: false }) });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Add photo' }));
    expect(await screen.findByRole('button', { name: 'Choose image' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('leaves a list whose items have the site’s own widget to that widget', async () => {
    const manifest = withPhotos((photos) => {
      const [item] = photos.children ?? [];
      if (item) item.widget = 'lightbox';
    });
    const api = fakeApi({ media });
    api.readEntry.mockResolvedValue(concert());
    renderStudio('#/c/events/e/harvest-concert', {
      api,
      manifest,
      widgets: { lightbox: () => Promise.resolve({ default: () => <p>Lightbox</p> }) },
    });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Add photo' }));
    expect(await screen.findByText('Lightbox')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
