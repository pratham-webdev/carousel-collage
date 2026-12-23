import { beforeEach, describe, expect, it } from "vitest";
import type { Element, Project, Template } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { anchorFor, canReorder, isListed, itemName, itemsOnSlide, reorder } from "./layers";

const item = (id: string, x: number, w = 100, rotation = 0): Element => ({ kind: "shape", id, shape: "rect", box: { x, y: 0, w, h: 100, rotation } });
/** Slide 1 has a, Q, R, U (front first: U, R, Q, a); slide 2 has P, Q, T. */
const elements = () => [item("a", 0), item("P", 1500), item("Q", 1000, 200), item("R", 100), item("T", 1600), item("U", 200)];
const doc = (els = elements()): Template => ({
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 2, aspect: "4:5",
  background: { type: "solid", color: "#ffffff" }, elements: els,
});
const ids = (els: Element[]) => els.map((e) => e.id);
const slide = (els: Element[], i: number) => ids(itemsOnSlide(doc(els), i, "freeform"));
/** Drag the row for `id` to place `to` in the list of slide `s`. */
const drag = (els: Element[], s: number, id: string, to: number) => {
  const rows = itemsOnSlide(doc(els), s, "freeform");
  const target = anchorFor(rows, rows.findIndex((e) => e.id === id), to);
  return target ? reorder(els, id, target.anchorId, target.side) : els;
};

describe("the list of a slide", () => {
  it("is front first, with an item over a cut on both slides", () => {
    expect(slide(elements(), 0)).toEqual(["U", "R", "Q", "a"]);
    expect(slide(elements(), 1)).toEqual(["T", "Q", "P"]);
  });

  it("leaves out an item that only touches the cut, and counts a rotated item's bounds", () => {
    expect(slide([item("touch", 980), item("turned", 1085, 100, 45)], 0)).toEqual(["turned", "touch"]);
    expect(slide([item("touch", 980)], 1)).toEqual([]);
  });

  it("in a template lists your additions and the frames, not its own lettering or shapes", () => {
    const box = { x: 0, y: 0, w: 10, h: 10, rotation: 0 };
    const text = (id: string): Element => ({ kind: "text", id, text: "Hi", box, size: 20, color: "#000000", align: "left", font: { family: "Inter", weight: 400, style: "normal" } });
    const all: Element[] = [item("s", 0), { kind: "photoFrame", id: "f", shape: "rect", box }, text("t"), { ...item("mine", 0), added: true }, { ...text("words"), added: true }];
    expect(ids(itemsOnSlide(doc(all), 0, "template"))).toEqual(["words", "mine", "f"]);
    expect(all.map((e) => isListed(e, "freeform"))).toEqual([true, true, true, true, true]);
  });

  it("reorders everything in your own carousel, and only additions in a template", () => {
    expect(canReorder(item("a", 0), "freeform")).toBe(true);
    expect(canReorder(item("a", 0), "template")).toBe(false);
    expect(canReorder({ ...item("a", 0), added: true }, "template")).toBe(true);
  });
});

describe("row names", () => {
  it("names text by its words and a frame by what is in it", () => {
    const box = { x: 0, y: 0, w: 10, h: 10, rotation: 0 };
    const frame: Element = { kind: "photoFrame", id: "f", shape: "rect", box };
    const text: Element = { kind: "text", id: "t", text: " Golden\nhour ", box, size: 20, color: "#000000", align: "left", font: { family: "Inter", weight: 400, style: "normal" } };
    expect(itemName(text, {})).toBe("Golden hour");
    expect(itemName({ ...text, text: " " }, {})).toBe("Text");
    expect(itemName(frame, {})).toBe("Empty frame");
    expect(itemName(frame, { f: { blobId: "b", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 } })).toBe("Photo");
    expect(itemName(item("s", 0), {})).toBe("Rectangle");
  });
});

describe("reordering", () => {
  it("moves only the dragged item, just past the row it passed", () => {
    expect(ids(drag(elements(), 0, "Q", 0))).toEqual(["a", "P", "R", "T", "U", "Q"]);
    expect(ids(drag(elements(), 0, "U", 1))).toEqual(["a", "P", "Q", "U", "R", "T"]);
  });

  it("gives the list the order it was dragged to, from and to every place", () => {
    const rows = slide(elements(), 0);
    for (let i = 0; i < rows.length; i++) {
      for (let j = 0; j < rows.length; j++) {
        const next = drag(elements(), 0, rows[i], j);
        const want = [...rows];
        want.splice(j, 0, ...want.splice(i, 1));
        expect(slide(next, 0)).toEqual(want);
        // No pair without the dragged item changes, on this slide or off it.
        expect(ids(next).filter((id) => id !== rows[i])).toEqual(ids(elements()).filter((id) => id !== rows[i]));
      }
    }
  });

  it("changes nothing when dropped where it was", () => {
    const els = elements();
    expect(drag(els, 0, "R", 1)).toBe(els);
    expect(reorder(els, "gone", "R", "front")).toBe(els);
    expect(reorder(els, "R", "gone", "front")).toBe(els);
    expect(reorder(els, "R", "Q", "front")).toBe(els);
  });

  it("moves an item over a cut once for both slides", () => {
    const next = drag(elements(), 1, "Q", 0);
    expect(slide(next, 1)).toEqual(["Q", "T", "P"]);
    expect(slide(next, 0)).toEqual(["U", "Q", "R", "a"]);
  });
});

describe("in the store", () => {
  const project = (): Project => ({
    schemaVersion: 1, id: "p", name: "P", mode: "freeform", templateId: null, doc: doc(), fills: {}, createdAt: 1, updatedAt: 1,
  });
  const store = () => useEditorStore.getState();
  const history = () => useEditorStore.temporal.getState();
  beforeEach(() => store().loadProject(project()));

  it("records one undo step for one move, and none for no move", () => {
    store().moveElement("Q", "U", "front");
    expect(ids(store().doc.elements)).toEqual(["a", "P", "R", "T", "U", "Q"]);
    expect(history().pastStates).toHaveLength(1);
    store().moveElement("Q", "U", "front");
    expect(history().pastStates).toHaveLength(1);
    history().undo();
    expect(ids(store().doc.elements)).toEqual(ids(elements()));
  });

  it("pins the slide the list shows, until another project opens", () => {
    store().setLayersSlide(1);
    expect(store().layersSlide).toBe(1);
    expect(history().pastStates).toHaveLength(0);
    store().loadProject(project());
    expect(store().layersSlide).toBeNull();
  });
});

describe("an addition in a template", () => {
  const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0 };
  const frame: Element = { kind: "photoFrame", id: "f", shape: "rect", box };
  const lettering = item("lettering", 0);
  const mine: Element = { ...item("mine", 0), added: true };

  it("can go under the template's own lettering, and back over all of it", () => {
    const rows = itemsOnSlide(doc([frame, lettering, mine]), 0, "template");
    const down = anchorFor(rows, 0, 1)!;
    const under = reorder([frame, lettering, mine], "mine", down.anchorId, down.side);
    expect(ids(under)).toEqual(["mine", "f", "lettering"]);
    const listed = itemsOnSlide(doc(under), 0, "template");
    const up = anchorFor(listed, 1, 0, under.at(-1)!.id)!;
    expect(ids(reorder(under, "mine", up.anchorId, up.side))).toEqual(["f", "lettering", "mine"]);
  });
});
