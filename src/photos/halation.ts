/**
 * Halation in linear light, for the looks in tableLook.ts: the red-orange light
 * that bleeds from the bright parts onto what is beside them.
 */

export const LINEAR = Float32Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const STEPS = 4095;
export const ENCODED = Uint8ClampedArray.from({ length: STEPS + 1 }, (_, i) => {
  const v = i / STEPS;
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
});

/** How far above the threshold a pixel's light is, 0 to 1. */
function excess(data: Uint8ClampedArray, i: number, threshold: number) {
  const light = LINEAR[data[i]] * 0.2126 + LINEAR[data[i + 1]] * 0.7152 + LINEAR[data[i + 2]] * 0.0722;
  return light > threshold ? (light - threshold) / (1 - threshold) : 0;
}

/**
 * The light that spills from the bright parts onto what is beside them: the
 * spread of everything above the threshold, less each pixel's own share. Worked
 * out on a small map sized from the photo, so a preview and an export agree.
 * Null when nothing in the photo is bright enough.
 */
export function halationMap(src: Uint8ClampedArray, w: number, h: number, spread: number, threshold: number) {
  const cell = Math.max(1, Math.round(Math.max(w, h) / 160));
  const mw = Math.ceil(w / cell);
  const mh = Math.ceil(h / cell);
  let map = new Float32Array(mw * mh);
  const count = new Float32Array(mw * mh);
  let any = false;
  for (let y = 0, i = 0; y < h; y++) {
    const row = Math.floor(y / cell) * mw;
    for (let x = 0; x < w; x++, i += 4) {
      const m = row + Math.floor(x / cell);
      const e = excess(src, i, threshold);
      count[m]++;
      if (e > 0) {
        map[m] += e;
        any = true;
      }
    }
  }
  if (!any) return null;
  for (let i = 0; i < map.length; i++) map[i] /= count[i];
  // Two box blurs each way: close enough to a soft spread.
  for (let pass = 0; pass < 2; pass++) map = boxBlur(boxBlur(map, mw, mh, spread, 1, mw), mh, mw, spread, mw, 1);

  return {
    /** The glow to add at a pixel of the photo, 0 to 1. */
    at(x: number, y: number): number {
      const u = Math.min(mw - 1, Math.max(0, (x + 0.5) / cell - 0.5));
      const v = Math.min(mh - 1, Math.max(0, (y + 0.5) / cell - 0.5));
      const i = u | 0;
      const j = v | 0;
      const i1 = Math.min(mw - 1, i + 1);
      const j1 = Math.min(mh - 1, j + 1);
      const fx = u - i;
      const top = map[j * mw + i] * (1 - fx) + map[j * mw + i1] * fx;
      const bottom = map[j1 * mw + i] * (1 - fx) + map[j1 * mw + i1] * fx;
      const glow = top + (bottom - top) * (v - j) - excess(src, (y * w + x) * 4, threshold);
      return glow > 0 ? glow : 0;
    },
  };
}

/** A running average along one axis: `length` values `step` apart, `lines` of them `stride` apart. */
function boxBlur(src: Float32Array, length: number, lines: number, radius: number, step: number, stride: number) {
  const out = new Float32Array(src.length);
  const span = radius * 2 + 1;
  for (let line = 0; line < lines; line++) {
    const from = line * stride;
    let sum = 0;
    for (let i = -radius; i < length + radius; i++) {
      if (i + radius < length) sum += src[from + (i + radius) * step];
      if (i >= 0 && i < length) out[from + i * step] = sum / span;
      if (i - radius >= 0) sum -= src[from + (i - radius) * step];
    }
  }
  return out;
}
