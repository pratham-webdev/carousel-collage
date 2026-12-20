import { beforeEach, describe, expect, it } from "vitest";
import { useEditorStore } from "./editorStore";
import type { Template } from "../model/types";

const doc = (): Template => ({
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 2, aspect: "4:5",
  background: { type: "solid", color: "#fff" },
  elements: [
    { kind: "shape", id: "a", shape: "rect", box: { x: 0, y: 0, w: 100, h: 100, rotation: 0 } },
    { kind: "shape", id: "b", shape: "rect", box: { x: 1500, y: 0, w: 200, h: 100, rotation: 0 } },
  ],
});

const store = () => useEditorStore.getState();
const history = () => useEditorStore.temporal.getState();

beforeEach(() => store().loadDoc(doc()));

describe("undo/redo", () => {
  it("starts with empty history after loading a document", () => {
    expect(history().pastStates).toHaveLength(0);
  });

  it("records one step per committed gesture", () => {
    store().commitBox("a", { x: 50, y: 60 });
    expect(history().pastStates).toHaveLength(1);
    expect(store().doc.elements[0].box).toMatchObject({ x: 50, y: 60 });

    history().undo();
    expect(store().doc.elements[0].box).toMatchObject({ x: 0, y: 0 });
    history().redo();
    expect(store().doc.elements[0].box).toMatchObject({ x: 50, y: 60 });
  });

  it("does not record a step when nothing changed", () => {
    store().commitBox("a", { x: 0, y: 0 });
    expect(history().pastStates).toHaveLength(0);
  });

  it("does not record selection changes", () => {
    store().select("a");
    store().select(null);
    expect(history().pastStates).toHaveLength(0);
  });

  it("undoes adding a slide", () => {
    store().addSlide();
    expect(store().doc.slideCount).toBe(3);
    history().undo();
    expect(store().doc.slideCount).toBe(2);
  });
});

describe("removing slides", () => {
  it("refuses to cut off elements unless forced", () => {
    const r = store().removeLastSlide();
    expect(r.ok).toBe(false);
    if (!r.ok && r.reason === "cutoff") expect(r.cutOff.map((e) => e.id)).toEqual(["b"]);
    expect(store().doc.slideCount).toBe(2);

    expect(store().removeLastSlide(true).ok).toBe(true);
    expect(store().doc.slideCount).toBe(1);
  });

  it("never goes below one slide", () => {
    store().removeLastSlide(true);
    expect(store().removeLastSlide(true)).toEqual({ ok: false, reason: "min" });
  });

  it("never goes above twenty slides", () => {
    for (let i = 0; i < 30; i++) store().addSlide();
    expect(store().doc.slideCount).toBe(20);
  });
});
