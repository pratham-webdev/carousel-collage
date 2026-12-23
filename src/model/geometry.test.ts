import { describe, expect, it } from "vitest";
import { boxBounds, canvasSize, elementsOutside, overlapsRange, slideHeight, inBox } from "./geometry";
import type { Element } from "./types";

describe("canvas size", () => {
  it("is slideCount × 1080 wide and the aspect's height tall", () => {
    expect(canvasSize({ slideCount: 3, aspect: "4:5" })).toEqual({ width: 3240, height: 1350 });
    expect(canvasSize({ slideCount: 1, aspect: "9:16" })).toEqual({ width: 1080, height: 1920 });
    expect(slideHeight("3:4")).toBe(1440);
    expect(slideHeight("1:1")).toBe(1080);
  });
});

describe("boxBounds", () => {
  it("returns the box itself when unrotated", () => {
    expect(boxBounds({ x: 10, y: 20, w: 100, h: 50, rotation: 0 })).toEqual({
      minX: 10, maxX: 110, minY: 20, maxY: 70,
    });
  });

  it("swaps width and height at 90°, around the centre", () => {
    const b = boxBounds({ x: 0, y: 0, w: 100, h: 50, rotation: 90 });
    expect(b.minX).toBeCloseTo(25);
    expect(b.maxX).toBeCloseTo(75);
    expect(b.minY).toBeCloseTo(-25);
    expect(b.maxY).toBeCloseTo(75);
  });

  it("grows for a square rotated 45°", () => {
    const b = boxBounds({ x: 0, y: 0, w: 100, h: 100, rotation: 45 });
    expect(b.maxX - b.minX).toBeCloseTo(100 * Math.SQRT2);
  });
});

describe("elementsOutside", () => {
  const el = (id: string, x: number, w: number): Element => ({
    kind: "shape", id, shape: "rect", box: { x, y: 0, w, h: 10, rotation: 0 },
  });

  it("finds elements reaching past the given width", () => {
    const els = [el("a", 0, 500), el("b", 1000, 200), el("c", 2000, 100)];
    expect(elementsOutside(els, 1080).map((e) => e.id)).toEqual(["b", "c"]);
    expect(elementsOutside(els, 2160)).toEqual([]);
  });
});

describe("overlapsRange", () => {
  it("treats touching edges as overlapping", () => {
    expect(overlapsRange(0, 100, 100, 200)).toBe(true);
    expect(overlapsRange(0, 99, 100, 200)).toBe(false);
    expect(overlapsRange(250, 300, 100, 200)).toBe(false);
  });
});

describe("inBox", () => {
  const box = { x: 100, y: 100, w: 200, h: 40, rotation: 90 };
  it("follows the box as it is turned, with a margin if asked", () => {
    expect(inBox(box, { x: 200, y: 30 })).toBe(true);
    expect(inBox(box, { x: 290, y: 120 })).toBe(false);
    expect(inBox(box, { x: 230, y: 120 })).toBe(false);
    expect(inBox(box, { x: 230, y: 120 }, 0, 15)).toBe(true);
  });
});
