import { describe, expect, it } from "vitest";
import { isStrayTap } from "./strayTap";

const tap = (t: number, x: number, y: number, barHidden: boolean) => ({ t, x, y, barHidden });

describe("stray taps", () => {
  it("is the second of a quick double tap after the bars have moved", () => {
    expect(isStrayTap(tap(0, 100, 700, false), tap(200, 108, 704, true))).toBe(true);
    expect(isStrayTap(tap(0, 100, 700, true), tap(200, 100, 700, false))).toBe(true);
  });
  it("is not a tap somewhere else, a later one, or one with nothing moved", () => {
    expect(isStrayTap(tap(0, 100, 700, false), tap(200, 220, 700, true))).toBe(false);
    expect(isStrayTap(tap(0, 100, 700, false), tap(500, 100, 700, true))).toBe(false);
    expect(isStrayTap(tap(0, 100, 700, true), tap(100, 100, 700, true))).toBe(false);
    expect(isStrayTap(null, tap(100, 100, 700, true))).toBe(false);
  });
});
