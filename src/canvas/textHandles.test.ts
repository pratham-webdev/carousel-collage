import { describe, expect, it } from "vitest";
import { cornerHandles } from "./textHandles";

describe("corner handles on text", () => {
  it("all go from a box too short to keep them apart from the side ones", () => {
    expect(cornerHandles(110, 0.36)).toEqual([]);
  });
  it("all stay on a taller box, or a short one zoomed in", () => {
    expect(cornerHandles(400, 0.36)).toHaveLength(4);
    expect(cornerHandles(110, 1)).toHaveLength(4);
  });
});
