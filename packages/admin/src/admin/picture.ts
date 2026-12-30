/*
 * What Branding makes of a picture in the browser: a small square PNG, how
 * light it is, and the colours it uses. Nothing leaves the browser until the
 * branding is saved.
 */

const SIZE = 256;

export type Prepared = {
  /** A `data:` address of the PNG. */
  src: string;
  /** Relative luminance of a see-through picture, 0 to 1; null when it has no gaps. */
  light: number | null;
  /** `#rrggbb`, the most used first. */
  colors: string[];
};

function dataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      reject(new Error('The picture couldn’t be read.'));
    };
    reader.readAsDataURL(file);
  });
}

/** Any picture the browser can draw, turned as its camera says. */
async function open(file: File): Promise<HTMLImageElement> {
  const image = new Image();
  // The page's policy allows data: pictures, not blob: ones.
  image.src = await dataUrl(file);
  await image.decode();
  return image;
}

/** Any picture the browser can draw, an SVG included, as a square PNG. */
export async function prepare(file: File): Promise<Prepared> {
  const image = await open(file);
  // An SVG with no size of its own says 0 in some browsers; it's drawn square.
  const width = image.naturalWidth || SIZE;
  const height = image.naturalHeight || SIZE;
  const scale = SIZE / Math.max(width, height);
  const [w, h] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
  const [x, y] = [Math.floor((SIZE - w) / 2), Math.floor((SIZE - h) / 2)];
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser can’t draw the picture.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, x, y, w, h);
  // Only where the picture is: the bands beside a wide one aren't gaps in it.
  const { data } = context.getImageData(x, y, w, h);
  return {
    src: canvas.toDataURL('image/png'),
    light: lightness(data),
    colors: colorsOf(data),
  };
}

const linear = (value: number) => {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export function lightness(data: Uint8ClampedArray): number | null {
  let clear = 0;
  let solid = 0;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r = 0, g = 0, b = 0, alpha = 0] = data.subarray(i, i + 4);
    if (alpha < 128) {
      clear++;
      continue;
    }
    solid++;
    sum += 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  }
  // A rounded corner or two isn't a see-through picture.
  if (solid === 0 || clear / (clear + solid) < 0.1) return null;
  return sum / solid;
}

/** Up to four colors a picture uses, leaving out white, black and greys. */
export function colorsOf(data: Uint8ClampedArray): string[] {
  const groups = new Map<number, { count: number; exact: Map<number, number> }>();
  for (let i = 0; i < data.length; i += 4) {
    const [r = 0, g = 0, b = 0, alpha = 0] = data.subarray(i, i + 4);
    if (alpha < 250 || Math.max(r, g, b) - Math.min(r, g, b) < 40) continue;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const group = groups.get(key) ?? { count: 0, exact: new Map<number, number>() };
    const value = (r << 16) | (g << 8) | b;
    group.count++;
    group.exact.set(value, (group.exact.get(value) ?? 0) + 1);
    groups.set(key, group);
  }
  const total = data.length / 4;
  const found: number[] = [];
  for (const { count, exact } of [...groups.values()].sort((a, b) => b.count - a.count)) {
    if (found.length === 4 || count < total * 0.005) break;
    // The most used exact value, so a flat logo gives its real brand color.
    const value = [...exact].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    if (found.every((other) => distance(other, value) > 60)) found.push(value);
  }
  return found.map((value) => `#${value.toString(16).padStart(6, '0')}`);
}

const distance = (a: number, b: number) =>
  Math.hypot((a >> 16) - (b >> 16), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255));
