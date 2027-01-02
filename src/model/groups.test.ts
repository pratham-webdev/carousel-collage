import { beforeEach, describe, expect, it } from "vitest";
import { useEditorStore } from "../store/editorStore";
import { styleFor, wears } from "./copyStyle";
import { nextPast, wholeGroup } from "./groups";
import type { Element, Project } from "./types";

const item = (id: string, x: number): Element => ({ kind: "shape", id, shape: "rect", fill: "#111111", box: { x, y: 0, w: 100, h: 100, rotation: 0 } });
const text = (id: string): Element => ({ kind: "text", id, text: id, box: { x: 0, y: 0, w: 300, h: 60, rotation: 0 }, size: 40, color: "#222222", align: "left", font: { family: "Inter", weight: 400, style: "normal" } });
const project = (elements: Element[], mode: "freeform" | "template" = "freeform"): Project => ({
  schemaVersion: 1, id: "p", name: "P", mode, templateId: null, fills: {}, createdAt: 1, updatedAt: 1,
  doc: { schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 2, aspect: "4:5", background: { type: "solid", color: "#ffffff" }, elements },
});
const st = () => useEditorStore.getState();
const order = () => st().doc.elements.map((e) => e.id).join("");
const steps = () => useEditorStore.temporal.getState().pastStates.length;

describe("groups", () => {
  beforeEach(() => st().loadProject(project([item("a", 0), item("b", 50), item("c", 500), item("d", 60)])));
  const group = (...ids: string[]) => {
    st().pick(ids);
    st().groupPicked();
    return st().groupId!;
  };

  it("goes together where the front one is, as one undo step", () => {
    const g = group("a", "c");
    expect(order()).toBe("bacd");
    expect(st().picked).toEqual(["a", "c"]);
    expect(wholeGroup(st().doc.elements, ["a", "c"])).toBe(g);
    expect(steps()).toBe(1);
    st().ungroup();
    expect(st().groupId).toBeNull();
    expect(st().picked).toEqual(["a", "c"]);
    expect(st().doc.elements.some((e) => e.group)).toBe(false);
  });

  it("is selected by a tap on any of it, and entered for one", () => {
    const g = group("a", "b");
    st().select(null);
    st().tapItem("a");
    expect(st()).toMatchObject({ groupId: g, picked: ["a", "b"], selectedId: null });
    expect(st().enterGroup("b")).toBe(true);
    expect(st()).toMatchObject({ groupId: null, picked: [], selectedId: "b" });
    st().tapItem("a"); // still inside
    expect(st().selectedId).toBe("a");
    st().tapItem("d");
    st().tapItem("a"); // from outside
    expect(st().groupId).toBe(g);
  });

  it("is picked, locked and unlocked whole", () => {
    group("a", "b");
    st().pick(["c"]);
    st().tapItem("a");
    expect(st().picked).toEqual(["c", "a", "b"]);
    st().tapItem("b");
    expect(st().picked).toEqual(["c"]);
    st().setLocked(["a"], true);
    expect(st().doc.elements.filter((e) => e.locked).map((e) => e.id)).toEqual(["a", "b"]);
    st().setLocked(["b"], false);
    expect(st().doc.elements.some((e) => e.locked)).toBe(false);
  });

  it("gives its copies a group of their own, and a copy of one item none", () => {
    const g = group("a", "b");
    st().duplicateElements(["a", "b"]);
    const copies = st().doc.elements.slice(-2);
    expect(copies[0].group).toBe(copies[1].group);
    expect(copies[0].group).not.toBe(g);
    expect(st().groupId).toBe(copies[0].group);
    st().duplicateElement("a");
    expect(st().doc.elements.at(-1)!.group).toBeUndefined();
  });

  it("is no group once one is left", () => {
    group("a", "b");
    st().removeElement("a");
    expect(st().doc.elements.some((e) => e.group)).toBe(false);
  });

  it("moves in front of what it overlaps, and an item of it only inside it", () => {
    group("a", "b"); // a b c d, and d lies over both
    const { elements } = st().doc;
    expect(nextPast(elements, ["a", "b"], "up")).toBe("d");
    expect(nextPast(elements, ["b"], "up")).toBeNull();
    expect(nextPast(elements, ["a"], "up")).toBe("b");
    st().moveLayer(["a", "b"], "up");
    expect(order()).toBe("cdab");
    st().moveLayer(["d"], "up"); // past the whole group
    expect(order()).toBe("cabd");
  });

  it("makes a template's own words yours", () => {
    st().loadProject(project([text("own"), { ...item("mine", 0), added: true }], "template"));
    group("own", "mine");
    expect(st().doc.elements.every((e) => e.added && e.group)).toBe(true);
  });
});

describe("copy style", () => {
  const style = (from: Element, to: Element, mode: "freeform" | "template" = "freeform") => styleFor(from, to, {}, mode);
  const box = { x: 1, y: 2, w: 3, h: 4, rotation: 5 };

  it("copies what both have, and never the words, the place or the photo", () => {
    const from: Element = { ...(text("from") as Extract<Element, { kind: "text" }>), size: 90, color: "#ff0000", letterSpacing: 4, opacity: 0.5 };
    expect(style(from, text("to"))).toEqual({ opacity: 0.5, color: "#ff0000", font: { family: "Inter", weight: 400, style: "normal" }, size: 90, letterSpacing: 4, lineHeight: undefined });
    expect(style(from, item("s", 0))).toEqual({ opacity: 0.5, fill: "#ff0000" });
  });

  it("takes border, shadow and corners between photos and shapes", () => {
    const photo: Element = { kind: "photo", id: "p", blobId: "b", fit: { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 }, box, border: { width: 24, color: "#ffffff" }, cornerRadius: 32 };
    expect(style(photo, item("s", 0))).toMatchObject({ stroke: { width: 24, color: "#ffffff" }, cornerRadius: 32 });
    expect(style(item("s", 0), photo)).toMatchObject({ border: undefined, shadow: undefined, cornerRadius: undefined });
    expect(style(photo, { kind: "photoFrame", id: "f", shape: "rect", box })).toMatchObject({ shape: "rounded", cornerRadius: 32 });
    expect(style(photo, { kind: "photoFrame", id: "f", shape: "circle", box })).not.toHaveProperty("shape");
  });

  it("leaves a template's own frames and shapes in their form", () => {
    expect(style(text("t"), item("s", 0), "template")).toEqual({});
    expect(style(item("s", 0), text("t"), "template")).toMatchObject({ color: "#111111" });
  });

  it("knows whether an item still has the style", () => {
    const look = style(text("t"), item("s", 0));
    expect(wears(item("s", 0), look)).toBe(false);
    expect(wears({ ...item("s", 0), ...look } as Element, look)).toBe(true);
  });
});
