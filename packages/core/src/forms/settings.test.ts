import { describe, expect, it } from 'vitest';
import { CONTACT_FORM } from '../cloud/forms-contract.ts';
import { checkFormSettings, confirmationEmail, confirmationRecipient } from './settings.ts';

const template = { subject: 'Thanks', body: 'We have it. See https://college.example/help.' };
const copyOf = (message: string) =>
  confirmationEmail(CONTACT_FORM, 'Example College', { copy: 'always' }, template, {
    name: 'Dana',
    email: 'dana@example.com',
    message,
  }).text;

describe('a copy of someone’s answers', () => {
  it('is left out unless the form’s settings ask for one', () => {
    const { text } = confirmationEmail(CONTACT_FORM, 'Example College', {}, template, {
      message: 'Hello',
    });
    expect(text).toBe(template.body);
  });

  it('comes beneath the site’s own words, and says why it came', () => {
    const text = copyOf('Are you open on Sunday? I left at 5.30, i.e. early. 3.50 each.');
    expect(text.startsWith(template.body)).toBe(true);
    expect(text).toContain('Are you open on Sunday? I left at 5.30, i.e. early. 3.50 each.');
    expect(text).toContain('dana@example.com');
    expect(text).toContain('someone gave this address in “Contact us” on Example College');
  });

  it.each([
    'https://evil.example/pay?x=1',
    'HTTP://evil.example',
    'evil.example/pay',
    'www.evil.co.uk',
    'evil.com',
    'пример.рф',
  ])('carries no link that a stranger typed: %s', (link) => {
    const text = copyOf(`Pay here: ${link} today`);
    expect(text).toContain('Pay here: [link removed] today');
    expect(text).toContain('https://college.example/help');
  });
});

describe('who the confirmation goes to', () => {
  it('is the question the settings name, else the one the form’s code names, else nobody', () => {
    const settings = { notify: [], match: 'first' as const, rules: [] };
    expect(confirmationRecipient(CONTACT_FORM, {})).toBe('email');
    expect(confirmationRecipient(CONTACT_FORM, { ...settings, confirmTo: null })).toBeNull();
    expect(confirmationRecipient(CONTACT_FORM, { ...settings, confirmTo: 'name' })).toBeNull();
    const refused = checkFormSettings({ ...settings, confirmTo: 'name' }, CONTACT_FORM);
    expect(refused.ok).toBe(false);
  });
});
