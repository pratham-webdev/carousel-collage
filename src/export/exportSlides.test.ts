import { describe, expect, it } from "vitest";
import { timeStamp } from "../lib/download";
import { exportWarnings, slideFileName, slug } from "./exportSlides";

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
