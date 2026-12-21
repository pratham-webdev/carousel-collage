import { describe, expect, it } from "vitest";
import { dominantColours } from "./photoColours";

function pixels(colours: [number, number, number, number][]) {
  const px = new Uint8ClampedArray(colours.reduce((n, c) => n + c[3], 0) * 4);
  let i = 0;
  for (const [r, g, b, n] of colours) for (let k = 0; k < n; k++, i += 4) px.set([r, g, b, 255], i);
  return px;
}

describe("dominantColours", () => {
  it("ranks colours by how much of the photo they cover", () => {
    const px = pixels([[200, 40, 40, 10], [20, 20, 200, 30], [240, 240, 240, 20]]);
    expect(dominantColours(px, 3)).toEqual(["#1414c8", "#f0f0f0", "#c82828"]);
  });
  it("skips shades too close to one already picked", () => {
    const px = pixels([[100, 100, 100, 20], [104, 100, 100, 19], [10, 200, 10, 5]]);
    const out = dominantColours(px, 2);
    expect(out).toHaveLength(2);
    expect(out[1]).toBe("#0ac80a");
  });
  it("ignores see-through pixels", () => {
    const px = new Uint8ClampedArray([255, 0, 0, 0, 0, 0, 255, 255]);
    expect(dominantColours(px, 2)).toEqual(["#0000ff"]);
  });
});
