import { describe, expect, it } from "vitest";
import type { Element, Template, TextElement } from "../model/types";
import { describeEdge, findEdges, type InkLine } from "./edgeCheck";

/** Fake ink: each word of each line is 100 wide with 20 between, 100 tall. */
const ink = (el: TextElement): InkLine[] =>
  el.text.split("\n").map((line, i) => {
    const words = line.split(" ").map((text, w) => ({ text, minX: w * 120, maxX: w * 120 + 100, minY: i * 100, maxY: i * 100 + 100 }));
    return { text: line, words };
  });

const box = (x: number, y: number, w: number, h: number, rotation = 0) => ({ x, y, w, h, rotation });
const text = (x: number, y: number, t = "one two", size = 80): Element => ({
  kind: "text", id: "t", box: box(x, y, 400, 100), text: t, size, color: "#000", align: "left",
  font: { family: "Inter", weight: 400, style: "normal" },
});
const frame = (x: number, y: number, w: number, h: number, rotation = 0): Element => ({ kind: "photoFrame", id: "f", box: box(x, y, w, h, rotation), shape: "rect" });
const shape = (x: number, w: number, rotation = 0): Element => ({ kind: "shape", id: "s", box: box(x, 100, w, 300, rotation), shape: "rect" });
const doc = (...elements: Element[]): Template => ({
  schemaVersion: 1, id: "d", name: "d", tags: [], slideCount: 2, aspect: "4:5", background: { type: "solid", color: "#fff" }, elements,
});
const rules = (...els: Element[]) => findEdges(doc(...els), ink).map((i) => i.rule);

describe("cut", () => {
  it("warns when a word crosses the seam by more than 4 on both sides", () => {
    const [issue] = findEdges(doc(text(1030, 500)), ink);
    expect(issue).toMatchObject({ rule: "cut", id: "t", what: "one", seam: 1 });
    expect(describeEdge(issue, doc())).toEqual({ title: "“one” is cut in half", where: "between slides 1 and 2" });
  });
  it("leaves a seam between two words alone", () => {
    expect(rules(text(1080 - 110, 500))).toEqual([]);
  });
  it("leaves display lettering alone", () => {
    expect(rules(text(1030, 500, "one two", 300))).toEqual([]);
  });
});

describe("tight", () => {
  it("warns when a line ends less than 16 from a side, without crossing", () => {
    expect(rules(text(1080 - 230, 500))).toEqual(["tight"]); // ends at 1070
    expect(rules(text(1080 - 236, 500))).toEqual([]); // ends at 1064
    expect(rules(text(1090, 500))).toEqual(["tight"]);
  });
  it("checks the top, the bottom and the outer sides", () => {
    expect(rules(text(300, 5))).toEqual(["tight"]);
    expect(rules(text(300, 1350 - 105))).toEqual(["tight"]);
    expect(rules(text(8, 500))).toEqual(["tight"]);
  });
  it("says which side of which slide", () => {
    const [issue] = findEdges(doc(text(1090, 500)), ink);
    expect(describeEdge(issue, doc()).where).toBe("at the left of slide 2");
  });
});

describe("sliver", () => {
  it("warns when a level shape pokes over a seam by 1 to 24", () => {
    expect(rules(shape(1080 - 300, 320))).toEqual(["sliver"]);
    expect(rules(shape(1080 - 300, 330))).toEqual([]);
    expect(rules(shape(1080 - 300, 300))).toEqual([]);
    expect(rules(shape(1080 - 300, 320, 8))).toEqual([]);
  });
});

describe("near miss", () => {
  it("warns when a photo stops 1 to 15 short of a seam or an outer edge", () => {
    expect(rules(frame(100, 100, 970, 500))).toEqual(["near"]);
    expect(rules(frame(8, 100, 500, 500))).toEqual(["near"]);
    expect(rules(frame(100, 10, 500, 500))).toEqual(["near"]);
    expect(rules(frame(0, 0, 1080, 1350))).toEqual([]);
    expect(rules(frame(100, 100, 964, 500))).toEqual([]);
  });
  it("never warns for a photo that crosses by more than 24", () => {
    expect(rules(frame(700, 100, 800, 500))).toEqual([]);
  });
});

describe("keys", () => {
  it("change when the item moves, so a dismissed warning comes back", () => {
    const [a] = findEdges(doc(text(1030, 500)), ink);
    const [b] = findEdges(doc(text(1030, 500)), ink);
    const [moved] = findEdges(doc(text(1032, 500)), ink);
    expect(b.key).toBe(a.key);
    expect(moved.key).not.toBe(a.key);
  });
});

describe("lines that can't be split into words", () => {
  const wholeInk = (el: TextElement): InkLine[] => ink(el).map((l) => ({ ...l, whole: true }));
  const found = (x: number) => findEdges(doc(text(x, 500)), wholeInk).map((i) => i.rule);
  it("are never said to have a cut word", () => {
    expect(found(1030)).toEqual([]);
  });
  it("still warn when they end close to an edge", () => {
    expect(found(1080 - 230)).toEqual(["tight"]);
  });
});

describe("items entirely off the canvas", () => {
  it("say nothing", () => {
    expect(rules(text(-900, 500))).toEqual([]);
    expect(rules(text(2200, 500))).toEqual([]);
    expect(rules(text(300, -400))).toEqual([]);
    expect(rules(text(300, 1400))).toEqual([]);
    expect(rules(text(1030, -400))).toEqual([]);
    expect(rules(frame(100, -600, 500, 500))).toEqual([]);
    expect(rules(frame(8, 1400, 500, 500))).toEqual([]);
    expect(rules(shape(-400, 300))).toEqual([]);
  });
});

describe("outlines", () => {
  const arch = "M0 200 A200 200 0 0 1 400 200 L400 600 L0 600 Z";
  const shaped = (shape: "circle" | "path", x: number, y: number, svgPath?: string): Element => ({ kind: "photoFrame", id: "f", box: box(x, y, 400, 600), shape, svgPath });
  it("never says an oval stops short: its corners are empty", () => {
    expect(rules(shaped("circle", 8, 10))).toEqual([]);
  });
  it("warns for an arch by its straight sides, not its rounded top", () => {
    expect(rules(shaped("path", 300, 10, arch))).toEqual([]);
    expect(rules(shaped("path", 8, 300, arch))).toEqual(["near"]);
    expect(rules(shaped("path", 300, 1350 - 610, arch))).toEqual(["near"]);
  });
  it("reads relative and shorthand path commands", () => {
    expect(rules(shaped("path", 8, 300, "M0 200 a200 200 0 0 1 400 0 v400 h-400 z"))).toEqual(["near"]);
    expect(rules(shaped("path", 8, 10, "M200 0 C400 0 400 600 200 600 C0 600 0 0 200 0 Z"))).toEqual([]);
  });
});
