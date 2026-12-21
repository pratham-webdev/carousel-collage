import { getPreview } from "./photoCache";

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/**
 * The main colours in some RGBA pixels: pixels are grouped into coarse colour
 * buckets, the biggest buckets win, and each answer is its bucket's average.
 * Colours too close to one already chosen are skipped, so the row isn't four
 * near-identical shades.
 */
export function dominantColours(px: Uint8ClampedArray, count = 4): string[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const e = buckets.get(key);
    if (e) {
      e.n++; e.r += r; e.g += g; e.b += b;
    } else {
      buckets.set(key, { n: 1, r, g, b });
    }
  }
  const ranked = [...buckets.values()].sort((a, b) => b.n - a.n).map((e) => [e.r / e.n, e.g / e.n, e.b / e.n]);
  const picked: number[][] = [];
  for (const c of ranked) {
    if (picked.length >= count) break;
    const far = picked.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 48);
    if (far) picked.push(c);
  }
  return picked.map(([r, g, b]) => toHex(r, g, b));
}

const SIDE = 24;
let canvas: OffscreenCanvas | null = null;
const cache = new Map<string, string[]>();

/** Up to `count` colours from the photos already loaded, most common first. */
export function photoColours(blobIds: string[], count = 6): string[] {
  const all: string[] = [];
  for (const id of blobIds.slice(0, 6)) {
    let cols = cache.get(id);
    if (!cols) {
      const bmp = getPreview(id);
      if (!bmp || typeof OffscreenCanvas === "undefined") continue;
      canvas ??= new OffscreenCanvas(SIDE, SIDE);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;
      ctx.clearRect(0, 0, SIDE, SIDE);
      ctx.drawImage(bmp, 0, 0, SIDE, SIDE);
      cols = dominantColours(ctx.getImageData(0, 0, SIDE, SIDE).data, 3);
      cache.set(id, cols);
    }
    all.push(...cols);
  }
  // Interleave photos' top colours, then drop near-duplicates across photos.
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const out: string[] = [];
  for (const h of all) {
    if (out.length >= count) break;
    const c = rgb(h);
    if (out.every((o) => { const p = rgb(o); return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 40; })) out.push(h);
  }
  return out;
}
