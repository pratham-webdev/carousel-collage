import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, parseHex } from "./colour";

describe("colour", () => {
  it("survives a trip to hue, saturation and brightness and back", () => {
    for (const c of ["#000000", "#ffffff", "#999999", "#e5342b", "#1f9d55", "#2563eb", "#8b3fd9", "#010203", "#fefdfc"]) {
      expect(hsvToHex(hexToHsv(c))).toBe(c);
    }
  });

  it("puts the pure hues where the slider shows them", () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe("#ff0000");
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe("#00ff00");
    expect(hsvToHex({ h: 240, s: 1, v: 1 })).toBe("#0000ff");
    expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe("#ff0000");
  });

  it("reads typed colours, and only whole ones", () => {
    expect(parseHex("#B8325E")).toBe("#b8325e");
    expect(parseHex(" b8325e ")).toBe("#b8325e");
    expect(parseHex("#0af")).toBe("#00aaff");
    expect(parseHex("#b832")).toBeNull();
    expect(parseHex("blue")).toBeNull();
  });
});
