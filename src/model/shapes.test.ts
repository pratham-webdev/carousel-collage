import { describe, expect, it } from "vitest";
import { migrateProject } from "./migrate";
import { archPath, fillOrder, isFree, isMovable, photoArea, putPhoto, readingOrder, reshape, takePhoto, coveredMarks } from "./shapes";
import type { Element, PhotoFill, ShapeElement, Template } from "./types";

const box = (x = 0, y = 0, w = 300, h = 400) => ({ x, y, w, h, rotation: 30 });
const fill = (blobId = "p"): PhotoFill => ({ blobId, zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 });
const doc = (...elements: Element[]): Template => ({
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 3, aspect: "4:5",
  background: { type: "solid", color: "#fff" }, elements,
});
const stroke = { width: 24, color: "#ffffff" };
const shapes: ShapeElement[] = [
  { kind: "shape", id: "r", shape: "rect", box: box(), fill: "#111111", added: true, stroke },
  { kind: "shape", id: "rr", shape: "rect", cornerRadius: 48, box: box(), fill: "#222222", added: true },
  { kind: "shape", id: "o", shape: "ellipse", box: box(), fill: "#333333", added: true },
  { kind: "shape", id: "a", shape: "path", outline: "arch", svgPath: archPath(300, 400), box: box(), fill: "#444444", added: true },
];

describe("isFree", () => {
  it("is everything in your own carousel, and only your additions in a template", () => {
    const own = shapes[0];
    const { added: _, ...built } = own;
    expect(isFree(own, "template")).toBe(true);
    expect(isFree(built as Element, "template")).toBe(false);
    expect(isFree(built as Element, "freeform")).toBe(true);
  });
});

describe("isMovable", () => {
  it("also takes in a template's own words, but not its frames and shapes", () => {
    const text: Element = { kind: "text", id: "t", box: box(), text: "hi", font: { family: "Inter", weight: 400, style: "normal" }, size: 40, color: "#000", align: "left" };
    const frame: Element = { kind: "photoFrame", id: "f", box: box(), shape: "rect" };
    const { added: _, ...built } = shapes[0];
    expect([text, frame, built as Element, shapes[0]].map((el) => isMovable(el, "template"))).toEqual([true, false, false, true]);
    expect(isMovable(frame, "freeform")).toBe(true);
  });
});

describe("the arch", () => {
  it("has a round top and a flat foot", () => {
    expect(archPath(300, 400)).toBe("M0 400V150A150 150 0 0 1 300 150V400Z");
  });
  it("flattens its top when it is wider than tall", () => {
    expect(archPath(400, 100)).toBe("M0 100V100A200 100 0 0 1 400 100V100Z");
  });
  it("is drawn again for a new size, and only then", () => {
    const arch = shapes[3];
    expect(reshape({ ...arch, box: box(0, 0, 200, 500) })).toMatchObject({ svgPath: archPath(200, 500) });
    expect(reshape(arch)).toBe(arch);
    const rounded = { ...shapes[1], box: box(0, 0, 900, 900) };
    expect(reshape(rounded)).toBe(rounded);
  });
});

describe("a photo in a shape", () => {
  it.each(shapes)("goes into $id and comes out again leaving it as it was", (shape) => {
    const before = doc({ kind: "shape", id: "under", shape: "rect", box: box() }, shape, { kind: "shape", id: "over", shape: "rect", box: box() });
    const put = putPhoto(before, {}, shape.id, fill())!;
    const frame = put.doc.elements[1];
    expect(frame).toMatchObject({ kind: "photoFrame", id: shape.id, box: shape.box, added: true });
    expect(put.fills[shape.id]).toEqual(fill());
    const taken = takePhoto(put.doc, put.fills, shape.id, "template")!;
    expect(taken.doc.elements).toEqual(before.elements);
    expect(taken.fills).toEqual({});
  });

  it("keeps the outline and draws the border as the frame's", () => {
    const frame = (i: number) => putPhoto(doc(shapes[i]), {}, shapes[i].id, fill())!.doc.elements[0];
    expect(frame(0)).toMatchObject({ shape: "rect", border: stroke });
    expect(frame(1)).toMatchObject({ shape: "rounded", cornerRadius: 48 });
    expect(frame(2)).toMatchObject({ shape: "circle" });
    expect(frame(3)).toMatchObject({ shape: "path", outline: "arch", svgPath: archPath(300, 400) });
  });

  it("never goes into a line", () => {
    const line: ShapeElement = { kind: "shape", id: "l", shape: "line", box: box() };
    expect(putPhoto(doc(line), {}, "l", fill())).toBeNull();
  });

  it("replaces the photo of a photo you added, keeping its place and frame", () => {
    const photo: Element = { kind: "photo", id: "ph", box: box(), blobId: "old", takenAt: 1, fit: { zoom: 2, offsetX: 0.1, offsetY: 0, rotation: 3 }, border: stroke, added: true };
    const put = putPhoto(doc(photo), {}, "ph", { ...fill("new"), takenAt: 9 })!;
    expect(put.doc.elements[0]).toEqual({ ...photo, blobId: "new", takenAt: 9, fit: { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 } });
  });

  it("only empties a template's own frame", () => {
    const own: Element = { kind: "photoFrame", id: "f", shape: "rect", box: box(), paint: "#000000" };
    const taken = takePhoto(doc(own), { f: fill() }, "f", "template")!;
    expect(taken.doc.elements[0]).toBe(own);
    expect(taken.fills).toEqual({});
  });

  it("survives saving and loading", () => {
    const put = putPhoto(doc(shapes[3]), {}, "a", fill())!;
    const stored = JSON.parse(JSON.stringify({ schemaVersion: 1, id: "p", name: "P", mode: "template", templateId: "t", ...put, createdAt: 1, updatedAt: 1 }));
    expect(migrateProject(stored).doc.elements[0]).toEqual(put.doc.elements[0]);
  });
});

