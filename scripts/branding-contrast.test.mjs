import { brandTokens } from '@vespercms/core';
import { describe, expect, it } from 'vitest';
import { PAIRS, checkTokens, parseTokens } from './a11y-contrast.mjs';
import { readFileSync } from 'node:fs';

/*
 * Whatever colour an organization brings, every pair the studio draws meets
 * its WCAG threshold: the same pairs and check as tokens.css's own, over a
 * grid of the colours a screen has (black, white and the greys among them).
 */
const own = parseTokens(
  readFileSync(new URL('../packages/ui/src/tokens.css', import.meta.url), 'utf8'),
);
const BAR = [
  ['on-bar', 'bar', 4.5, 'the top bar in the brand colour'],
  ['on-bar', 'bar-hover', 4.5, 'a button in it, hovered'],
];
const steps = [0, 51, 102, 153, 204, 255];
const hex = (...rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => hex(r, g, b))));

describe('a branded studio', () => {
  it.each(['plain', 'tint', 'sand'])(
    'can be read in any color, on %s backgrounds',
    (backgrounds) => {
      const failed = colors.flatMap((brand) => {
        const { light, dark } = brandTokens({ brand, backgrounds });
        const { results } = checkTokens(
          { ...own, light: { ...own.light, ...light }, dark: { ...own.dark, ...dark } },
          { pairs: [...PAIRS, ...BAR] },
        );
        return results
          .filter((r) => !r.pass)
          .map((r) => `${brand} ${r.theme}: ${r.fg} on ${r.bg} is ${r.ratio.toFixed(2)}`);
      });
      expect(failed).toEqual([]);
    },
  );
});
