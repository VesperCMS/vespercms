/*
 * A studio in an organization's own colours: one brand colour, worked out
 * into the studio's tokens for light and dark (DECISIONS.md, "A studio can
 * wear its organization's brand"). The hosted studio's page, the dashboard's
 * live picture and the tests share this, so what an admin sees while they
 * choose is what the studio gets.
 *
 * Colours are [lightness %, chroma, hue] in OKLCH, as in tokens.css.
 */

export type StudioBackgrounds = 'plain' | 'tint' | 'sand';

export type StudioBranding = {
  /** The brand colour, `#rrggbb`. */
  brand: string;
  /** The organization's own colour for dark mode; without one, it's worked out from `brand`. */
  dark?: string | null;
  /** White and near-black, those with a hint of the brand, or Vesper's own warm sand. */
  backgrounds: StudioBackgrounds;
  /** Whether the top bar takes the brand colour. */
  bar: 'plain' | 'brand';
  icon?: {
    src: string;
    /** How light a see-through picture is (relative luminance, 0 to 1); null when it has no gaps. */
    light: number | null;
  } | null;
};

type Color = readonly [lightness: number, chroma: number, hue: number];
type Theme = 'light' | 'dark';
export type BrandTokens = Record<Theme, Record<string, Color>>;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

type Rgb = readonly [number, number, number];
const each = ([r, g, b]: Rgb, change: (v: number) => number): Rgb => [
  change(r),
  change(g),
  change(b),
];

/** OKLCH to linear-light sRGB (Björn Ottosson's OKLab matrices). */
function toLinear([l, c, h]: Color): Rgb {
  const L = l / 100;
  const hue = (h * Math.PI) / 180;
  const a = c * Math.cos(hue);
  const b = c * Math.sin(hue);
  const x = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
}

const inGamut = (color: Color) => toLinear(color).every((v) => v >= -0.0005 && v <= 1.0005);

/** The same lightness and hue, with as much of the colour as a screen can show there. */
function fit([l, c, h]: Color): Color {
  if (inGamut([l, c, h])) return [l, c, h];
  let low = 0;
  let high = c;
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2;
    if (inGamut([l, middle, h])) low = middle;
    else high = middle;
  }
  return [l, low, h];
}

