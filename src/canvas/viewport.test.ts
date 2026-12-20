import { describe, expect, it } from "vitest";
import { VIEW_MARGIN, clampStageX, fitScale, stageY, visibleRange } from "./viewport";

describe("fitScale", () => {
  it("fits the slide height on a wide screen", () => {
    const s = fitScale(3000, 900, 1080, 1350);
    expect(s).toBeCloseTo((900 - VIEW_MARGIN.top - VIEW_MARGIN.bottom) / 1350);
  });

  it("limits one slide to ~90% of a narrow phone screen", () => {
    const s = fitScale(390, 700, 3240, 1350);
    expect(1080 * s).toBeLessThanOrEqual(390 * 0.9);
  });

  it("shows all slides on desktop when that costs at most 40% in size", () => {
    const s = fitScale(1440, 840, 3240, 1350);
    expect(3240 * s).toBeLessThanOrEqual(1440 - 2 * VIEW_MARGIN.side + 0.001);
  });

  it("keeps slides readable instead of cramming 10 slides onto a phone", () => {
    const s = fitScale(412, 700, 10 * 1080, 1350);
    expect(1080 * s).toBeGreaterThan(300);
  });
});

describe("clampStageX", () => {
  it("centres a canvas narrower than the screen", () => {
    expect(clampStageX(-500, 1000, 400)).toBe(300);
  });

  it("stops the canvas leaving the screen on either side", () => {
    expect(clampStageX(999, 400, 2000)).toBe(VIEW_MARGIN.side);
    expect(clampStageX(-9999, 400, 2000)).toBe(400 - 2000 - VIEW_MARGIN.side);
    expect(clampStageX(-300, 400, 2000)).toBe(-300);
  });
});

describe("stageY", () => {
  it("centres the canvas vertically", () => {
    const avail = 800 - VIEW_MARGIN.top - VIEW_MARGIN.bottom;
    expect(stageY(800, 400)).toBe(VIEW_MARGIN.top + (avail - 400) / 2);
    expect(stageY(800, 2000)).toBe(VIEW_MARGIN.top);
  });
});

describe("visibleRange", () => {
  it("converts the screen window to rpx, with overscan", () => {
    const r = visibleRange(-500, 1000, 0.5, 0);
    expect(r).toEqual({ x0: 1000, x1: 3000 });
    const o = visibleRange(-500, 1000, 0.5, 0.25);
    expect(o).toEqual({ x0: 500, x1: 3500 });
  });
});
