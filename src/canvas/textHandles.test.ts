import { describe, expect, it } from "vitest";
import { cornerHandles } from "./textHandles";

const box = { w: 800, h: 110 };
const all = ["top-left", "top-right", "bottom-left", "bottom-right"];

describe("corner handles on text", () => {
  it("go from a short box whose letters reach both ends", () => {
    expect(cornerHandles([790], "center", box, 0.36)).toEqual([]);
  });
  it("go only from the side the letters reach", () => {
    expect(cornerHandles([300], "left", box, 0.36)).toEqual(["top-right", "bottom-right"]);
    expect(cornerHandles([300], "right", box, 0.36)).toEqual(["top-left", "bottom-left"]);
  });
  it("stay when there is room beside the words", () => {
    expect(cornerHandles([300, 0], "center", box, 0.36)).toEqual(all);
  });
  it("stay on a box tall enough to keep them apart from the side ones", () => {
    expect(cornerHandles([800], "left", { w: 800, h: 400 }, 0.36)).toEqual(all);
    expect(cornerHandles([800], "left", box, 1)).toEqual(all); // zoomed in
  });
});
