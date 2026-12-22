import { describe, expect, it } from "vitest";
import { exportWarnings, slideFileName, slug } from "./exportSlides";

describe("file names", () => {
  it("are zero-padded so they sort in slide order", () => {
    expect(slideFileName("Summer notes", 0, 3)).toBe("summer-notes-01.jpg");
    expect(slideFileName("Summer notes", 9, 20)).toBe("summer-notes-10.jpg");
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
