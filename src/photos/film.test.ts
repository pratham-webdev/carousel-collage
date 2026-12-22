import { describe, expect, it } from "vitest";
import { filmId, filmPixels, isFilmId, photoIdOf } from "./film";

/** A w×h image from a grey level per column. */
const image = (w: number, h: number, grey: (x: number) => number) =>
  Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : grey((i >> 2) % w)));
const pixel = (data: Uint8ClampedArray, w: number, x: number, y: number) => [...data.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];

describe("film look", () => {
  it("turns black teal and white cream", () => {
    const black = image(4, 4, () => 0);
    const white = image(4, 4, () => 255);
    expect(pixel(filmPixels(black, black, 4, 4), 4, 1, 1)).toEqual([30, 56, 50, 255]);
    expect(pixel(filmPixels(white, white, 4, 4), 4, 1, 1)).toEqual([240, 229, 215, 255]);
  });

  it("splits the colours near the sides, and leaves the middle alone", () => {
    const w = 1000;
    const edgeAt = (e: number) => {
      const src = image(w, 1, (x) => (x < e ? 0 : 255));
      const out = filmPixels(src, src, w, 1);
      return [0, 1, 2].map((c) => Array.from({ length: w }, (_, x) => out[x * 4 + c]).findIndex((v) => v > 128));
    };
    const [r, g, b] = edgeAt(900);
    expect(g).toBe(900);
    expect(r).toBeLessThan(g);
    expect(b).toBeGreaterThan(g);
    expect(new Set(edgeAt(500)).size).toBe(1);
  });

  it("keeps transparency and leaves the source as it was", () => {
    const src = Uint8ClampedArray.from([10, 20, 30, 40]);
    expect(filmPixels(src, src, 1, 1)[3]).toBe(40);
    expect([...src]).toEqual([10, 20, 30, 40]);
  });

  it("gives the film version its own id", () => {
    expect(photoIdOf(filmId("abc"))).toBe("abc");
    expect(photoIdOf("abc")).toBe("abc");
    expect([isFilmId(filmId("abc")), isFilmId("abc")]).toEqual([true, false]);
  });
});
