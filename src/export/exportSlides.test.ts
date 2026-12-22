import { describe, expect, it } from "vitest";
import { timeStamp } from "../lib/download";
import type { Element, Template } from "../model/types";
import { allSlides, emptyFrameCount, exportWarnings, slideFileName } from "./exportSlides";
import { slug } from "../lib/slug";

describe("file names", () => {
  it("are zero-padded so they sort in slide order", () => {
    expect(slideFileName("Summer notes", "2026-12-22-143507", 0, 3)).toBe("summer-notes-2026-12-22-143507-01.jpg");
    expect(slideFileName("Summer notes", "2026-12-22-143507", 9, 20)).toBe("summer-notes-2026-12-22-143507-10.jpg");
  });

  it("change every second, so a later download never reuses a name", () => {
    expect(timeStamp(new Date(2026, 0, 2, 3, 4, 5))).toBe("2026-01-02-030405");
    expect(timeStamp(new Date(2026, 0, 2, 3, 4, 6))).toBe("2026-01-02-030406");
  });

  it("slug strips accents and symbols", () => {
    expect(slug("Café · Été 2026!")).toBe("cafe-ete-2026");
    expect(slug("***")).toBe("carousel");
  });
});

describe("exportWarnings", () => {
  it("says nothing about a complete export", () => {
    expect(exportWarnings({ slidesMissingPhotos: [], missingFonts: [] })).toEqual([]);
  });

  it("names the slides and fonts that aren't right", () => {
    const [photos, fonts] = exportWarnings({ slidesMissingPhotos: [0, 2], missingFonts: ["Lora"] });
    expect(photos).toContain("slides 1 and 3");
    expect(fonts).toContain("Lora couldn't be loaded");
  });
});

describe("emptyFrameCount", () => {
  const frame = (id: string, x: number, w = 500) =>
    ({ kind: "photoFrame", id, box: { x, y: 0, w, h: 500, rotation: 0 } }) as Element;
  // One frame on slide 1, one across slides 1 and 2, one on slide 3.
  const doc = { slideCount: 3, elements: [frame("a", 100), frame("b", 900), frame("c", 2300)] } as Template;

  it("counts only frames on the chosen slides, once each", () => {
    expect(emptyFrameCount(doc, {}, [1])).toBe(1);
    expect(emptyFrameCount(doc, {}, [0, 1])).toBe(2);
    expect(emptyFrameCount(doc, {}, [])).toBe(0);
    expect(emptyFrameCount(doc, {})).toBe(3);
    expect(allSlides(doc)).toEqual([0, 1, 2]);
  });
});
