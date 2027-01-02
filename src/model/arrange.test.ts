import { describe, expect, it } from "vitest";
import { alignBoxes, gaps, mainAxis, scaleFrom, spaceBoxes, takenBy, type Item } from "./arrange";
import { boxBounds } from "./geometry";

const item = (id: string, x: number, y: number, w = 100, h = 100, more: { rotation?: number; fixed?: boolean } = {}): Item => ({
  id, box: { x, y, w, h, rotation: more.rotation ?? 0 }, fixed: more.fixed,
});
const doc = { slideCount: 3, aspect: "4:5" as const };
const xs = (m: Map<string, { x: number }>) => Object.fromEntries([...m].map(([id, b]) => [id, b.x]));
const ys = (m: Map<string, { y: number }>) => Object.fromEntries([...m].map(([id, b]) => [id, b.y]));

describe("lining up", () => {
  const three = [item("a", 100, 50), item("b", 300, 90, 200, 40), item("c", 700, 10, 50, 300)];

  it("goes by the outer edges of the set, and moves one way only", () => {
    expect(xs(alignBoxes(three, "left"))).toEqual({ a: 100, b: 100, c: 100 });
    expect(xs(alignBoxes(three, "right"))).toEqual({ a: 650, b: 550, c: 700 });
    expect(xs(alignBoxes(three, "centre"))).toEqual({ a: 375, b: 325, c: 400 });
    expect(ys(alignBoxes(three, "top"))).toEqual({ a: 10, b: 10, c: 10 });
    expect(ys(alignBoxes(three, "middle"))).toEqual({ a: 110, b: 140, c: 10 });
    expect(ys(alignBoxes(three, "bottom"))).toEqual({ a: 210, b: 270, c: 10 });
    expect(ys(alignBoxes(three, "left"))).toEqual({ a: 50, b: 90, c: 10 });
  });

  it("goes by the template's piece when one is picked, which stays", () => {
    const m = alignBoxes([item("frame", 400, 0, 300, 300, { fixed: true }), item("a", 100, 50)], "left");
    expect(xs(m)).toEqual({ a: 400 });
  });

  it("to the slide, each goes by its own", () => {
    const m = alignBoxes([item("a", 100, 50), item("b", 1300, 50), item("off", 3300, 50)], "centre", doc);
    expect(xs(m)).toEqual({ a: 490, b: 1570, off: 2650 });
    expect(ys(alignBoxes([item("a", 100, 50)], "bottom", doc))).toEqual({ a: 1250 });
  });

  it("lines up what you see of a turned item", () => {
    const b = alignBoxes([item("a", 0, 0), item("t", 400, 200, 200, 100, { rotation: 90 })], "left").get("t")!;
    expect(boxBounds(b).minX).toBeCloseTo(0);
    expect(b.rotation).toBe(90);
  });
});

describe("spacing", () => {
  it("spreads what is between the outer two", () => {
    const m = spaceBoxes([item("c", 700, 0), item("a", 0, 0), item("b", 120, 0, 200)], "across");
    expect(xs(m)).toEqual({ a: 0, b: 300, c: 700 });
    expect(gaps([item("a", 0, 0), item("b", 250, 0, 200), item("c", 700, 0)], "across")).toEqual([150, 250]);
  });

  it("sets an exact gap from the first one on", () => {
    expect(ys(spaceBoxes([item("a", 0, 100), item("b", 0, 500), item("c", 0, 900)], "down", 60))).toEqual({ a: 100, b: 260, c: 420 });
  });

  it("works around a piece that stays", () => {
    const m = spaceBoxes([item("a", 0, 0), item("frame", 500, 0, 100, 100, { fixed: true }), item("b", 900, 0)], "across", 20);
    expect(xs(m)).toEqual({ a: 380, b: 620 });
  });

  it("knows which way a set runs", () => {
    expect(mainAxis([item("a", 0, 0), item("b", 300, 10)])).toBe("across");
    expect(mainAxis([item("a", 0, 0), item("b", 10, 300)])).toBe("down");
  });
});

it("grows a box away from the point that stays", () => {
  expect(scaleFrom({ x: 200, y: 100, w: 100, h: 50, rotation: 10 }, 2, { x: 100, y: 100 })).toEqual({ x: 300, y: 100, w: 200, h: 100, rotation: 10 });
});

it("takes what is at least half inside the drawn box", () => {
  const area = { minX: 0, maxX: 200, minY: 0, maxY: 200 };
  expect(takenBy(area, item("", 150, 0).box)).toBe(true);
  expect(takenBy(area, item("", 151, 0).box)).toBe(false);
  expect(takenBy(area, item("backdrop", -100, -100, 1080, 1350).box)).toBe(false);
});
