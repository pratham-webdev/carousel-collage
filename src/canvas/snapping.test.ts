import { describe, expect, it } from "vitest";
import type { Template } from "../model/types";
import { snapBox, snapTargets } from "./snapping";

const doc: Template = {
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 3, aspect: "4:5",
  background: { type: "solid", color: "#fff" },
  elements: [{ kind: "shape", id: "other", shape: "rect", box: { x: 1500, y: 300, w: 200, h: 200, rotation: 0 } }],
};

describe("snapBox", () => {
  it("snaps a left edge onto a slide seam", () => {
    const r = snapBox({ x: 1086, y: 600, w: 100, h: 100, rotation: 0 }, snapTargets(doc, ["me"]), 10);
    expect(r.dx).toBe(-6);
    expect(r.guidesX).toContain(1080);
  });

  it("snaps a centre onto a slide centre", () => {
    // centre at 543 → slide 1 centre 540
    const r = snapBox({ x: 493, y: 600, w: 100, h: 100, rotation: 0 }, snapTargets(doc, ["me"]), 10);
    expect(r.dx).toBe(-3);
  });

  it("snaps to another element's top edge", () => {
    const r = snapBox({ x: 100, y: 296, w: 50, h: 50, rotation: 0 }, snapTargets(doc, ["me"]), 10);
    expect(r.dy).toBe(4);
    expect(r.guidesY).toContain(300);
  });

  it("ignores the element itself and far-away lines", () => {
    const r = snapBox({ x: 1500, y: 300, w: 200, h: 200, rotation: 0 }, snapTargets(doc, ["other"]), 10);
    // 1500 is not near a seam (1080/1620 centre is 1620: centre 1600 → 20 away)
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
    expect(r.guidesX).toEqual([]);
  });
});

describe("equal gaps", () => {
  const at = (id: string, x: number, y: number, w = 100, h = 100) => ({ kind: "shape" as const, id, shape: "rect" as const, box: { x, y, w, h, rotation: 0 } });
  const snap = (others: ReturnType<typeof at>[], x: number, y: number) =>
    snapBox({ x, y, w: 100, h: 100, rotation: 0 }, snapTargets({ ...doc, elements: others }, []), 10);

  it("stops midway between two, and shows both gaps", () => {
    const r = snap([at("a", 200, 733), at("b", 637, 741)], 413, 750);
    expect(r.dx).toBeCloseTo(5.5);
    expect(r.gaps.filter((g) => g.axis === "x").map((g) => g.to - g.from)).toEqual([118.5, 118.5]);
  });

  it("keeps the gap its neighbours have, on either side", () => {
    const row = [at("a", 1100, 700), at("b", 1237, 700)];
    const right = snap(row, 1369, 740);
    expect(1369 + right.dx).toBe(1374);
    expect(right.gaps.map((g) => [g.from, g.to])).toEqual([[1200, 1237], [1337, 1374]]);
    const left = snap(row, 967, 740);
    expect(967 + left.dx).toBe(963);
  });

  it("works down a column too, and marks the gaps where the items are", () => {
    const r = snap([at("a", 200, 100), at("b", 200, 263)], 203, 430);
    expect(430 + r.dy).toBe(426);
    expect(r.gaps.every((g) => g.axis === "y" && g.at === 250)).toBe(true);
  });

  it("leaves alone what is not beside it, and seams between items that touch", () => {
    expect(snap([at("a", 1100, 100), at("b", 1237, 100)], 1369, 740).gaps).toEqual([]);
    expect(snap([at("a", 1100, 700), at("b", 1200, 700)], 1303, 740).gaps).toEqual([]);
  });
});
