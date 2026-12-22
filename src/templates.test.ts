import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findFamily } from "./fonts/loadFonts";
import { boxBounds, canvasSize } from "./model/geometry";
import { sampleNames, samplesFor } from "./render/samplePhotos";
import { bundledTemplateIds, loadBundledTemplate } from "./templates";

describe("bundled templates", () => {
  it("offers a dozen layouts", () => {
    expect(bundledTemplateIds().length).toBeGreaterThanOrEqual(12);
  });

  it("offers one-slide layouts in more than one shape", () => {
    const single = bundledTemplateIds().map((id) => loadBundledTemplate(id)!).filter((t) => t.slideCount === 1);
    expect(single.length).toBeGreaterThanOrEqual(4);
    expect(new Set(single.map((t) => t.aspect)).size).toBeGreaterThan(1);
  });

  it("credits every sample photo, and uses each one", () => {
    const credits = readFileSync("templates/samples/README.md", "utf8");
    const guide = readFileSync("content/guide.md", "utf8");
    const photos = [...credits.matchAll(/https:\/\/www\.flickr\.com\/photos\/[^)]+/g)].map((m) => m[0]);
    expect(photos.length).toBe(sampleNames().length);
    expect(photos.filter((url) => !guide.includes(url))).toEqual([]);
    const used = new Set(bundledTemplateIds().flatMap(samplesFor));
    expect(sampleNames().filter((n) => !credits.includes(`\`${n}.webp\``))).toEqual([]);
    expect([...used].sort()).toEqual(sampleNames().sort());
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
      it("has a sample photo for every frame", () => {
        expect(samplesFor(id).length).toBe(t.elements.filter((e) => e.kind === "photoFrame").length);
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
