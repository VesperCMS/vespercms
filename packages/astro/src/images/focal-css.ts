import type { FocalPoint } from '@vespercms/core/images';

/*
 * The focal point where a page may have no inline styles. With Astro's
 * `security.csp` on, the browser refuses every `style` attribute, so `<Img>`
 * names the point in two attributes instead and one stylesheet holds a rule
 * for each whole percent. Astro does the same for its own `position`. The
 * stylesheet is only on sites with that setting (`virtual:vesper/images`).
 */

const X = 'data-vesper-focus-x';
const Y = 'data-vesper-focus-y';

const percent = (n: number) => String(Math.min(100, Math.max(0, Math.round(n * 100))));

export function focalAttributes(focus: FocalPoint): Record<string, string> {
  return { [X]: percent(focus.x), [Y]: percent(focus.y) };
}

export function focalCss(): string {
  const steps = Array.from({ length: 101 }, (_, n) => String(n));
  return [
    // Both attributes, so it outranks Astro's own rule for a responsive image's position.
    `[${X}][${Y}]{object-position:var(--vesper-focus-x) var(--vesper-focus-y)}`,
    ...steps.map((n) => `[${X}="${n}"]{--vesper-focus-x:${n}%}`),
    ...steps.map((n) => `[${Y}="${n}"]{--vesper-focus-y:${n}%}`),
  ].join('\n');
}
