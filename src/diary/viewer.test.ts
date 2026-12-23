import { describe, expect, it } from "vitest";
import { centred, slideAt } from "./viewer";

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

describe("zoom", () => {
  it("puts the tapped point in the middle, without running past an edge", () => {
    expect(centred(0.5, 1000, 400)).toBe(300);
    expect(centred(0.9, 1000, 400)).toBe(600);
    expect(centred(0.1, 1000, 400)).toBe(0);
    expect(centred(0.5, 300, 400)).toBe(0);
  });
});
