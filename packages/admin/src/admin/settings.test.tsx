// @vitest-environment jsdom
import { brandingCss } from '@vespercms/core';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { cloud, open, opened, press } from '../test/admin.tsx';
import { expectNoViolations } from '../test/helpers.tsx';

/*
 * Admin's other parts, one screen at a time, against the fake cloud. The
 * windows themselves, the panes and the keyboard are e2e/cloud/settings.spec.ts's.
 */

/** Types a secret on Vesper's page, as the admin would in its window. */
async function keep(value: string): Promise<void> {
  await cloud.fetch(opened.at(-1)?.location.href ?? '', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ value }).toString(),
  });
  window.dispatchEvent(new Event('focus'));
}

describe('Admin', () => {
  it('lists its parts, with how each stands', async () => {
    await open('u_admin', '#/admin');
    const row = await screen.findByRole('link', { name: /^People/ });
    await waitFor(() => {
      expect(row).toHaveTextContent('3 people');
    });
    expect(screen.getByRole('link', { name: /^Email and spam/ })).toHaveTextContent(
      'No emails are sent yet',
    );
    expect(screen.getByRole('link', { name: /^Branding/ })).toHaveTextContent('Vesper’s own look');
    await expectNoViolations();
  });

  it('is a site admin’s alone', async () => {
    await open('u_eve', '#/admin/email');
    expect(await screen.findByRole('heading', { level: 1, name: 'Not found' })).toBeInTheDocument();
  });

  it('hears of a key kept in Vesper’s window, and never takes one itself', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/email');
    await user.click(await screen.findByRole('button', { name: 'Add an email key…' }));
    expect(screen.getByText(/Vesper’s window is open/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await expectNoViolations();
    await keep('re_test');
    expect(await screen.findByText('The email key is saved.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace the email key…' })).toBeInTheDocument();
  });

  it('wears the branding as it’s chosen, saves it, and puts it back', async () => {
    const user = userEvent.setup();
    const purple = { brand: '#7a1fa2', backgrounds: 'plain', bar: 'plain' } as const;
    const css = () => document.getElementById('vesper-brand')?.textContent ?? '';
    await open('u_admin', '#/admin/branding');
    await user.type(await screen.findByRole('textbox', { name: 'Brand color' }), '#7a1fa2');
    await waitFor(() => {
      expect(css()).toBe(brandingCss({ ...purple, dark: null, icon: null }));
    });
    expect(cloud.state.branding).toBeNull();
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/^The branding is saved/)).toBeInTheDocument();
    expect(cloud.state.branding).toMatchObject({ brand: '#7a1fa2' });
    await user.click(screen.getByRole('button', { name: 'Use Vesper’s own look…' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Use Vesper’s own look',
      }),
    );
    expect(await screen.findByText('The studio has Vesper’s own look again.')).toBeInTheDocument();
    expect(cloud.state.branding).toBeNull();
    expect(css()).toBe('');
  });

  it('says which Vesper the site is built with, and how to have the newer one', async () => {
    const user = userEvent.setup();
    cloud.state.updates.can = false;
    await open('u_admin', '#/admin/updates');
    expect(await screen.findByText('An update is ready.')).toBeInTheDocument();
    expect(screen.getByText(/built with Vesper 0\.1\.0-next\.12/)).toHaveTextContent(
      /0\.1\.0-next\.13, from December 30, 2026/,
    );
    expect(screen.getByText('<ClientRouter>').tagName).toBe('CODE');
    await user.click(screen.getByRole('button', { name: 'Copy the command' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(
      'npm install --save-exact vespercms@0.1.0-next.13',
    );
    await expectNoViolations();

    const none = { can: false, back: null, run: null };
    cloud.state.updates = { version: '0.1.0-next.13', offered: null, ...none };
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByText(/^This site is up to date/)).toBeInTheDocument();
    cloud.state.updates = { version: null, offered: null, ...none };
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByText(/doesn’t know this site’s version yet/)).toBeInTheDocument();
  });

  /** An update on its way to the end a test chose, a look at a time. */
  const update = async (ends: typeof cloud.state.updateEnds) => {
    const user = userEvent.setup();
    cloud.state.updateEnds = ends;
    await open('u_admin', '#/admin/updates');
    await user.click(await screen.findByRole('button', { name: 'Update this site' }));
    const heading = await screen.findByRole('heading', {
      name: 'Changing the site to Vesper 0.1.0-next.13',
    });
    expect(heading).toHaveFocus();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent(/^Make a private/);
    await expectNoViolations();
    return user;
  };
  const LOOKS = { timeout: 30_000 };

  it('puts the newer Vesper in the site, and can go back', { timeout: 60_000 }, async () => {
    const user = await update('done');
    expect(
      await screen.findByRole('heading', { name: 'The site is on Vesper 0.1.0-next.13' }, LOOKS),
    ).toHaveFocus();
    expect(screen.getByText(/compared 33 pages. Every one reads the same/)).toBeInTheDocument();
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Go back to 0.1.0-next.12' }));
    await screen.findByRole('heading', { name: 'Changing the site to Vesper 0.1.0-next.12' });
  });

  it('asks before pages that read differently go live', { timeout: 60_000 }, async () => {
    const user = await update('asks');
    await screen.findByRole('heading', { name: 'Some pages read differently' }, LOOKS);
    expect(screen.getByText('Your email address (required)')).toBeInTheDocument();
    expect(screen.getByText('There’s no such page.')).toBeInTheDocument();
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Don’t change it' }));
    expect(await screen.findByText('The site stays on 0.1.0-next.12.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update this site' })).toBeEnabled();
  });

  it('says what the build said when it stops', { timeout: 60_000 }, async () => {
    const user = await update('stopped');
    await screen.findByRole(
      'heading',
      { name: 'The change to Vesper 0.1.0-next.13 stopped' },
      LOOKS,
    );
    await user.click(screen.getByRole('button', { name: 'Copy this for your developer' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toContain('This version needs Astro 8');
    await expectNoViolations();
  });

  it('names a color it can’t read, and goes to it', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/branding');
    const color = await screen.findByRole('textbox', { name: 'Brand color' });
    await user.type(color, 'navy-ish');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(color).toHaveFocus();
    expect(color).toHaveAccessibleDescription(/Enter a color code/);
  });

  it('waits for Vesper’s window before changing the addresses', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/addresses');
    const live = await screen.findByRole('textbox', { name: 'The live site' });
    await user.clear(live);
    await user.type(live, 'nowhere');
    await user.click(screen.getByRole('button', { name: 'Save changes…' }));
    expect(live).toHaveFocus();
    expect(live).toBeInvalid();
    await user.clear(live);
    await user.type(live, 'https://new.example.edu');
    await user.click(screen.getByRole('button', { name: 'Save changes…' }));
    await screen.findByText(/Waiting for you to confirm/);
    await waitFor(() => {
      expect(opened[0]?.location.href).toContain('/confirm/');
    });
    await expectNoViolations();
    await press('confirm');
    expect(await screen.findByText('The addresses are saved.')).toBeInTheDocument();
    expect(cloud.state.addresses.production).toBe('https://new.example.edu/');
  });

  it('asks for a deploy hook before it asks the host, and keeps it under another choice', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/schedule');
    await user.click(await screen.findByRole('radio', { name: /^Ask the host/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add the host’s deploy hook first');
    await user.click(screen.getByRole('button', { name: 'Add the deploy hook…' }));
    await keep('https://hooks.example/build/1');
    expect(await screen.findByText('The deploy hook is saved.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Wait for the site/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Scheduled publishing is saved.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace the deploy hook…' })).toBeInTheDocument();
    await expectNoViolations();
  });

  it('lists what became of the last scheduled changes', async () => {
    const at = new Date(Date.now() - 3_600_000).toISOString();
    cloud.state.schedule.results.set('a', {
      at,
      change: 'publish',
      path: 'src/content/events/gone.md',
      state: 'started',
    });
    cloud.state.schedule.holds.push({
      id: 'b',
      drafts: [],
      at: new Date(Date.now() - 60_000).toISOString(),
      by: { id: 'u_admin', name: 'Ada Admin' },
      path: 'src/content/events/held.md',
      state: 'failed',
      message: 'GitHub refused it.',
    });
    await open('u_admin', '#/admin/schedule');
    const heading = await screen.findByRole('heading', { name: 'Recent scheduled changes' });
    const rows = within(heading.closest('section') as HTMLElement).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^held\.mdFailed · to go live .*GitHub refused it\.$/),
      expect.stringMatching(/^gone\.mdRebuilding · to go live /),
    ]);
    await expectNoViolations();
  });

  it('says where the site is published to', async () => {
    await open('u_admin', '#/admin/repository');
    expect(await screen.findByRole('link', { name: /on Vesper’s page/ })).toHaveAttribute(
      'href',
      expect.stringContaining('#repository'),
    );
    await expectNoViolations();
  });
});
