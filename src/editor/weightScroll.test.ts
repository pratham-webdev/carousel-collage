import { describe, expect, it } from "vitest";
import { weightScroll } from "./weightScroll";

/** Buttons 70 wide with 4 between them, after 4 of padding. */
const row = Array.from({ length: 7 }, (_, i) => ({ left: 4 + i * 74, width: 70 }));

describe("where the weight row opens", () => {
  it("is the beginning when the chosen weight is in view from there", () => {
    expect(weightScroll(row, 3, 324)).toBe(0); // ends at 296
  });
  it("otherwise starts on a whole button, with the chosen one clear of the fade", () => {
    expect(weightScroll(row, 4, 324)).toBe(74); // the second button's edge
    expect(weightScroll(row, 6, 324)).toBe(222);
  });
  it("shows the chosen one even in a row too narrow for two", () => {
    expect(weightScroll(row, 5, 60)).toBe(370);
  });
});
