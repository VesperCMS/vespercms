import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  brandLetter,
  brandLetterIcon,
  brandTokens,
  brandingCss,
  brandingNotes,
  readColor,
  type StudioBranding,
} from './branding.ts';

const purple: StudioBranding = { brand: '#701471', backgrounds: 'plain', bar: 'plain' };

describe('brandingCss', () => {
  it('writes the tokens as light-dark() pairs of numbers, and nothing for a plain bar', () => {
    const css = brandingCss(purple);
    expect(css).toMatch(/^:root\{--color-surface:light-dark\(oklch\(100\.00% 0\.0000 /);
    expect(css).toMatch(/--color-accent-fill:light-dark\(oklch\([\d. %]+\), oklch\([\d. %]+\)\);/);
    expect(css).not.toContain('data-brand-bar');
    expect(css).not.toContain('NaN');
  });

  it('gives the bar’s tokens the brand, inside the bar only', () => {
    const css = brandingCss({ ...purple, bar: 'brand' }, '.look', '.look header');
    const [page = '', bar = ''] = css.split('.look header{');
    expect(page).toContain('.look{');
    expect(page).not.toContain('--glass-fill');
    expect(bar).toContain('--glass-fill:100%');
    const on = /--color-content:([^;]+);/.exec(bar)?.[1];
    expect(on).toContain('oklch(100.00%');
  });

  it('stands a see-through picture on a tile only where it would vanish', () => {
    const tile = (branding: StudioBranding) =>
      /--brand-tile:([^;]+);/.exec(brandingCss(branding))?.[1];
    expect(tile(purple)).toBe('light-dark(transparent, transparent)');
    expect(tile({ ...purple, icon: { src: '/i', light: null } })).toBe(
      'light-dark(transparent, transparent)',
    );
    expect(tile({ ...purple, icon: { src: '/i', light: 0.02 } })).toBe(
      'light-dark(transparent, white)',
    );
    expect(tile({ ...purple, icon: { src: '/i', light: 1 } })).toBe(
      'light-dark(#1b1b1b, transparent)',
    );
    // On the brand's own bar, it's the bar the picture has to stand out from.
    expect(tile({ ...purple, bar: 'brand', icon: { src: '/i', light: 0.02 } })).toBe(
      'light-dark(white, white)',
    );
  });
});

describe('brandTokens', () => {
  it('takes a dark mode color of the organization’s own', () => {
    const own = brandTokens({ ...purple, dark: '#ffcc00' });
    expect(own.light).toEqual(brandTokens(purple).light);
    expect(own.dark).toEqual(brandTokens({ ...purple, brand: '#ffcc00' }).dark);
  });

  it('has tokens.css’s own neutrals as its warm sand', () => {
    const css = readFileSync(
      new URL('../../../ui/src/tokens.css', import.meta.url),
      'utf8',
    ).replace(/\s+/g, ' ');
    const { light, dark } = brandTokens({ brand: '#701471', backgrounds: 'sand' });
    const oklch = (color: readonly number[] = []) =>
      `oklch(${String(color[0])}% ${color[1] === 0 ? '0 0' : `${String(color[1])} ${String(color[2])}`})`;
    for (const name of [
      'surface',
      'surface-raised',
      'surface-sunken',
      'border',
      'border-strong',
      'content',
    ]) {
      expect(css).toContain(
        `--color-${name}: light-dark(${oklch(light[name])}, ${oklch(dark[name])})`,
      );
    }
  });
});

describe('the words and the letter', () => {
  it('says what became of the color', () => {
    expect(brandingNotes(purple)[0]).toBe(
      'In light mode the main button is your exact color, with white words.',
    );
    const yellow = brandingNotes({ ...purple, brand: '#ffcc00' });
    expect(yellow[0]).toBe('In light mode the main button is your exact color, with black words.');
    expect(yellow[1]).toMatch(/^Links in light mode are #[0-9a-f]{6}, a shade/);
    expect(yellow[2]).toMatch(/^In dark mode the main button is your exact color/);
    expect(brandingNotes({ ...purple, brand: '#c8102e' }).at(-1)).toContain('red of errors');
  });

  it('reads colors as people type them', () => {
    expect(readColor(' 701471 ')).toBe('#701471');
    expect(readColor('#FC0')).toBe('#ffcc00');
    for (const text of ['', 'purple', '#70147', 'red;}', '#70147g'])
      expect(readColor(text)).toBeNull();
  });

  it('draws the letter from the site’s name, which can’t break out of the picture', () => {
    expect(brandLetter(' école')).toBe('É');
    expect(brandLetter('')).toBe('V');
    expect(decodeURIComponent(brandLetterIcon('<b>', purple))).toContain('>&#60;</text>');
  });
});
