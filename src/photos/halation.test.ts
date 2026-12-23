import { describe, expect, it } from "vitest";
import { halationMap } from "./halation";
import { TABLE_BYTES, tablePixels } from "./tableLook";

/** A w×h picture from a colour per pixel. */
const image = (w: number, h: number, at: (x: number, y: number) => number[]) => {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set([...at(x, y), 255], (y * w + x) * 4);
  return out;
};
const flat = (v: number) => () => [v, v, v];

/** A colour table that changes nothing, so only the glow shows. */
const same = new Uint8Array(TABLE_BYTES);
for (let i = 0; i < 17 ** 3; i++) same.set([i % 17, ((i / 17) | 0) % 17, (i / 289) | 0].map((v) => Math.round((v * 255) / 16)), i * 3);

describe("halation", () => {
  // A white square in the middle of near black.
  const w = 320;
  const src = image(w, w, (x, y) => (Math.abs(x - 160) < 40 && Math.abs(y - 160) < 40 ? [255, 255, 255] : [20, 20, 20]));
  const map = halationMap(src, w, w, 2, 0.64)!;
  const at = (x: number, y: number) => map.at(x, y);

  it("is beside the highlight, not in it, and fades with distance", () => {
    expect(at(160, 160)).toBeLessThan(0.02);
    expect(at(204, 160)).toBeGreaterThan(0.1);
    expect(at(204, 160)).toBeGreaterThan(at(216, 160));
    expect(at(20, 20)).toBe(0);
  });

  it("comes only from bright light", () => {
    expect(halationMap(image(64, 64, flat(180)), 64, 64, 2, 0.64)).toBeNull();
  });

  it("is red-orange: much more red than green, almost no blue", () => {
    const out = tablePixels(src, src, w, w, "movie", same);
    const dark = image(w, w, flat(20));
    const plain = tablePixels(dark, dark, w, w, "movie", same);
    const i = (160 * w + 204) * 4;
    const [r, g, b] = [0, 1, 2].map((c) => out[i + c] - plain[i + c]);
    expect(r).toBeGreaterThan(8);
    expect(r).toBeGreaterThan(g * 2);
    expect(Math.abs(b)).toBeLessThan(r / 5);
  });
});
