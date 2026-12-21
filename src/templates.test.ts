import { describe, expect, it } from "vitest";
import { findFamily } from "./fonts/loadFonts";
import { boxBounds, canvasSize } from "./model/geometry";
import { bundledTemplateIds, loadBundledTemplate } from "./templates";

describe("bundled templates", () => {
  it("has the hero template plus five originals", () => {
    expect(bundledTemplateIds().length).toBeGreaterThanOrEqual(6);
  });

  it("offers one-slide layouts in more than one shape", () => {
    const single = bundledTemplateIds().map((id) => loadBundledTemplate(id)!).filter((t) => t.slideCount === 1);
    expect(single.length).toBeGreaterThanOrEqual(4);
    expect(new Set(single.map((t) => t.aspect)).size).toBeGreaterThan(1);
  });

  for (const id of bundledTemplateIds()) {
    describe(id, () => {
      const t = loadBundledTemplate(id)!;
      it("loads and keeps its id", () => {
        expect(t.id).toBe(id);
        expect(t.tags.length).toBeGreaterThan(0);
      });
      it("has photo frames", () => {
        expect(t.elements.some((e) => e.kind === "photoFrame")).toBe(true);
      });
      it("keeps every element inside the canvas", () => {
        const { width, height } = canvasSize(t);
        const outside = t.elements.filter((e) => {
          const b = boxBounds(e.box);
          return b.minX < -0.5 || b.minY < -0.5 || b.maxX > width + 0.5 || b.maxY > height + 0.5;
        });
        expect(outside.map((e) => e.id)).toEqual([]);
      });
      it("only uses bundled fonts", () => {
        for (const e of t.elements) if (e.kind === "text") expect(findFamily(e.font.family), e.font.family).toBeDefined();
      });
    });
  }
});
