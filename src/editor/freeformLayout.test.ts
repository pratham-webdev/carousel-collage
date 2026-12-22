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
