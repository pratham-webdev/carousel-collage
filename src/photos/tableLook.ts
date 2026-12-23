/**
 * The pixel part of every look but "film" (film.ts), run in the image worker once per photo:
 * sharpen or soften, a slight colour fringe, a little halation, then the film's
 * colour from a small table (tables/NOTICE.md). Whole numbers in one loop,
 * so it costs a slow phone little more than plain curves would.
 */
import { ENCODED, halationMap, LINEAR } from "./halation";

/** `sharpen` below zero softens. `halation` is how much red the brightest parts bleed, and how far. */
const DETAIL = {
  reel: { sharpen: 0.3, fringe: 0.0015, halation: 0, spread: 2 },
  bold: { sharpen: 0.3, fringe: 0.0015, halation: 0, spread: 2 },
  deep: { sharpen: 0.3, fringe: 0.0015, halation: 0, spread: 2 },
  faded: { sharpen: 0, fringe: 0.0015, halation: 0, spread: 2 },
  flash: { sharpen: 0.4, fringe: 0.002, halation: 0.05, spread: 2 },
  sunburn: { sharpen: 0, fringe: 0.002, halation: 0.05, spread: 2 },
  movie: { sharpen: -0.4, fringe: 0.003, halation: 0.1, spread: 3 },
} as const;
export type TableLook = keyof typeof DETAIL;
export const isTableLook = (look: string): look is TableLook => look in DETAIL;

/** Red-orange glow, and only from very bright light: clouds and white plates stay clean. */
const GLOW = [1, 0.28, 0.06];
const THRESHOLD = 0.82;

/** 17 points a side, red changing fastest. */
export const TABLE_BYTES = 17 ** 3 * 3;

/** Level → the point below it, and how far past in 256ths. */
const BELOW = Int32Array.from({ length: 256 }, (_, v) => Math.min(15, (v * 16 / 255) | 0));
const PAST = Int32Array.from({ length: 256 }, (_, v) => Math.round((v * 16 / 255 - BELOW[v]) * 256));

/**
 * The cube round a colour splits into six four-cornered pieces. By whether red ≥
 * green (4), green ≥ blue (2) and red ≥ blue (1): the steps from the lowest
 * corner to the second and third. The last is always the far corner, 307.
 */
const FIRST = Int32Array.of(289, 0, 17, 17, 289, 1, 0, 1);
const SECOND = Int32Array.of(306, 0, 306, 18, 290, 290, 0, 18);

/** For each output pixel, the pixel to read when the image is scaled about its centre. */
function scaledIndex(size: number, by: number): Int32Array {
  return Int32Array.from({ length: size }, (_, i) =>
    Math.min(size - 1, Math.max(0, Math.round(size / 2 + (i + 0.5 - size / 2) * by - 0.5))),
  );
}

/** A look's pixels from RGBA `src` and a slightly blurred copy of it, both w×h. */
export function tablePixels(
  src: Uint8ClampedArray, soft: Uint8ClampedArray, w: number, h: number, look: TableLook, table: Uint8Array,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  // A pixel at a time: red in the lowest byte, as every phone and computer we run on stores it.
  const out32 = new Uint32Array(out.buffer);
  const points = Int32Array.from({ length: 17 ** 3 }, (_, i) => table[i * 3] | (table[i * 3 + 1] << 8) | (table[i * 3 + 2] << 16));
  const { sharpen, fringe, halation, spread } = DETAIL[look];
  const sharp = Math.round(sharpen * 256);
  const glow = halation ? halationMap(src, w, h, spread, THRESHOLD) : null;
  const redX = scaledIndex(w, 1 + fringe);
  const redY = scaledIndex(h, 1 + fringe);
  const blueX = scaledIndex(w, 1 - fringe);
  const blueY = scaledIndex(h, 1 - fringe);
  for (let y = 0, p = 0, i = 0; y < h; y++) {
    const rowR = redY[y] * w;
    const rowB = blueY[y] * w;
    for (let x = 0; x < w; x++, p++, i += 4) {
      let iR = (rowR + redX[x]) * 4;
      let iB = (rowB + blueX[x]) * 4 + 2;
      // Never borrow from somewhere clearer: nothing there reads as black, a coloured line along a cut-out.
      const alpha = src[i + 3];
      if (src[iR + 3] < alpha) iR = i;
      if (src[iB + 1] < alpha) iB = i + 2;
      let r: number = src[iR];
      let g: number = src[i + 1];
      let b: number = src[iB];
      if (sharp) {
        r += ((r - soft[iR]) * sharp) >> 8;
        g += ((g - soft[i + 1]) * sharp) >> 8;
        b += ((b - soft[iB]) * sharp) >> 8;
        // Kept to 0–255 without a branch: a photo's noise would mispredict it.
        r = ((r & ~(r >> 31)) | ((255 - r) >> 31)) & 255;
        g = ((g & ~(g >> 31)) | ((255 - g) >> 31)) & 255;
        b = ((b & ~(b >> 31)) | ((255 - b) >> 31)) & 255;
      }
      if (glow) {
        const spill = glow.at(x, y) * halation;
        if (spill > 0.001) {
          r = ENCODED[Math.min(ENCODED.length - 1, ((LINEAR[r] + spill * GLOW[0]) * (ENCODED.length - 1)) | 0)];
          g = ENCODED[Math.min(ENCODED.length - 1, ((LINEAR[g] + spill * GLOW[1]) * (ENCODED.length - 1)) | 0)];
          b = ENCODED[Math.min(ENCODED.length - 1, ((LINEAR[b] + spill * GLOW[2]) * (ENCODED.length - 1)) | 0)];
        }
      }
      // Blend the four table points of the piece of the cube the colour is in.
      const fr = PAST[r];
      const fg = PAST[g];
      const fb = PAST[b];
      const at = BELOW[r] + BELOW[g] * 17 + BELOW[b] * 289;
      // Which piece, from how the three compare: again without branches.
      const k = (((fg - fr - 1) >>> 31) << 2) | (((fb - fg - 1) >>> 31) << 1) | ((fb - fr - 1) >>> 31);
      const hi = Math.max(fr, fg, fb);
      const lo = Math.min(fr, fg, fb);
      const mid = fr + fg + fb - hi - lo;
      const first = FIRST[k];
      const second = SECOND[k];
      const c0 = points[at];
      const c1 = points[at + first];
      const c2 = points[at + second];
      const c3 = points[at + 307];
      const w0 = 256 - hi;
      const w1 = hi - mid;
      const w2 = mid - lo;
      // Red and blue share one sum, 16 bits each; green has its own.
      const rb = (Math.imul(c0 & 0xff00ff, w0) + Math.imul(c1 & 0xff00ff, w1) + Math.imul(c2 & 0xff00ff, w2) + Math.imul(c3 & 0xff00ff, lo) + 0x800080) | 0;
      const gg = Math.imul(c0 & 0xff00, w0) + Math.imul(c1 & 0xff00, w1) + Math.imul(c2 & 0xff00, w2) + Math.imul(c3 & 0xff00, lo) + 0x8000;
      out32[p] = ((rb >>> 8) & 0xff00ff) | ((gg >>> 8) & 0xff00) | (alpha << 24);
    }
  }
  return out;
}
