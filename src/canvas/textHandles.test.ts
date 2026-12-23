import { describe, expect, it } from "vitest";
import { cornerHandles } from "./textHandles";

const box = { w: 800, h: 110 };
const tall = { w: 800, h: 400 };
const all = ["top-left", "top-right", "bottom-left", "bottom-right"];

describe("corner handles on text", () => {
  it("all go from a box too short to keep them apart from the side ones", () => {
    expect(cornerHandles([790], "center", box, 0.36)).toEqual([]);
    expect(cornerHandles([200], "center", box, 0.36)).toEqual([]);
  });
  it("stay on a taller box with room beside the words", () => {
    expect(cornerHandles([300], "center", tall, 0.36)).toEqual(all);
    expect(cornerHandles([200], "center", box, 1)).toEqual(all); // zoomed in
  });
  it("go where the first or last line reaches them", () => {
    expect(cornerHandles([800, 300], "left", tall, 0.36)).toEqual(["bottom-right"]);
    expect(cornerHandles([800, 300], "center", tall, 0.36)).toEqual(["bottom-left", "bottom-right"]);
    expect(cornerHandles([300, 300], "right", tall, 0.36)).toEqual(["top-left", "bottom-left"]);
    expect(cornerHandles([300, 800, 300], "center", tall, 0.36)).toEqual(all); // only a middle line is wide
  });
});
