import { describe, expect, it } from "vitest";
import type { Template } from "../model/types";
import { dropKept, forgetSlides, keepSlides, keptSlides } from "./keptSlides";

const doc = {} as Template;
const fills = {};
const slides = [new Blob(["a"])];

describe("kept slides", () => {
  it("are given back only for the same layout, photos and size", () => {
    keepSlides({ doc, fills, scale: 2 }, slides);
    expect(keptSlides({ doc, fills, scale: 2 })).toBe(slides);
    expect(keptSlides({ doc, fills, scale: 1 })).toBeNull();
    expect(keptSlides({ doc: { ...doc }, fills, scale: 2 })).toBeNull();
    expect(keptSlides({ doc, fills: {}, scale: 2 })).toBeNull();
  });
  it("are gone once the editor is left", () => {
    keepSlides({ doc, fills, scale: 2 }, slides);
    forgetSlides();
    expect(keptSlides({ doc, fills, scale: 2 })).toBeNull();
  });
  it("are gone once the project is edited", () => {
    keepSlides({ doc, fills, scale: 2 }, slides);
    dropKept({ doc, fills }); // nothing that is drawn changed
    expect(keptSlides({ doc, fills, scale: 2 })).toBe(slides);
    dropKept({ doc: { ...doc }, fills });
    expect(keptSlides({ doc, fills, scale: 2 })).toBeNull();
  });
});
