/**
 * The film look (PLAN.md §5.7): teal shadows, cream highlights, crisp edges and
 * a slight colour fringe towards the sides. This part changes the photo's own
 * pixels, so it runs in the image worker, once per photo. Grain, dust and soft
 * corners are drawn over the frame instead: see canvas/FilmOverlay.tsx.
 */

const PREFIX = "film:";

/** Where a photo's film version is kept: next to the photo itself, under its own id. */
export const filmId = (blobId: string) => PREFIX + blobId;
export const isFilmId = (id: string) => id.startsWith(PREFIX);
/** The photo an image id belongs to, film version or not. */
export const photoIdOf = (id: string) => (isFilmId(id) ? id.slice(PREFIX.length) : id);

/** Input level → red, green, blue. Straight lines in between. */
const CURVE = [
  [0, 30, 56, 50],
  [45, 38, 64, 57],
  [95, 76, 97, 93],
  [150, 158, 151, 141],
  [205, 208, 194, 183],
  [255, 240, 229, 215],
];
const SATURATION = 0.72;
const CONTRAST = 1.14;
const SHARPEN = 1.1;
/** Red is drawn this much smaller than green, and blue this much bigger. */
const FRINGE = 0.01;

const LUT = [1, 2, 3].map((channel) =>
  Uint8ClampedArray.from({ length: 256 }, (_, v) => {
    const next = Math.max(1, CURVE.findIndex((p) => p[0] >= v));
    const [a, b] = [CURVE[next - 1], CURVE[next]];
    return a[channel] + ((b[channel] - a[channel]) * (v - a[0])) / (b[0] - a[0]);
  }),
);

/** For each output pixel, the pixel to read when the image is scaled about its centre. */
function scaledIndex(size: number, by: number): Int32Array {
  return Int32Array.from({ length: size }, (_, i) =>
    Math.min(size - 1, Math.max(0, Math.round(size / 2 + (i + 0.5 - size / 2) * by - 0.5))),
  );
}

/** Film pixels from RGBA `src` and a slightly blurred copy of it, both w×h. */
export function filmPixels(src: Uint8ClampedArray, soft: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  const [lutR, lutG, lutB] = LUT;
  const redX = scaledIndex(w, 1 + FRINGE);
  const redY = scaledIndex(h, 1 + FRINGE);
  const blueX = scaledIndex(w, 1 - FRINGE);
  const blueY = scaledIndex(h, 1 - FRINGE);
  const k = SATURATION * CONTRAST;
  const kl = (1 - SATURATION) * CONTRAST;
  const base = 128 - 128 * CONTRAST;
  for (let y = 0, i = 0; y < h; y++) {
    const rowR = redY[y] * w;
    const rowB = blueY[y] * w;
    for (let x = 0; x < w; x++, i += 4) {
      const iR = (rowR + redX[x]) * 4;
      const iB = (rowB + blueX[x]) * 4 + 2;
      const r = src[iR] + (src[iR] - soft[iR]) * SHARPEN;
      const g = src[i + 1] + (src[i + 1] - soft[i + 1]) * SHARPEN;
      const b = src[iB] + (src[iB] - soft[iB]) * SHARPEN;
      const grey = (r * 0.3 + g * 0.59 + b * 0.11) * kl + base;
      out[i] = lutR[level(grey + r * k)];
      out[i + 1] = lutG[level(grey + g * k)];
      out[i + 2] = lutB[level(grey + b * k)];
      out[i + 3] = src[i + 3];
    }
  }
  return out;
}

function level(v: number) {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}
