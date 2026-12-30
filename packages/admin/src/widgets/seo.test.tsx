// @vitest-environment jsdom
import type { EntryDocument, SaveRequest } from '@vespercms/core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoViolations, fakeApi, playgroundManifest, renderStudio } from '../test/helpers.tsx';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

const post = (seo?: Record<string, unknown>): EntryDocument => ({
  collection: 'blog',
  id: 'harbor',
  path: 'src/content/blog/harbor.md',
  version: 'v1',
  format: 'md',
  status: 'editable',
  data: {
    title: 'Harbor at dawn',
    summary: 'Boats leaving before the sun is up.',
    author: 'sam-okafor',
    category: 'news',
    publishedAt: { $date: '2026-09-01T00:00:00.000Z' },
    ...(seo ? { seo } : {}),
  },
  body: '\n',
});

async function openTab(seo?: Record<string, unknown>) {
  const api = fakeApi({ documents: { 'blog/harbor': post(seo) } });
  renderStudio('#/c/blog/e/harbor', { api, manifest: playgroundManifest });
  const user = userEvent.setup();
  await user.click(await screen.findByRole('tab', { name: 'SEO' }));
  const panel = await screen.findByRole('tabpanel', { name: 'SEO' });
  return { api, user, panel, preview: within(within(panel).getByRole('figure')) };
}

describe('the SEO tab', () => {
  it('previews the page’s own words until there are others, and saves only what’s typed', async () => {
    const { api, user, panel, preview } = await openTab();
    expect(preview.getByText('Harbor at dawn · Vesper playground')).toBeInTheDocument();
    expect(preview.getByText('Boats leaving before the sun is up.')).toBeInTheDocument();
    expect(preview.getByText(/\/blog\/harbor$/)).toBeInTheDocument();
    await expectNoViolations();

    await user.type(within(panel).getByRole('textbox', { name: /^Search title/ }), 'Sunrise');
    await user.type(
      within(panel).getByRole('textbox', { name: /^Search description/ }),
      'Where to watch.',
    );
    expect(preview.getByText('Sunrise · Vesper playground')).toBeInTheDocument();
    expect(preview.getByText('Where to watch.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.saveEntry).toHaveBeenCalled();
    });
    const saved = api.saveEntry.mock.calls.at(-1)?.[0] as SaveRequest & {
      data: Record<string, unknown>;
    };
    expect(saved.data.seo).toEqual({ title: 'Sunrise', description: 'Where to watch.' });
  });

  it('says so when the page is hidden from search engines', async () => {
    const { user, panel, preview } = await openTab({ noindex: true });
    expect(preview.getByText(/asked to leave this page out/)).toBeInTheDocument();
    await user.click(within(panel).getByRole('switch', { name: /Hide from search engines/ }));
    expect(preview.getByText('Harbor at dawn · Vesper playground')).toBeInTheDocument();
  });

  it('cuts a long description as a search result does', async () => {
    const { preview } = await openTab({ description: 'Boats and more boats. '.repeat(12) });
    expect(preview.getByText(/^Boats and more boats\..*…$/).textContent.length).toBeLessThan(157);
  });
});