function fromHex(hex: string): Color {
  const at = (i: number) => decode(parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = [at(1), at(3), at(5)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(a, bb);
  // A grey's hue is rounding error, and would tint whatever is mixed from it.
  if (chroma < 0.002) return [lightness * 100, 0, 0];
  return [lightness * 100, chroma, ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360];
}

const toHex = (color: Color) =>
  `#${each(toLinear(color), (v) => Math.round(encode(clamp(v)) * 255))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;

const css = ([l, c, h]: Color) => `oklch(${l.toFixed(2)}% ${c.toFixed(4)} ${h.toFixed(1)})`;

const luminanceOf = ([r, g, b]: Rgb) => 0.2126 * clamp(r) + 0.7152 * clamp(g) + 0.0722 * clamp(b);
const luminance = (color: Color) => luminanceOf(toLinear(color));
const ratioOf = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const ratio = (a: Color, b: Color) => ratioOf(luminance(a), luminance(b));

/** A see-through colour's luminance over another, mixed as browsers do. */
function over(top: Color, alpha: number, under: Color): number {
  const gamma = (color: Color) => each(toLinear(color), (v) => encode(clamp(v)));
  const [r, g, b] = gamma(top);
  const [ur, ug, ub] = gamma(under);
  const mix = (t: number, u: number) => decode(alpha * t + (1 - alpha) * u);
  return luminanceOf([mix(r, ur), mix(g, ug), mix(b, ub)]);
}

const BLACK: Color = [0, 0, 0];
const WHITE: Color = [100, 0, 0];
/** tokens.css's glass and afterglow, which text sits on too. */
const GLASS = 0.88;
const GLASS_RAISED = 0.93;
const AFTERGLOW = 0.22;
/** A little over 4.5:1, for the rounding between here and the screen. */
const READABLE = 4.55;

/** [lightness, share of the brand's hue]: a hint at most, and none on plain backgrounds. */
const NEUTRALS: Record<Theme, Record<string, readonly [number, number]>> = {
  light: {
    surface: [100, 0],
    'surface-raised': [100, 0],
    'surface-sunken': [97, 0.005],
    border: [91, 0.008],
    'border-strong': [60, 0.012],
    content: [22, 0.012],
    'content-muted': [47, 0.014],
  },
  dark: {
    surface: [17, 0.007],
    'surface-raised': [21.5, 0.008],
    'surface-sunken': [13.5, 0.006],
    border: [30, 0.01],
    'border-strong': [58, 0.012],
    content: [96, 0.004],
    'content-muted': [75, 0.01],
  },
};

/** tokens.css's own neutrals, for contrast against them; a test keeps the two the same. */
const SAND: Record<Theme, Record<string, Color>> = {
  light: {
    surface: [98.5, 0.008, 70],
    'surface-raised': [100, 0, 0],
    'surface-sunken': [96, 0.012, 70],
    border: [90.5, 0.016, 70],
    'border-strong': [61, 0.022, 70],
    content: [25, 0.018, 60],
    'content-muted': [48, 0.022, 60],
  },
  dark: {
    surface: [21, 0.01, 60],
    'surface-raised': [25, 0.011, 60],
    'surface-sunken': [17.5, 0.009, 60],
    border: [33, 0.013, 60],
    'border-strong': [58, 0.016, 60],
    content: [95, 0.01, 70],
    'content-muted': [76, 0.016, 70],
  },
};

/** The nearest lightness, going one way, at which `good` holds. */
function toward(
  start: number,
  step: number,
  at: (l: number) => Color,
  good: (c: Color) => boolean,
) {
  let color = at(start);
  for (let l = start; l >= 0 && l <= 100; l += step) {
    color = at(l);
    if (good(color)) break;
  }
  return color;
}

function side(theme: Theme, brand: Color, backgrounds: StudioBackgrounds): Record<string, Color> {
  const dark = theme === 'dark';
  const [lightness, chroma, hue] = brand;
  const grey = chroma < 0.03;
  const step = dark ? 0.5 : -0.5;

  const neutral = (name: string): Color => {
    if (backgrounds === 'sand') return SAND[theme][name] ?? BLACK;
    const [l, hint] = NEUTRALS[theme][name] ?? [0, 0];
    return fit([l, backgrounds === 'tint' && !grey ? hint : 0, hue]);
  };
  const surface = neutral('surface');
  const raised = neutral('surface-raised');

  // The selected row, and hovered: a wash of the brand, too pale to fight the text.
  const wash = Math.min(chroma, dark ? 0.06 : 0.034);
  const subtle = fit([dark ? 29 : 95, wash, hue]);
  const subtleHover = fit([dark ? 33 : 92.5, wash * 1.3, hue]);

  // Links and quiet buttons: the brand itself where it can be read everywhere
  // they appear, or else the nearest shade that can. A grey brand's are near
  // black or white, since a mid-grey link looks disabled.
  const grounds = [surface, raised, subtle].map(luminance);
  for (const under of [BLACK, WHITE])
    grounds.push(over(surface, GLASS, under), over(raised, GLASS_RAISED, under));
  const reads = (color: Color) =>
    [...grounds, ...(dark ? [over(color, AFTERGLOW, surface)] : [])].every(
      (ground) => ratioOf(luminance(color), ground) >= READABLE,
    );
  // Strong colours shimmer on near-black.
  const linkChroma = dark ? Math.min(chroma, 0.17) : chroma;
  const start = !grey ? lightness : dark ? Math.max(lightness, 90) : Math.min(lightness, 30);
  const accent = toward(start, step, (l) => fit([l, linkChroma, hue]), reads);
  // Hovered, further from the page, so it only gets easier to read.
  const accentHover = fit([
    Math.min(100, Math.max(0, accent[0] + (dark ? 6 : -6))),
    linkChroma,
    hue,
  ]);

  // Quiet text stays readable on the start screen's glow, which is mixed from the accent.
  let muted = neutral('content-muted');
  if (dark) {
    const glow = over(accent, AFTERGLOW, surface);
    muted = toward(
      muted[0],
      0.5,
      (l) => fit([l, muted[1], muted[2]]),
      (color) => ratioOf(luminance(color), glow) >= READABLE,
    );
  }

  // Words on the brand: white where they can be read, or else near-black.
  const words = (ground: Color): Color | null =>
    ([WHITE, [16, grey ? 0 : 0.02, hue]] as const)
      .map(fit)
      .find((word) => ratio(word, ground) >= 4.5) ?? null;
  // Hovered, away from its words, so they too only get easier to read.
  const hovered = ([l]: Color, word: Color) =>
    fit([Math.min(100, Math.max(0, l + (word[0] > 50 ? -5 : 4))), chroma, hue]);

  // The main button: the exact brand colour wherever it stands out from the
  // page. Its words say it's a button, so on white a pale yellow may stay.
  const least = dark ? 3 : 1.25;
  const stands = (color: Color) => ratio(color, surface) >= least && ratio(color, raised) >= least;
  // Black becomes near-white in the dark, and white near-black in the light.
  const inverted: Color = [dark ? 93 : 22, chroma, hue];
  const own = stands(brand) ? brand : grey ? inverted : brand;
  const works = (color: Color) => stands(color) && words(color) !== null;
  const fill = works(own) ? own : toward(own[0], step, (l) => fit([l, chroma, hue]), works);
  const onFill = words(fill) ?? WHITE;

  // The top bar: exact in both themes, since a bar needn't stand out as a button does.
  const bar =
    words(brand) !== null
      ? brand
      : toward(
          lightness,
          -0.5,
          (l) => fit([l, chroma, hue]),
          (color) => words(color) !== null,
        );
  const onBar = words(bar) ?? WHITE;

  return {
    surface,
    'surface-raised': raised,
    'surface-sunken': neutral('surface-sunken'),
    border: neutral('border'),
    'border-strong': neutral('border-strong'),
    content: neutral('content'),
    'content-muted': muted,
    accent,
    'accent-hover': accentHover,
    'accent-subtle': subtle,
    'accent-subtle-hover': subtleHover,
    'accent-fill': fill,
    'accent-fill-hover': hovered(fill, onFill),
    'on-accent': onFill,
    bar,
    'bar-hover': hovered(bar, onBar),
    'on-bar': onBar,
  };
}

/** The tokens a brand changes, in both themes, by their names in tokens.css (and the top bar's three). */
export function brandTokens({
  brand,
  dark,
  backgrounds,
}: Pick<StudioBranding, 'brand' | 'dark' | 'backgrounds'>): BrandTokens {
  return {
    light: side('light', fromHex(brand), backgrounds),
    dark: side('dark', fromHex(dark ?? brand), backgrounds),
  };
}

/** A see-through picture this close to what's behind it would vanish. */
const VANISHES = 2.2;

/**
 * The brand as CSS, over tokens.css. Every value is a number this file made,
 * so nothing an admin typed reaches the page. `root` and `bar` say where:
 * the studio's page, or the dashboard's picture of one.
 */
export function brandingCss(branding: StudioBranding, root = ':root', bar = '[data-brand-bar]') {
  const tokens = brandTokens(branding);
  const pair = (name: string) => {
    const [light, dark] = [tokens.light[name], tokens.dark[name]];
    return light && dark ? `light-dark(${css(light)}, ${css(dark)})` : '';
  };
  const names = Object.keys(tokens.light).filter((name) => !/(^|-)bar(-|$)/.test(name));
  // A see-through picture stands on a white tile, or a pale one on black, where it would vanish.
  const light = branding.icon?.light ?? null;
  const tile = (theme: Theme) => {
    const ground = tokens[theme][branding.bar === 'brand' ? 'bar' : 'surface'] ?? WHITE;
    if (light === null || ratioOf(light, luminance(ground)) >= VANISHES) return 'transparent';
    return light > 0.4 ? '#1b1b1b' : 'white';
  };
  // In the bar, the names mean what they do on a page of the brand colour, so
  // everything in it follows without knowing.
  const inBar: Record<string, string> = {
    surface: 'bar',
    'surface-sunken': 'bar-hover',
    border: 'on-bar',
    'border-strong': 'on-bar',
    content: 'on-bar',
    'content-muted': 'on-bar',
    accent: 'on-bar',
    'accent-hover': 'on-bar',
    'accent-subtle': 'bar-hover',
    'accent-subtle-hover': 'bar-hover',
    'accent-fill': 'on-bar',
    'accent-fill-hover': 'on-bar',
    'on-accent': 'bar',
    danger: 'on-bar',
    focus: 'on-bar',
    warning: 'on-bar',
  };
  return [
    `${root}{`,
    ...names.map((name) => `--color-${name}:${pair(name)};`),
    `--brand-tile:light-dark(${tile('light')}, ${tile('dark')});`,
    '}',
    ...(branding.bar === 'brand'
      ? [
          `${bar}{`,
          ...Object.entries(inBar).map(([name, from]) => `--color-${name}:${pair(from)};`),
          // Solid: what scrolls beneath would change the colour, and what can be read on it.
          '--glass-fill:100%;',
          '}',
        ]
      : []),
  ].join('');
}

/** What the brand's letter tile shows when there's no picture. */
export function brandLetter(siteName: string): string {
  return (Array.from(siteName.trim())[0] ?? 'V').toUpperCase();
}

/** The browser tab's icon when there's no picture: the name's first letter on the brand colour. */
export function brandLetterIcon(siteName: string, { brand, dark, backgrounds }: StudioBranding) {
  const tokens = brandTokens({ brand, dark: dark ?? null, backgrounds });
  const [fill, word] = [tokens.light['accent-fill'], tokens.light['on-accent']];
  const letter = brandLetter(siteName).replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${toHex(fill ?? BLACK)}"/><text x="16" y="23" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="600" font-size="20" fill="${toHex(word ?? WHITE)}">${letter}</text></svg>`,
  )}`;
}

/** A colour as people type one: `#abc`, `ABCDEF`; null when it isn't one. */
export function readColor(text: string): string | null {
  const digits = text.trim().toLowerCase().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`;
  if (/^[0-9a-f]{3}$/.test(digits)) return `#${digits.replace(/./g, '$&$&')}`;
  return null;
}

/** What became of the brand's colours, in words, for whoever is choosing them. */
export function brandingNotes(branding: StudioBranding): string[] {
  const { light, dark } = brandTokens(branding);
  const hex = (theme: Record<string, Color>, name: string) => toHex(theme[name] ?? BLACK);
  const asked = branding.dark ?? branding.brand;
  const button = hex(light, 'accent-fill');
  const darkButton = hex(dark, 'accent-fill');
  const notes = [
    button === branding.brand
      ? `In light mode the main button is your exact color, with ${(light['on-accent']?.[0] ?? 0) > 50 ? 'white' : 'black'} words.`
      : `In light mode the main button is ${button}, because your color was too hard to see or read there.`,
    hex(light, 'accent') === branding.brand
      ? 'Links in light mode are your exact color too.'
      : `Links in light mode are ${hex(light, 'accent')}, a shade that can be read on every background.`,
    darkButton === asked
      ? `In dark mode the main button is your exact ${branding.dark ? 'dark mode ' : ''}color, and links are ${hex(dark, 'accent')}.`
      : `In dark mode the main button is ${darkButton} and links are ${hex(dark, 'accent')}, so they stand out on a dark page.`,
  ];
  const [, chroma, hue] = fromHex(branding.brand);
  const near = (other: number) => chroma > 0.08 && Math.abs(((hue - other + 540) % 360) - 180) < 18;
  if (near(27))
    notes.push(
      'Your color is close to the red of errors. Errors and Delete always say so in words.',
    );
  if (near(150))
    notes.push('Your color is close to the green of Live, which always says Live too.');
  if (near(300))
    notes.push('Your color is close to the violet of Scheduled, which always says Scheduled too.');
  return notes;
}
