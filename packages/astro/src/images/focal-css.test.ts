import { describe, expect, it } from 'vitest';
import type { ImageMetadata } from 'astro';
import { focalAttributes, focalCss } from './focal-css.ts';
import { imageContext, planImg } from './plan.ts';
import { VESPER_IMAGE_SERVICE } from './register.ts';

const src = { src: '/a.jpg', width: 2400, height: 1600, format: 'jpg' } as ImageMetadata;
const hero = { src, alt: 'Boats', focus: { x: 0.624, y: 0.35 } };
const config = { service: { entrypoint: VESPER_IMAGE_SERVICE } };

describe('focal points on a site with a content security policy', () => {
  it('are attributes, with no style, and only there', () => {
    const plain = planImg({ image: hero }, imageContext(config, {}));
    expect(plain.style).toBe('object-position: 62.4% 35%');
    expect(plain).not.toHaveProperty('data-vesper-focus-x');
    const strict = planImg({ image: hero }, imageContext(config, {}, true));
    expect(strict).toMatchObject({ 'data-vesper-focus-x': '62', 'data-vesper-focus-y': '35' });
    expect(strict).not.toHaveProperty('style');
    expect(planImg({ image: { src, alt: '' } }, imageContext(config, {}, true))).not.toHaveProperty(
      'data-vesper-focus-x',
    );
  });

  it('keep a style the site set', () => {
    const plan = planImg({ image: hero, style: 'color: red' }, imageContext(config, {}, true));
    expect(plan.style).toBe('color: red');
  });

  it('have a rule for every point there can be', () => {
    const css = focalCss();
    for (const focus of [
      { x: 0, y: 1 },
      { x: 0.624, y: 0.35 },
    ]) {
      for (const [name, value] of Object.entries(focalAttributes(focus)))
        expect(css).toContain(`[${name}="${value}"]{--${name.replace('data-', '')}:${value}%}`);
    }
  });
});
