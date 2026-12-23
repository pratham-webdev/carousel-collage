import { describe, expect, it } from "vitest";
import { slideAt } from "./viewer";

describe("diary viewer", () => {
  it("knows which slide a scroll position is on", () => {
    expect(slideAt(0, 412, 5)).toBe(0);
    expect(slideAt(825, 412, 5)).toBe(2);
    expect(slideAt(619, 412, 5)).toBe(2);
    expect(slideAt(5000, 412, 5)).toBe(4);
    expect(slideAt(-3, 412, 5)).toBe(0);
    expect(slideAt(0, 0, 5)).toBe(0);
  });
});
