import { describe, expect, it } from "vitest";
import type { Template } from "../model/types";
import { layoutNewPhotos } from "./freeformLayout";

const doc = (elements: Template["elements"] = []): Template => ({
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 3, aspect: "4:5",
  background: { type: "solid", color: "#000" }, elements,
});

describe("layoutNewPhotos", () => {
  it("puts one photo per slide, centred, keeping its shape", () => {
    const els = layoutNewPhotos(doc(), [
      { blobId: "a", width: 4000, height: 3000 },
      { blobId: "b", width: 3000, height: 4000 },
    ]);
    expect(els).toHaveLength(2);
    const [a, b] = els;
    expect(a.box.w / a.box.h).toBeCloseTo(4 / 3, 2);
    expect(b.box.w / b.box.h).toBeCloseTo(3 / 4, 2);
    expect(a.box.x + a.box.w / 2).toBeCloseTo(540, 0); // slide 1 centre
    expect(b.box.x + b.box.w / 2).toBeCloseTo(1620, 0); // slide 2 centre
    expect(a.box.w).toBeLessThanOrEqual(1080 * 0.76 + 1);
    expect(b.box.h).toBeLessThanOrEqual(1350 * 0.76 + 1);
  });

  it("starts at the first slide without a photo", () => {
    const existing = layoutNewPhotos(doc(), [{ blobId: "x", width: 100, height: 100 }]);
    const [next] = layoutNewPhotos(doc(existing), [{ blobId: "y", width: 100, height: 100 }]);
    expect(Math.floor((next.box.x + next.box.w / 2) / 1080)).toBe(1);
  });

  it("starts at the slide on screen when told which it is", () => {
    const [el] = layoutNewPhotos(doc(), [{ blobId: "y", width: 100, height: 100 }], 2);
    expect(Math.floor((el.box.x + el.box.w / 2) / 1080)).toBe(2);
  });

  it("wraps around and offsets when there are more photos than slides", () => {
    const els = layoutNewPhotos(doc(), Array.from({ length: 4 }, (_, i) => ({ blobId: `p${i}`, width: 100, height: 100 })));
    expect(els[3].box.x).toBe(els[0].box.x + 48);
  });
});

describe("extra photos in a template", () => {
  const extras = (n: number, from = 1, elements: Template["elements"] = []) =>
    layoutNewPhotos(doc(elements), Array.from({ length: n }, (_, i) => ({ blobId: `p${i}`, width: 3000, height: 4000 })), from, "template");
  const slideOf = (el: { box: { x: number; w: number } }) => Math.floor((el.box.x + el.box.w / 2) / 1080);
  const inside = (el: { box: { x: number; y: number; w: number; h: number } }) =>
    el.box.x >= slideOf(el) * 1080 && el.box.x + el.box.w <= (slideOf(el) + 1) * 1080 && el.box.y >= 0 && el.box.y + el.box.h <= 1350;

  it("fit within 454 wide and 0.42 of the slide's height, keeping their shape", () => {
    const [tall] = extras(1);
    expect(tall.box.h).toBeLessThanOrEqual(1350 * 0.42 + 0.5);
    expect(tall.box.w / tall.box.h).toBeCloseTo(3 / 4, 2);
    const [wide] = layoutNewPhotos(doc(), [{ blobId: "w", width: 4000, height: 1000 }], 0, "template");
    expect(wide.box.w).toBe(454);
  });

  it("go on the slide in view, each 56 further on", () => {
    const [a, b, c] = extras(3);
    expect([a, b, c].map(slideOf)).toEqual([1, 1, 1]);
    expect([b.box.x - a.box.x, b.box.y - a.box.y, c.box.x - b.box.x]).toEqual([56, 56, 56]);
  });

  it("carry on to the next slides after five, then start a new round elsewhere", () => {
    const els = extras(17);
    expect(els.map(slideOf)).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 1, 1]);
    expect(els[5].box.x - 1080).toBe(els[0].box.x);
    expect(els[15].box.x).toBeLessThan(els[0].box.x);
    expect(els.every(inside)).toBe(true);
  });

  it.each([[3000, 4000], [4000, 3000], [3000, 3000], [2250, 4000]])("leaves a part of each in sight, even twenty on one slide (%i×%i)", (width, height) => {
    const els = layoutNewPhotos({ ...doc(), slideCount: 1 }, Array.from({ length: 20 }, (_, i) => ({ blobId: `p${i}`, width, height })), 0, "template");
    expect(els.every(inside)).toBe(true);
    const seen = els.map(() => 0);
    for (let y = 2; y < 1350; y += 4) {
      for (let x = 2; x < 1080; x += 4) {
        const top = els.findLastIndex(({ box: b }) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
        if (top >= 0) seen[top] += 16;
      }
    }
    expect(Math.min(...seen)).toBeGreaterThan(48 * 48);
  });

  it("count the ones already there, and no template frames", () => {
    const frame = { kind: "photoFrame" as const, id: "f", shape: "rect" as const, box: { x: 1080, y: 0, w: 1080, h: 1350, rotation: 0 } };
    const [first] = extras(1, 1, [frame]);
    const [second] = extras(1, 1, [frame, first]);
    expect(second.box.x - first.box.x).toBe(56);
  });
});
