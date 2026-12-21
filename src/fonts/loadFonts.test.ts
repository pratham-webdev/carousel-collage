import { describe, expect, it } from "vitest";
import { BUNDLED_FONTS } from "./bundled";
import { findFamily, fontsIn, pickFace } from "./loadFonts";

describe("bundled fonts", () => {
  it("has the planned families with at least one upright face", () => {
    expect(BUNDLED_FONTS.length).toBeGreaterThanOrEqual(20);
    for (const f of BUNDLED_FONTS) {
      expect(f.faces.some((x) => x.style === "normal")).toBe(true);
      expect(f.weights.length).toBeGreaterThan(0);
    }
  });

  it("finds families case-insensitively", () => {
    expect(findFamily("playfair display")?.category).toBe("serif");
    expect(findFamily("Nope")).toBeUndefined();
  });

  it("picks the variable face for any weight in range", () => {
    const inter = findFamily("Inter")!;
    expect(pickFace(inter, { weight: 650, style: "normal" })?.weight).toBe("100 900");
    expect(pickFace(inter, { weight: 700, style: "italic" })?.style).toBe("italic");
  });

  it("picks the nearest static weight and falls back to upright", () => {
    const mono = findFamily("Space Mono")!;
    expect(pickFace(mono, { weight: 900, style: "normal" })?.weight).toBe("700");
    const bebas = findFamily("Bebas Neue")!;
    expect(pickFace(bebas, { weight: 400, style: "italic" })?.style).toBe("normal");
  });

  it("lists distinct fonts used by text elements", () => {
    const font = { family: "Inter", weight: 700, style: "normal" as const };
    const text = (id: string) => ({ kind: "text" as const, id, box: { x: 0, y: 0, w: 1, h: 1, rotation: 0 }, text: "", font, size: 10, color: "#000", align: "left" as const });
    expect(fontsIn({ elements: [text("a"), text("b")] })).toEqual([font]);
  });
});
