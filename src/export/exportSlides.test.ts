import { describe, expect, it } from "vitest";
import { slideFileName, slug } from "./exportSlides";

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
