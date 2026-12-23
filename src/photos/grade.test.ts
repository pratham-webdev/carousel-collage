import { describe, expect, it } from "vitest";
import { GRADES, halationMap, lookPixels, type GradedLook } from "./grade";

const LOOKS = Object.keys(GRADES) as GradedLook[];

const grade = (look: GradedLook, r: number, g = r, b = r) => {
  const out = new Uint8ClampedArray(3);
  GRADES[look](r, g, b, out, 0);
  return [...out];
};
/** A w×h picture from a colour per pixel. */
const image = (w: number, h: number, at: (x: number, y: number) => number[]) => {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set([...at(x, y), 255], (y * w + x) * 4);
  return out;
};
const flat = (v: number) => () => [v, v, v];

describe("tone", () => {
  it.each(LOOKS)("%s lifts black only slightly and rolls off the highlights", (look) => {
    for (const c of grade(look, 0)) expect(c).toBeLessThanOrEqual(32);
    const white = grade(look, 255);
    expect(Math.max(...white)).toBeLessThan(255);
    // A shoulder: the last steps add less than the middle ones.
    const rise = (a: number, b: number) => grade(look, b)[1] - grade(look, a)[1];
    expect(rise(223, 255)).toBeLessThan(rise(112, 144));
  });

  it.each(LOOKS)("%s never goes down as the light goes up", (look) => {
    let last = [0, 0, 0];
    for (let v = 0; v < 256; v++) {
      const now = grade(look, v);
      now.forEach((c, i) => expect(c).toBeGreaterThanOrEqual(last[i]));
      last = now;
    }
  });

  it("gives every look its own colour", () => {
    expect(new Set(LOOKS.map((l) => `${grade(l, 40)}|${grade(l, 200)}`)).size).toBe(LOOKS.length);
  });
});

describe("halation", () => {
  // A white square in the middle of near black.
  const w = 320;
  const src = image(w, w, (x, y) => (Math.abs(x - 160) < 40 && Math.abs(y - 160) < 40 ? [255, 255, 255] : [20, 20, 20]));
  const map = halationMap(src, w, w, 2)!;
  const at = (x: number, y: number) => map.at(x, y);

  it("is beside the highlight, not in it, and fades with distance", () => {
    expect(at(160, 160)).toBeLessThan(0.02);
    expect(at(204, 160)).toBeGreaterThan(0.1);
    expect(at(204, 160)).toBeGreaterThan(at(216, 160));
    expect(at(20, 20)).toBe(0);
  });

  it("comes only from bright light", () => {
    expect(halationMap(image(64, 64, flat(180)), 64, 64, 2)).toBeNull();
  });

  it("is red-orange: much more red than green, almost no blue", () => {
    const out = lookPixels(src, src, w, w, "movie");
    const plain = lookPixels(image(w, w, flat(20)), image(w, w, flat(20)), w, w, "movie");
    const i = (160 * w + 204) * 4;
    const [r, g, b] = [0, 1, 2].map((c) => out[i + c] - plain[i + c]);
    expect(r).toBeGreaterThan(8);
    expect(r).toBeGreaterThan(g * 2);
    expect(Math.abs(b)).toBeLessThanOrEqual(2);
  });
});

describe("look pixels", () => {
  const picture = image(48, 32, (x, y) => [x * 5, y * 8, (x + y) * 3]);

  it("differ from look to look, keep transparency and leave the source alone", () => {
    const before = [...picture];
    const results = LOOKS.map((l) => lookPixels(picture, picture, 48, 32, l));
    expect(new Set(results.map(String)).size).toBe(LOOKS.length);
    expect(results.every((r) => r[3] === 255)).toBe(true);
    expect([...picture]).toEqual(before);
    const clear = Uint8ClampedArray.from([10, 20, 30, 40]);
    expect(lookPixels(clear, clear, 1, 1, "flash")[3]).toBe(40);
  });
});
