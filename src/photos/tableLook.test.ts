import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TABLE_BYTES, tablePixels, type TableLook } from "./tableLook";

const table = (name: string) => new Uint8Array(readFileSync(new URL(`./tables/${name}.bin`, import.meta.url)));
const LOOKS: TableLook[] = ["reel", "bold", "deep", "faded", "flash", "sunburn", "movie"];

/** One flat colour, so sharpening and fringe change nothing. */
const flat = (r: number, g: number, b: number) => Uint8ClampedArray.from({ length: 16 * 4 }, (_, i) => [r, g, b, 200][i % 4]);
const colour = (look: TableLook, r: number, g = r, b = r, t = table(look)) => {
  const src = flat(r, g, b);
  return [...tablePixels(src, src, 4, 4, look, t).slice(20, 24)];
};

describe("colour tables", () => {
  it.each(LOOKS)("%s has a table of 17 points a side", (look) => {
    expect(table(look).length).toBe(TABLE_BYTES);
  });

  it.each(LOOKS)("%s reads the table's own points at the corners and keeps transparency", (look) => {
    const t = table(look);
    const node = (r: number, g: number, b: number) => [...t.slice(((b * 17 + g) * 17 + r) * 3, ((b * 17 + g) * 17 + r) * 3 + 3), 200];
    expect(colour(look, 0, 0, 0)).toEqual(node(0, 0, 0));
    expect(colour(look, 255, 255, 255)).toEqual(node(16, 16, 16));
    expect(colour(look, 255, 0, 0)).toEqual(node(16, 0, 0));
    expect(colour(look, 0, 255, 255)).toEqual(node(0, 16, 16));
  });

  it("blends between the points: a table that changes nothing changes nothing", () => {
    const same = new Uint8Array(TABLE_BYTES);
    for (let i = 0; i < 17 ** 3; i++) same.set([i % 17, ((i / 17) | 0) % 17, (i / 289) | 0].map((v) => Math.round((v * 255) / 16)), i * 3);
    for (const c of [[0, 0, 0], [13, 200, 77], [100, 101, 102], [250, 3, 129], [255, 255, 254]]) {
      const out = colour("reel", c[0], c[1], c[2], same);
      out.slice(0, 3).forEach((v, i) => expect(Math.abs(v - c[i])).toBeLessThanOrEqual(1));
    }
  });

  it("is close to film: greys stay near grey, and black and white nearly reach the ends", () => {
    for (const look of ["reel", "flash", "movie"] as const) {
      const [r, g, b] = colour(look, 128);
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(10);
      expect(Math.max(...colour(look, 0).slice(0, 3))).toBeLessThan(16);
      expect(Math.min(...colour(look, 255).slice(0, 3))).toBeGreaterThan(232);
    }
  });
});

describe("the looks pushed past their film", () => {
  const spread = (c: number[]) => Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3));
  // Sand, sky, leaf and brick, as a phone takes them.
  const COLOURS = [[196, 148, 96], [108, 160, 208], [92, 130, 60], [170, 84, 62]] as const;

  it("Bold has more colour than Deep, Deep more than Reel, and Faded less than the photo", () => {
    const total = (look: TableLook) => COLOURS.reduce((n, [r, g, b]) => n + spread(colour(look, r, g, b)), 0);
    const plain = COLOURS.reduce((n, c) => n + spread([...c]), 0);
    expect(total("bold")).toBeGreaterThan(total("deep"));
    expect(total("deep")).toBeGreaterThan(total("reel"));
    expect(total("faded")).toBeLessThan(plain * 0.9);
  });

  it("Deep and Bold darken shadows and lift lights; Faded never reaches black or white", () => {
    for (const look of ["bold", "deep"] as const) {
      expect(colour(look, 60)[1]).toBeLessThan(57);
      expect(colour(look, 200)[1]).toBeGreaterThan(203);
    }
    expect(Math.min(...colour("faded", 0).slice(0, 3))).toBeGreaterThan(18);
    expect(Math.max(...colour("faded", 255).slice(0, 3))).toBeLessThan(248);
  });

  it("keep greys near grey", () => {
    for (const look of ["bold", "deep", "faded"] as const) for (const v of [60, 128, 200]) expect(spread(colour(look, v))).toBeLessThan(16);
  });
});

describe("look pixels", () => {
  const picture = Uint8ClampedArray.from({ length: 48 * 32 * 4 }, (_, i) => [(i >> 2) % 256, (i >> 3) % 256, (i >> 4) % 256, 255][i % 4]);

  it("differ from look to look and leave the source alone", () => {
    const before = [...picture];
    const results = LOOKS.map((look) => tablePixels(picture, picture, 48, 32, look, table(look)));
    expect(new Set(results.map(String)).size).toBe(LOOKS.length);
    expect([...picture]).toEqual(before);
  });
});

describe("clear parts of a picture", () => {
  // Wide enough for the colour fringe to reach a few pixels over.
  const w = 2000;
  const from = 100;
  const to = 1900;
  /** A flat colour with nothing at all either side, as a PNG cut-out reads. */
  const cutOut = Uint8ClampedArray.from({ length: w * 4 }, (_, i) => {
    const x = i >> 2;
    return x >= from && x < to ? [200, 180, 160, 255][i % 4] : 0;
  });

  it.each(LOOKS)("%s draws no coloured line along the edge", (look) => {
    const out = tablePixels(cutOut, cutOut, w, 1, look, table(look));
    const at = (x: number) => [...out.slice(x * 4, x * 4 + 4)];
    for (const x of [from, from + 1, to - 2, to - 1]) expect(at(x)).toEqual(at(w / 2));
    expect([at(from - 1)[3], at(to)[3]]).toEqual([0, 0]);
  });
});
