// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { cloud, open, opened, opener, press } from '../test/admin.tsx';
import { expectNoViolations } from '../test/helpers.tsx';
import { accessOf, draftOf, missingOf } from './access-form.ts';

/*
 * Admin → People, one screen at a time, against the fake cloud. Vesper's
 * window is a stand-in here; the real one, and the keyboard, are
 * e2e/cloud/people.spec.ts's.
 */

const person = (id: string) => cloud.people.find((one) => one.id === id);

describe('People', () => {
  it('is a site admin’s alone', async () => {
    await open('u_eve', '#/admin/people');
    expect(await screen.findByRole('heading', { level: 1, name: 'Not found' })).toBeInTheDocument();
  });

  it('lists everyone, and takes access away at once', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin');
    await user.click(await screen.findByRole('link', { name: /^People/ }));
    expect(await screen.findByText('Ada Admin (you)')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ada Admin/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Dee Desk/ })).toHaveTextContent('Forms only');
    await expectNoViolations();
    await user.click(screen.getByRole('link', { name: /^Eve Editor/ }));
    await user.click(await screen.findByRole('radio', { name: /^Contributor/ }));
    expect(screen.getByText('Saved here at once.')).toBeInTheDocument();
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Eve Editor’s access is saved.')).toBeInTheDocument();
    expect(person('u_eve')?.role).toBe('contributor');
    expect(opened).toHaveLength(0);
  });

  it('waits for Vesper’s window before giving more access', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/people/p/u_desk');
    await user.click(await screen.findByRole('radio', { name: /^Viewer/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes…' }));
    expect(await screen.findByText(/Waiting for you to confirm/)).toHaveFocus();
    await expectNoViolations();
    expect(opened[0]?.location.href).toContain('/confirm/');
    expect(person('u_desk')?.role).toBeUndefined();

    await press('cancel');
    expect(await screen.findByText(/^Cancelled in Vesper’s window/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Viewer/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save changes…' }));
    await screen.findByText(/Waiting for you to confirm/);
    await waitFor(() => {
      expect(opened[1]?.location.href).toContain('/confirm/');
    });
    await press('confirm');
    expect(await screen.findByText('Dee Desk’s access is saved.')).toBeInTheDocument();
    expect(person('u_desk')?.role).toBe('viewer');
  });

  it('offers a link when the browser blocks the window', async () => {
    opener.mockReturnValue(null);
    const user = userEvent.setup();
    await open('u_admin', '#/admin/people/p/u_desk');
    await user.click(await screen.findByRole('radio', { name: /^Viewer/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes…' }));
    const link = await screen.findByRole('link', { name: 'Open the window again' });
    expect(link.getAttribute('href')).toContain('/confirm/');
    await user.click(screen.getByRole('button', { name: 'Don’t do this' }));
    expect(screen.getByRole('button', { name: 'Save changes…' })).toBeInTheDocument();
  });

  it('invites someone, and withdraws it', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/people');
    await user.click(await screen.findByRole('link', { name: 'Invite someone' }));
    await user.click(await screen.findByRole('button', { name: 'Send invitation…' }));
    expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveFocus();
    await user.keyboard('jo@example.edu');
    await user.click(screen.getByRole('radio', { name: 'Only these forms' }));
    await user.click(screen.getByRole('button', { name: 'Send invitation…' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one form.');
    await user.click(screen.getByRole('checkbox', { name: 'Contact us' }));
    await expectNoViolations();
    await user.click(screen.getByRole('button', { name: 'Send invitation…' }));
    await screen.findByText(/Waiting for you to confirm/);
    await waitFor(() => {
      expect(opened[0]?.location.href).toContain('/confirm/');
    });
    await press('confirm');
    expect(
      await screen.findByText(/^The invitation to jo@example.edu is sent/),
    ).toBeInTheDocument();
    const invited = screen.getByRole('region', { name: 'Invited' });
    await user.click(within(invited).getByRole('button', { name: /^Withdraw/ }));
    expect(await screen.findByText(/is withdrawn/)).toBeInTheDocument();
    expect(cloud.state.invites).toEqual([]);
  });

  it('says an invitation is withdrawn when that comes before the list’s own news', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/people');
    await user.click(await screen.findByRole('link', { name: 'Invite someone' }));
    await user.type(await screen.findByRole('textbox', { name: 'Email address' }), 'jo@x.edu');
    await user.click(screen.getByRole('button', { name: 'Send invitation…' }));
    await screen.findByText(/Waiting for you to confirm/);
    await waitFor(() => {
      expect(opened[0]?.location.href).toContain('/confirm/');
    });
    await press('confirm');
    // Pressed the moment it's drawn, before "is sent" has been said.
    fireEvent.click(await screen.findByRole('button', { name: /^Withdraw the invitation/ }));
    await waitFor(() => {
      expect(cloud.state.invites).toEqual([]);
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.getByText(/is withdrawn/)).toBeInTheDocument();
  });

  it('removes someone after asking', async () => {
    const user = userEvent.setup();
    await open('u_admin', '#/admin/people/p/u_eve');
    await user.click(await screen.findByRole('button', { name: 'Remove from the site…' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    expect(await screen.findByText('Eve Editor is no longer on this site.')).toBeInTheDocument();
    expect(person('u_eve')).toBeUndefined();
  });
});

describe('the access form', () => {
  it('keeps what a role can’t use, and gives only what it can', () => {
    const draft = draftOf({
      role: 'editor',
      grants: [
        { collection: 'pages', match: 'admissions/**', publish: false },
        { collection: 'blog' },
      ],
      forms: ['contact'],
    });
    expect(draft.needsApproval).toBe(true);
    expect(accessOf({ ...draft, role: 'viewer' })).toEqual({
      role: 'viewer',
      grants: null,
      forms: ['contact'],
    });
    expect(accessOf({ ...draft, role: 'contributor' }).grants).toEqual([
      { collection: 'pages', match: 'admissions/**' },
      { collection: 'blog' },
    ]);
    expect(missingOf({ ...draft, someForms: [] })).not.toBeNull();
    expect(missingOf({ ...draft, role: 'admin', someForms: [] })).toBeNull();
  });
});
