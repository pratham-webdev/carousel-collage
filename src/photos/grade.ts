/**
 * The pixel part of every look but Reel (film.ts), run in the image worker once
 * per photo. In order: sharpen or soften and a slight colour fringe, then
 * halation in linear light, then the look's own colour step. What belongs to the
 * frame (grain, leaks, gate) is drawn over it: canvas/overlays.ts.
 */
import type { PhotoLook } from "./looks";

/** The older looks that are curves here. "film" is in film.ts, the current ones in tableLook.ts. */
export type GradedLook = Extract<PhotoLook, "flash" | "sunburn" | "movie" | "strip">;

/**
 * One colour in, one colour out, written to `out` at `i`. This is all of a look's
 * colour, so it could later be a small 3D table instead of curves.
 */
export type Grade = (r: number, g: number, b: number, out: Uint8ClampedArray, i: number) => void;

/** Input level → red, green, blue: the toe, the middle and the shoulder of each channel. */
type Curve = [number, number, number, number][];

/** A smooth curve through the points that never turns back on itself (Fritsch–Carlson). */
function lookUp(points: Curve, channel: 1 | 2 | 3): Uint8ClampedArray {
  const x = points.map((p) => p[0]);
  const y = points.map((p) => p[channel]);
  const slope = x.slice(1).map((_, i) => (y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  const tangent = x.map((_, i) => {
    const [a, b] = [slope[i - 1] ?? slope[i], slope[i] ?? slope[i - 1]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let k = 0;
  return Uint8ClampedArray.from({ length: 256 }, (_, v) => {
    while (v > x[k + 1]) k++;
    const h = x[k + 1] - x[k];
    const t = (v - x[k]) / h;
    return (
      y[k] * (1 + 2 * t) * (1 - t) ** 2 + tangent[k] * h * t * (1 - t) ** 2 +
      y[k + 1] * t * t * (3 - 2 * t) + tangent[k + 1] * h * t * t * (t - 1)
    );
  });
}

/** `rein` is the saturation used where a colour is already strong, so it isn't pushed further. */
function curves(saturation: number, contrast: number, points: Curve, rein = saturation): Grade {
  const [red, green, blue] = ([1, 2, 3] as const).map((c) => lookUp(points, c));
  const base = 128 - 128 * contrast;
  return (r, g, b, out, i) => {
    let s = saturation;
    if (rein !== saturation) {
      const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      s += (rein - saturation) * Math.min(1, Math.max(0, (chroma - 0.2) / 0.4));
    }
    const k = s * contrast;
    const grey = (r * 0.3 + g * 0.59 + b * 0.11) * (1 - s) * contrast + base;
    out[i] = red[level(grey + r * k)];
    out[i + 1] = green[level(grey + g * k)];
    out[i + 2] = blue[level(grey + b * k)];
  };
}

export const GRADES: Record<GradedLook, Grade> = {
  // Punchy, cool in the shadows, clean highlights.
  flash: curves(1.18, 1, [[0, 8, 11, 18], [40, 28, 32, 42], [96, 93, 93, 92], [160, 188, 184, 170], [216, 232, 228, 214], [255, 250, 248, 241]], 0.8),
  // Faded and warm.
  sunburn: curves(0.95, 1, [[0, 29, 19, 23], [48, 72, 52, 50], [96, 132, 102, 92], [160, 204, 170, 149], [216, 240, 214, 187], [255, 251, 236, 212]]),
  // Amber, deeper, soft top.
  movie: curves(0.9, 1, [[0, 23, 17, 14], [40, 46, 37, 31], [96, 110, 91, 75], [160, 184, 162, 141], [216, 229, 210, 190], [255, 245, 232, 214]]),
  // Like a print: soft, a little faded, on warm paper.
  strip: curves(0.86, 1, [[0, 24, 20, 18], [48, 59, 51, 45], [96, 113, 102, 88], [160, 184, 170, 148], [216, 233, 223, 198], [255, 250, 243, 224]]),
};

/** `sharpen` below zero softens. `halation` is how much red the bright parts bleed, and how far. */
const DETAIL: Record<GradedLook, { sharpen: number; fringe: number; halation: number; spread: number }> = {
  flash: { sharpen: 0.7, fringe: 0.004, halation: 0.1, spread: 2 },
  sunburn: { sharpen: 0, fringe: 0.003, halation: 0.09, spread: 2 },
  movie: { sharpen: -0.75, fringe: 0.006, halation: 0.2, spread: 3 },
  strip: { sharpen: 0.45, fringe: 0, halation: 0.06, spread: 2 },
};

/** How much of the glow each channel takes: red-orange. */
const GLOW = [1, 0.22, 0.01];
/** Linear light above this blooms: about 210 of 255. */
const THRESHOLD = 0.64;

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
export function halationMap(src: Uint8ClampedArray, w: number, h: number, spread: number, threshold = THRESHOLD) {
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

/** For each output pixel, the pixel to read when the image is scaled about its centre. */
function scaledIndex(size: number, by: number): Int32Array {
  return Int32Array.from({ length: size }, (_, i) =>
    Math.min(size - 1, Math.max(0, Math.round(size / 2 + (i + 0.5 - size / 2) * by - 0.5))),
  );
}

/** A look's pixels from RGBA `src` and a slightly blurred copy of it, both w×h. */
export function lookPixels(
  src: Uint8ClampedArray, soft: Uint8ClampedArray, w: number, h: number, look: GradedLook,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  const grade = GRADES[look];
  const { sharpen, fringe, halation, spread } = DETAIL[look];
  const glow = halationMap(src, w, h, spread);
  const redX = scaledIndex(w, 1 + fringe);
  const redY = scaledIndex(h, 1 + fringe);
  const blueX = scaledIndex(w, 1 - fringe);
  const blueY = scaledIndex(h, 1 - fringe);
  for (let y = 0, i = 0; y < h; y++) {
    const rowR = redY[y] * w;
    const rowB = blueY[y] * w;
    for (let x = 0; x < w; x++, i += 4) {
      const iR = (rowR + redX[x]) * 4;
      const iB = (rowB + blueX[x]) * 4 + 2;
      let r = level(src[iR] + (src[iR] - soft[iR]) * sharpen);
      let g = level(src[i + 1] + (src[i + 1] - soft[i + 1]) * sharpen);
      let b = level(src[iB] + (src[iB] - soft[iB]) * sharpen);
      const spill = glow ? glow.at(x, y) * halation : 0;
      if (spill > 0.001) {
        r = ENCODED[Math.min(STEPS, ((LINEAR[r] + spill * GLOW[0]) * STEPS) | 0)];
        g = ENCODED[Math.min(STEPS, ((LINEAR[g] + spill * GLOW[1]) * STEPS) | 0)];
        b = ENCODED[Math.min(STEPS, ((LINEAR[b] + spill * GLOW[2]) * STEPS) | 0)];
      }
      grade(r, g, b, out, i);
      out[i + 3] = src[i + 3];
    }
  }
  return out;
}

function level(v: number) {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}
