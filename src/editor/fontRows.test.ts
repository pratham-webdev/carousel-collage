import { describe, expect, it } from "vitest";
import { BUNDLED_FONTS } from "../fonts/bundled";
import { NAME_WIDTHS } from "../fonts/nameWidths";
import { orderFonts, twoRows } from "./fontRows";

const fonts = [
  { family: "A", category: "sans" },
  { family: "B", category: "serif" },
  { family: "C", category: "sans" },
  { family: "D", category: "mono" },
] as const;
const names = (list: readonly { family: string }[]) => list.map((f) => f.family).join("");

describe("order", () => {
  it("puts recent fonts first under All, each font once", () => {
    expect(names(orderFonts(fonts, "all", ["C", "B", "Gone"]))).toBe("CBAD");
  });
  it("keeps the usual order within a kind", () => {
    expect(names(orderFonts(fonts, "sans", ["C"]))).toBe("AC");
  });
});

describe("two rows", () => {
  it("gives each font to the shorter row, the top one first", () => {
    const width: Record<string, number> = { A: 10, B: 3, C: 3, D: 3 };
    const [top, bottom] = twoRows(fonts, (f) => width[f.family]);
    expect([names(top), names(bottom)]).toEqual(["A", "BCD"]);
  });
});

describe("name widths", () => {
  it("has one for every bundled font, so tiles never change width", () => {
    expect(BUNDLED_FONTS.filter((f) => !NAME_WIDTHS[f.family]).map((f) => f.family)).toEqual([]);
  });
});
