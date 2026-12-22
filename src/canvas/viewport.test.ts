import { describe, expect, it } from "vitest";
import {
  MAX_ZOOM, VIEW_MARGIN, clampStageX, clampView, fitScale, nudge, stageY, viewAt, viewCentre, visibleRange, withoutKeyboard, zoomAround, zoomForBox,
} from "./viewport";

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

describe("zoomed view", () => {
  const frame = { width: 412, height: 839, insetTop: 64, insetBottom: 132 };
  const canvas = { width: 3240, height: 1350 };
  const fit = fitScale(412, 839 - 64 - 132, 3240, 1350);

  it("matches the fitted position when not zoomed", () => {
    const v = clampView({ x: -200, y: 999, scale: fit }, frame, canvas);
    expect(v.y).toBeCloseTo(64 + stageY(839 - 64 - 132, 1350 * fit));
    expect(v.x).toBe(-200);
  });

  it("keeps the point under the fingers still while zooming, and moves with them", () => {
    const v = { x: -120, y: 90, scale: fit };
    const at = { x: 150, y: 300 };
    const point = (w: typeof v, p: typeof at) => ({ x: (p.x - w.x) / w.scale, y: (p.y - w.y) / w.scale });
    const z = zoomAround(v, fit * 2.5, at);
    expect(point(z, at).x).toBeCloseTo(point(v, at).x);
    expect(point(z, at).y).toBeCloseTo(point(v, at).y);
    const to = { x: 200, y: 260 };
    expect(point(zoomAround(v, fit * 2, at, to), to).x).toBeCloseTo(point(v, at).x);
  });

  it("reaches every edge of the canvas and stops there", () => {
    const scale = fit * 3;
    const topLeft = clampView({ x: 9999, y: 9999, scale }, frame, canvas);
    expect(topLeft).toMatchObject({ x: VIEW_MARGIN.side, y: 64 + VIEW_MARGIN.top });
    const bottomRight = clampView({ x: -99999, y: -99999, scale }, frame, canvas);
    expect(bottomRight.x + 3240 * scale).toBeCloseTo(412 - VIEW_MARGIN.side);
    expect(bottomRight.y + 1350 * scale).toBeCloseTo(839 - 132 - VIEW_MARGIN.bottom);
  });

  it("keeps the same point in the middle when the screen changes size", () => {
    const point = { x: 1500, y: 700 };
    const small = { ...frame, height: 600 };
    const c = viewCentre(clampView(viewAt(point, 0.8, small), small, canvas), small);
    expect(c.x).toBeCloseTo(1500);
    expect(c.y).toBeCloseTo(700);
  });

  it("zooms in on small elements as far as it goes, and a little on big ones", () => {
    expect(zoomForBox(60, 60, fit, frame)).toBe(MAX_ZOOM);
    expect(zoomForBox(1080, 1350, fit, frame)).toBe(1.5);
  });
});

describe("nudge", () => {
  it("leaves something in view where it is", () => expect(nudge(50, 90, 0, 100)).toBeCloseTo(0));
  it("moves the least that brings it into view", () => {
    expect(nudge(80, 130, 0, 100)).toBe(-30);
    expect(nudge(-20, 30, 0, 100)).toBe(20);
  });
  it("lets something too big stay put while it fills the space", () => {
    expect(nudge(-50, 150, 0, 100)).toBeCloseTo(0);
    expect(nudge(40, 240, 0, 100)).toBe(-40);
  });
});

describe("withoutKeyboard", () => {
  const phone = { width: 412, height: 839, keyboard: false };
  it("keeps the full height until the keyboard has gone", () => {
    const open = withoutKeyboard(phone, 412, 520, true);
    expect(open).toEqual({ width: 412, height: 839, keyboard: true });
    expect(withoutKeyboard(open, 412, 520, false)).toBe(open);
    expect(withoutKeyboard(open, 412, 839, false)).toEqual(phone);
  });
  it("follows any other change of size", () => {
    expect(withoutKeyboard(phone, 412, 520, false).height).toBe(520);
    expect(withoutKeyboard(phone, 839, 412, true)).toEqual({ width: 839, height: 412, keyboard: false });
    expect(withoutKeyboard(phone, 412, 839, true)).toBe(phone);
  });
});
