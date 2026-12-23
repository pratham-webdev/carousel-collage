import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findFamily } from "./fonts/loadFonts";
import { dateText, stampLayout } from "./canvas/overlays";
import { findEdges } from "./export/edgeCheck";
import { boxBounds, canvasSize, SLIDE_W } from "./model/geometry";
import { MENU_LOOKS } from "./photos/looks";
import { sampleNames, samplesFor } from "./render/samplePhotos";
import { bundledTemplateIds, loadBundledTemplate } from "./templates";

describe("bundled templates", () => {
  it("offers sixteen layouts", () => {
    expect(bundledTemplateIds().length).toBeGreaterThanOrEqual(16);
    expect(bundledTemplateIds()).toEqual(expect.arrayContaining(["back-from-the-lab-3", "who-came-over-3", "day-trip-2", "instant-print-1"]));
  });

  // The picker puts one-slide cards two across: a lone one would leave a hole.
  it("lists one-slide layouts in pairs, with an odd one last", () => {
    const counts = bundledTemplateIds().map((id) => loadBundledTemplate(id)!.slideCount);
    const runs = counts.map((n) => (n === 1 ? "1" : " ")).join("").split(" ");
    expect(runs.slice(0, -1).filter((r) => r.length % 2)).toEqual([]);
  });

  it("prints the photo's own date in Back from the lab, not a typed one", () => {
    const t = loadBundledTemplate("back-from-the-lab-3")!;
    const frames = t.elements.filter((e) => e.kind === "photoFrame");
    expect(frames.every((f) => f.stamp && f.look === "reel")).toBe(true);
    expect(t.elements.filter((e) => e.kind === "text" && /\d\d \d\d/.test(e.text))).toEqual([]);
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

  it("keeps each date stamp clear of its print's border", () => {
    for (const e of loadBundledTemplate("back-from-the-lab-3")!.elements) {
      if (e.kind !== "photoFrame") continue;
      const at = stampLayout(e.box, e.shape, dateText(0), undefined, e.border!.width)!;
      expect(e.box.w - (at.x + at.width) - e.border!.width, e.id).toBeGreaterThanOrEqual(8);
      expect(e.box.h - (at.y + at.size) - e.border!.width, e.id).toBeGreaterThanOrEqual(8);
    }
  });

  // A print or arch whose middle sits near a cut shows a face in two halves.
  it.each(["back-from-the-lab-3", "who-came-over-3", "day-trip-2", "instant-print-1"])("%s keeps each frame's middle clear of the slide edges", (id) => {
    const t = loadBundledTemplate(id)!;
    const near: string[] = [];
    for (const { id: frame, kind, box } of t.elements) {
      // Wider than a slide: it fills most of both, as the sea in Day trip does.
      if (kind !== "photoFrame" || box.w > SLIDE_W) continue;
      const { minX, maxX } = boxBounds(box);
      for (let edge = SLIDE_W; edge < canvasSize(t).width; edge += SLIDE_W)
        if (minX < edge && maxX > edge && Math.abs(box.x + box.w / 2 - edge) < 120) near.push(frame);
    }
    expect(near).toEqual([]);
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
      it("only uses looks the menu offers", () => {
        for (const e of t.elements) if (e.kind === "photoFrame" && e.look) expect(MENU_LOOKS).toContain(e.look);
      });
      // Words need a browser to measure them: scripts/check-export.cjs does those.
      it("has no photo or shape that just misses a slide edge", () => {
        expect(findEdges(t, () => []).map((i) => `${i.rule} ${i.id} ${i.seam}`)).toEqual([]);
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
