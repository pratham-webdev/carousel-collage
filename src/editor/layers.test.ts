import { beforeEach, describe, expect, it } from "vitest";
import type { Element, Project, Template } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { canReorder, isListed, itemName, itemsOnSlide, landsIn, moveRow, rowsOf, rowsWhile } from "./layers";

const item = (id: string, x: number, w = 100, rotation = 0): Element => ({ kind: "shape", id, shape: "rect", box: { x, y: 0, w, h: 100, rotation } });
/** Slide 1 has a, Q, R, U (front first: U, R, Q, a); slide 2 has P, Q, T. */
const elements = () => [item("a", 0), item("P", 1500), item("Q", 1000, 200), item("R", 100), item("T", 1600), item("U", 200)];
const doc = (els = elements()): Template => ({
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 2, aspect: "4:5",
  background: { type: "solid", color: "#ffffff" }, elements: els,
});
const ids = (els: Element[]) => els.map((e) => e.id);
const slide = (els: Element[], i: number) => ids(itemsOnSlide(doc(els), i, "freeform"));
/** Drag the row for `id` to place `to` in the list of slide `s`, with its groups open. */
const drag = (els: Element[], s: number, id: string, to: number, mode: "freeform" | "template" = "freeform", top?: string) => {
  const all = rowsOf(itemsOnSlide(doc(els), s, mode), () => true);
  const rows = rowsWhile(all, all.find((r) => r.id === id)!);
  return moveRow(els, rows, rows.findIndex((r) => r.id === id), to, top);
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
    store().setElements(drag(store().doc.elements, 0, "Q", 0));
    expect(ids(store().doc.elements)).toEqual(["a", "P", "R", "T", "U", "Q"]);
    expect(history().pastStates).toHaveLength(1);
    store().setElements(drag(store().doc.elements, 0, "Q", 0));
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
    const under = drag([frame, lettering, mine], 0, "mine", 1, "template");
    expect(ids(under)).toEqual(["mine", "f", "lettering"]);
    expect(ids(drag(under, 0, "mine", 0, "template", "lettering"))).toEqual(["f", "lettering", "mine"]);
  });
});

describe("groups in the list", () => {
  const of = (group: string, el: Element): Element => ({ ...el, group });
  /** Front first: top, [c, b, a], under. */
  const els = () => [item("under", 0), of("g", item("a", 10)), of("g", item("b", 20)), of("g", item("c", 30)), item("top", 40)];
  const groups = (list: Element[]) => list.map((e) => (e.group ? `${e.id}:${e.group}` : e.id));

  it("has one row for a group, and its items after it while it is open", () => {
    const items = itemsOnSlide(doc(els()), 0, "freeform");
    expect(rowsOf(items, () => false).map((r) => r.id)).toEqual(["top", "group-g", "under"]);
    expect(rowsOf(items, () => true).map((r) => r.id)).toEqual(["top", "group-g", "c", "b", "a", "under"]);
  });

  it("moves a group whole, past another group too", () => {
    expect(groups(drag(els(), 0, "group-g", 0))).toEqual(["under", "top", "a:g", "b:g", "c:g"]);
    expect(groups(drag(els(), 0, "group-g", 2))).toEqual(["a:g", "b:g", "c:g", "under", "top"]);
    const two = [of("h", item("x", 0)), of("h", item("y", 0)), ...els().slice(1, 4)];
    expect(groups(drag(two, 0, "group-h", 0))).toEqual(["a:g", "b:g", "c:g", "x:h", "y:h"]);
    // Between another group's items there is no place for it.
    expect(groups(drag(two, 0, "group-h", 2))).toEqual(["a:g", "b:g", "c:g", "x:h", "y:h"]);
  });

  it("lets a row join between a group's items, and leave past its ends", () => {
    expect(groups(drag(els(), 0, "top", 2))).toEqual(["under", "a:g", "b:g", "top:g", "c:g"]);
    expect(groups(drag(els(), 0, "top", 1))).toEqual(["under", "a:g", "b:g", "c:g", "top:g"]);
    expect(groups(drag(els(), 0, "b", 1))).toEqual(["under", "a:g", "c:g", "b", "top"]);
    expect(groups(drag(els(), 0, "b", 5))).toEqual(["b", "under", "a:g", "c:g", "top"]);
    expect(groups(drag(els(), 0, "c", 4))).toEqual(["under", "c:g", "a:g", "b:g", "top"]);
  });

  it("dissolves a group of one, and locks what joins a locked one", () => {
    const pair = [of("g", item("a", 0)), of("g", item("b", 0)), item("top", 0)];
    expect(groups(drag(pair, 0, "b", 0))).toEqual(["a", "top", "b"]);
    const locked = pair.map((e) => (e.group ? { ...e, locked: true } : e));
    expect(drag(locked, 0, "top", 2).find((e) => e.id === "top")).toMatchObject({ group: "g", locked: true });
  });

  it("knows where a row would land", () => {
    const rows = rowsOf(itemsOnSlide(doc(els()), 0, "freeform"), () => true);
    expect([0, 1, 2, 3, 4, 5].map((to) => landsIn(rows, 0, to))).toEqual([undefined, "g", "g", "g", undefined, undefined]);
  });
});
