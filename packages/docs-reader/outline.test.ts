import { describe, expect, it } from "vitest";
import { sectionAt } from "./outline.js";

describe("the section named at the bottom", () => {
  it("is none above the first heading", () => {
    expect(sectionAt([900, 1500], 250, false)).toBe(-1);
    expect(sectionAt([], 250, false)).toBe(-1);
  });

  it("is the last one to pass the line, or the last of all at the end of the page", () => {
    expect(sectionAt([-400, 100, 800], 250, false)).toBe(1);
    expect(sectionAt([-400, 100, 800], 250, true)).toBe(2);
  });
});