const words: Element = { kind: "text", id: "w", box: box(), text: "hi", font: { family: "Inter", weight: 400, style: "normal" }, size: 40, color: "#000", align: "left" };

describe("a photo in a text", () => {
  it("goes in and out without changing the words, and takes its film along", () => {
    const d = doc(words);
    const filled = putPhoto(d, {}, "w", fill())!;
    expect(filled).toEqual({ doc: d, fills: { w: fill() } });
    const looked = doc({ ...words, look: "movie", leak: 1 } as Element);
    expect(takePhoto(looked, filled.fills, "w", "template")).toEqual({ doc: d, fills: {} });
    expect(takePhoto(d, {}, "w", "freeform")).toBeNull();
  });

  it("covers letters that reach out of the box", () => {
    expect(photoArea(words as never)).toEqual({ w: 320, h: 420, pad: 10 });
  });
});

describe("where several photos go", () => {
  const at = (x: number, y: number) => ({ x, y, w: 200, h: 200, rotation: 0 });
  const frame = (id: string, x: number, y: number, more = {}): Element => ({ kind: "photoFrame", id, shape: "rect", box: at(x, y), ...more });
  const shape = (id: string, x: number, y: number, more = {}): Element => ({ kind: "shape", id, shape: "rect", fill: "#111111", added: true, box: at(x, y), ...more });
  const d = doc(
    frame("f3", 1200, 0), frame("f1", 0, 0), frame("f2", 400, 0), frame("locked", 700, 0, { locked: true }),
    shape("s1", 0, 600), shape("s2", 400, 600), shape("under", 1200, 600), shape("line", 0, 1000, { shape: "line" }),
    { ...words, box: at(1250, 650) } as Element, shape("own", 2400, 0, { added: undefined }),
  );

  it("starts at the one tapped, then goes round the empty frames", () => {
    expect(fillOrder(d, {}, "f2", "template")).toEqual(["f2", "f3", "f1"]);
    expect(fillOrder(d, { f3: fill() }, "f2", "template")).toEqual(["f2", "f1"]);
  });

  it("takes in shapes only from a shape, and not one with something on it", () => {
    expect(fillOrder(d, {}, "s2", "template")).toEqual(["s2", "f3", "f1", "f2", "s1"]);
    // The one tapped is meant, whatever lies on it.
    expect(fillOrder(d, {}, "under", "template")[0]).toBe("under");
  });

  it("is only itself for a text, or a frame with a photo", () => {
    expect(fillOrder(d, {}, "w", "template")).toEqual(["w"]);
    expect(fillOrder(d, { f1: fill() }, "f1", "template")).toEqual(["f1"]);
  });
});

describe("reading order", () => {
  const frame = (id: string, x: number, y: number, w = 400, h = 400): Element => ({ kind: "photoFrame", id, shape: "rect", box: { x, y, w, h, rotation: 0 } });
  it("goes slide by slide, then row by row, then left to right", () => {
    const all = [frame("second", 1100, 0), frame("low", 100, 800), frame("right", 560, 40), frame("left", 60, 60)];
    expect(readingOrder(all).map((e) => e.id)).toEqual(["left", "right", "low", "second"]);
  });
});

describe("the picture mark of an empty frame", () => {
  const frame = (id: string, x: number, y: number, size: number) => ({ kind: "photoFrame" as const, id, shape: "rect" as const, box: { x, y, w: size, h: size, rotation: 0 } });
  it("is left off where something lies over it", () => {
    // A backdrop with a print across the middle, one with a print only in its corner, and a line of words over one.
    expect([...coveredMarks([frame("back", 0, 0, 1000), frame("print", 300, 300, 200)])]).toEqual(["back"]);
    expect([...coveredMarks([frame("back", 0, 0, 1000), frame("print", 0, 0, 200)])]).toEqual([]);
    expect([...coveredMarks([frame("print", 300, 300, 200), frame("back", 0, 0, 1000)])]).toEqual(["print"]);
    const words = { kind: "text" as const, id: "t", box: { x: 0, y: 450, w: 1000, h: 100, rotation: 0 }, text: "a", font: { family: "Inter", weight: 400, style: "normal" as const }, size: 40, color: "#000", align: "left" as const };
    expect([...coveredMarks([frame("back", 0, 0, 1000), words])]).toEqual([]);
  });
});
