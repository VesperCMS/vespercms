import { describe, expect, it } from 'vitest';
import { previewStudio } from './index.ts';

describe('VESPER_PREVIEW_STUDIO', () => {
  it('is the studio’s origin, whatever follows it', () => {
    expect(previewStudio('https://x.vespersite.net/#/c/docs')).toBe('https://x.vespersite.net');
    expect(previewStudio(undefined)).toBeNull();
    expect(previewStudio('')).toBeNull();
  });

  it('is refused when it isn’t an address', () => {
    expect(() => previewStudio('studio')).toThrow(/VESPER_PREVIEW_STUDIO/);
    expect(() => previewStudio('javascript:alert(1)')).toThrow(/VESPER_PREVIEW_STUDIO/);
  });
});
