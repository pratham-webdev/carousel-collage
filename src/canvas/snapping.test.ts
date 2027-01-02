import { describe, expect, it } from "vitest";
import type { Template } from "../model/types";
import { snapBox } from "./snapping";

const doc: Template = {
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 3, aspect: "4:5",
  background: { type: "solid", color: "#fff" },
  elements: [{ kind: "shape", id: "other", shape: "rect", box: { x: 1500, y: 300, w: 200, h: 200, rotation: 0 } }],
};

describe("snapBox", () => {
  it("snaps a left edge onto a slide seam", () => {
    const r = snapBox({ x: 1086, y: 600, w: 100, h: 100, rotation: 0 }, doc, ["me"], 10);
    expect(r.dx).toBe(-6);
    expect(r.guidesX).toContain(1080);
  });

  it("snaps a centre onto a slide centre", () => {
    // centre at 543 → slide 1 centre 540
    const r = snapBox({ x: 493, y: 600, w: 100, h: 100, rotation: 0 }, doc, ["me"], 10);
    expect(r.dx).toBe(-3);
  });

  it("snaps to another element's top edge", () => {
    const r = snapBox({ x: 100, y: 296, w: 50, h: 50, rotation: 0 }, doc, ["me"], 10);
    expect(r.dy).toBe(4);
    expect(r.guidesY).toContain(300);
  });

  it("ignores the element itself and far-away lines", () => {
    const r = snapBox({ x: 1500, y: 300, w: 200, h: 200, rotation: 0 }, doc, ["other"], 10);
    // 1500 is not near a seam (1080/1620 centre is 1620: centre 1600 → 20 away)
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
    expect(r.guidesX).toEqual([]);
  });
});
