import { beforeEach, describe, expect, it } from "vitest";
import { useEditorStore } from "./editorStore";
import type { Element, Project, Template } from "../model/types";
import { photoElements } from "./editorStore";
import { archPath, emptyFrameIds } from "../model/shapes";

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

const project = (): Project => ({
  schemaVersion: 1, id: "p", name: "P", mode: "template", templateId: "t",
  doc: doc(), fills: {}, createdAt: 1, updatedAt: 1,
});

beforeEach(() => store().loadProject(project()));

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

describe("photo fills", () => {
  const fill = (blobId: string) => ({ blobId, zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 });

  it("adding, adjusting and removing a photo are each one undo step", () => {
    store().commitFill("a", fill("p1"));
    store().commitFill("a", { ...fill("p1"), zoom: 2 });
    store().commitFill("a", null);
    expect(history().pastStates).toHaveLength(3);
    expect(store().fills.a).toBeUndefined();

    history().undo();
    expect(store().fills.a.zoom).toBe(2);
    history().undo();
    expect(store().fills.a.zoom).toBe(1);
  });

  it("ignores a commit that changes nothing", () => {
    store().commitFill("a", fill("p1"));
    store().commitFill("a", fill("p1"));
    store().commitFill("b", null);
    expect(history().pastStates).toHaveLength(1);
  });

  it("auto-fill is a single undo step", () => {
    store().commitFills({ a: fill("p1"), b: fill("p2") });
    expect(history().pastStates).toHaveLength(1);
    history().undo();
    expect(store().fills).toEqual({});
  });

  it("produces a saveable project", () => {
    store().commitFill("a", fill("p1"));
    const p = store().toProject();
    expect(p.id).toBe("p");
    expect(p.fills.a.blobId).toBe("p1");
    expect(p.doc.slideCount).toBe(2);
  });
});

describe("emptyFrameIds", () => {
  it("lists frames without a photo, in reading order", () => {
    const d = doc();
    d.elements = [
      { kind: "photoFrame", id: "f1", shape: "rect", box: { x: 0, y: 0, w: 1, h: 1, rotation: 0 } },
      { kind: "photoFrame", id: "f2", shape: "rect", box: { x: 0, y: 0, w: 1, h: 1, rotation: 0 } },
      { kind: "shape", id: "s", shape: "rect", box: { x: 0, y: 0, w: 1, h: 1, rotation: 0 } },
    ];
    expect(emptyFrameIds({ doc: d, fills: { f1: fill("x") } })).toEqual(["f2"]);
  });
  const fill = (blobId: string) => ({ blobId, zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 });
});

describe("freeform editing", () => {
  const photo = (id: string) => ({
    kind: "photo" as const, id, blobId: "b-" + id,
    box: { x: 0, y: 0, w: 100, h: 100, rotation: 0 },
    fit: { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 },
  });

  it("adding photos is one undo step and selects the last", () => {
    store().addElements([photo("p1"), photo("p2")]);
    expect(store().selectedId).toBe("p2");
    expect(history().pastStates).toHaveLength(1);
    history().undo();
    expect(store().doc.elements.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("changes a photo's crop, ignoring no-op commits", () => {
    store().addElements([photo("p1")]);
    store().commitFit("p1", { zoom: 2, offsetX: 0.1, offsetY: 0, rotation: 0 });
    store().commitFit("p1", { zoom: 2, offsetX: 0.1, offsetY: 0, rotation: 0 });
    expect(history().pastStates).toHaveLength(2);
    const el = store().doc.elements.find((e) => e.id === "p1");
    expect(el?.kind === "photo" && el.fit.zoom).toBe(2);
  });

  it("duplicates with an offset and a new id", () => {
    const id = store().duplicateElement("a")!;
    const copy = store().doc.elements.find((e) => e.id === id)!;
    expect(copy.box.x).toBe(40);
    expect(id).not.toBe("a");
    expect(store().selectedId).toBe(id);
  });

  it("moves layers past the next element they overlap, skipping the rest", () => {
    const at = (id: string, x: number) => ({ kind: "shape" as const, id, shape: "rect" as const, box: { x, y: 0, w: 100, h: 100, rotation: 0 } });
    store().loadProject({ ...project(), doc: { ...doc(), elements: [at("a", 0), at("far", 900), at("c", 50)] } });
    const order = () => store().doc.elements.map((e) => e.id);
    store().moveLayer(["a"], "up");
    expect(order()).toEqual(["far", "c", "a"]);
    store().moveLayer(["a"], "up"); // nothing in front
    store().moveLayer(["far"], "up"); // nothing overlaps it
    expect(order()).toEqual(["far", "c", "a"]);
    expect(history().pastStates).toHaveLength(1);
    store().moveLayer(["a"], "down");
    expect(order()).toEqual(["far", "a", "c"]);
  });

  it("removing an element also removes its photo fill and selection", () => {
    store().commitFill("a", { blobId: "x", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 });
    store().select("a");
    store().removeElement("a");
    expect(store().fills.a).toBeUndefined();
    expect(store().selectedId).toBeNull();
  });

  it("changes the background as an undoable step", () => {
    store().setBackground({ type: "solid", color: "#000000" });
    history().undo();
    expect(store().doc.background).toEqual({ type: "solid", color: "#fff" });
  });
});

describe("film look", () => {
  const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0 };
  const fit = { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
  const load = () => {
    const p = project();
    p.doc.elements.push(
      { kind: "photoFrame", id: "full", shape: "rect", box },
      { kind: "photoFrame", id: "empty", shape: "rect", box },
      { kind: "photo", id: "free", blobId: "b2", fit, box },
    );
    p.fills = { full: { blobId: "b1", ...fit } };
    store().loadProject(p);
  };
  const looks = () => Object.fromEntries(store().doc.elements.map((e) => [e.id, "look" in e ? e.look : undefined]));

  it("goes on every photo in one undo step, and only on photos", () => {
    load();
    expect(photoElements(store()).map((e) => e.id)).toEqual(["full", "free"]);
    store().setLook(["a", ...photoElements(store()).map((e) => e.id)], "film");
    expect(looks()).toEqual({ a: undefined, b: undefined, full: "film", empty: undefined, free: "film" });
    expect(history().pastStates).toHaveLength(1);
    history().undo();
    expect(looks().full).toBeUndefined();
  });

  const photo = (id: string) => store().doc.elements.find((e) => e.id === id) as { look?: string; stamp?: boolean; leak?: number };

  it("switches the date stamp on and off, one undo step each", () => {
    load();
    store().setStamp("full", true);
    store().setStamp("full", true);
    expect([photo("full").stamp, history().pastStates.length]).toEqual([true, 1]);
    store().setStamp("full", false);
    expect([photo("full").stamp, history().pastStates.length]).toEqual([undefined, 2]);
  });

  it("changes the light leak one undo step at a time", () => {
    load();
    store().newLeak("full");
    store().newLeak("full");
    expect([photo("full").leak, history().pastStates.length]).toEqual([2, 2]);
    history().undo();
    expect(photo("full").leak).toBe(1);
  });

  it("uses one photo's look and stamp on all, in one step, keeping each leak", () => {
    load();
    store().newLeak("free");
    store().setLook(["full"], "film");
    store().setStamp("full", true);
    const steps = history().pastStates.length;
    store().useOnAll("full");
    expect(photo("free")).toMatchObject({ look: "reel", stamp: true, leak: 1 });
    expect(photo("full").look).toBe("reel"); // film, the first Reel, moves to Reel everywhere
    expect(photo("empty").look).toBeUndefined();
    expect(history().pastStates).toHaveLength(steps + 1);
    store().useOnAll("full");
    expect(history().pastStates).toHaveLength(steps + 1);
    // Off is a choice too.
    store().setLook(["full"]);
    store().setStamp("full", false);
    store().useOnAll("full");
    expect([photo("free").look, photo("free").stamp, photo("free").leak]).toEqual([undefined, undefined, 1]);
  });

  it("does nothing when nothing would change", () => {
    load();
    store().setLook(["full"], undefined);
    expect(history().pastStates).toHaveLength(0);
  });

  it("stays when the photo is swapped or its crop is reset", () => {
    load();
    store().setLook(["full"], "film");
    store().commitFill("full", { blobId: "b3", ...fit });
    expect(looks().full).toBe("film");
  });
});

describe("swapping photos", () => {
  const frame = (id: string, w: number, look?: "film" | "sunburn") => ({ kind: "photoFrame" as const, id, shape: "rect" as const, look, box: { x: 0, y: 0, w, h: 100, rotation: 0 } });
  const fill = (blobId: string) => ({ blobId, zoom: 2, offsetX: 0.1, offsetY: 0, rotation: 0 });
  beforeEach(() =>
    store().loadProject({ ...project(), doc: { ...doc(), elements: [frame("a", 100, "film"), frame("b", 100), frame("wide", 300)] }, fills: { a: fill("p1"), b: fill("p2") } }),
  );
  const look = (id: string) => (store().doc.elements.find((e) => e.id === id) as { look?: string }).look;

  it("exchanges photos, crops and looks in one undo step", () => {
    store().swapPhotos("a", "b");
    expect(store().fills).toEqual({ a: fill("p2"), b: fill("p1") });
    expect([look("a"), look("b")]).toEqual([undefined, "film"]);
    expect(history().pastStates).toHaveLength(1);
  });

  it("moves a photo to an empty frame, with a new crop when the shape differs", () => {
    store().swapPhotos("a", "wide");
    expect(store().fills.a).toBeUndefined();
    expect(store().fills.wide).toMatchObject({ blobId: "p1", zoom: 1, offsetX: 0 });
  });

  it("takes the date stamp and leak along, and the date with the photo", () => {
    store().setStamp("a", true);
    store().newLeak("a");
    store().commitFill("a", { ...fill("p1"), takenAt: 1234 });
    store().swapPhotos("a", "wide");
    expect(store().doc.elements.find((e) => e.id === "wide")).toMatchObject({ look: "film", stamp: true, leak: 1 });
    expect(store().fills.wide).toMatchObject({ blobId: "p1", zoom: 1, takenAt: 1234 });
  });
});

describe("additions to a template", () => {
  const box = { x: 500, y: 500, w: 300, h: 400, rotation: 0 };
  const arch = () => ({ kind: "shape" as const, id: "arch", shape: "path" as const, outline: "arch" as const, svgPath: archPath(300, 400), fill: "#e0457b", box });
  const fill = { blobId: "p1", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
  const el = (id: string) => store().doc.elements.find((e) => e.id === id)!;

  it("marks what you add, and nothing in your own carousel", () => {
    store().addElements([arch()]);
    expect(el("arch").added).toBe(true);
    expect(el("a").added).toBeUndefined();
    store().loadProject({ ...project(), mode: "freeform" });
    store().addElements([arch()]);
    expect(el("arch").added).toBeUndefined();
  });

  it("keeps the mark on a copy", () => {
    store().addElements([arch()]);
    const copy = store().duplicateElement("arch")!;
    expect(el(copy).added).toBe(true);
  });

  it("puts a photo in a shape and takes it out, one step each", () => {
    store().addElements([arch()]);
    const shape = el("arch");
    store().putPhoto("arch", fill);
    expect(history().pastStates).toHaveLength(2);
    expect(el("arch").kind).toBe("photoFrame");
    expect(store().fills.arch).toEqual(fill);
    store().takePhoto("arch");
    expect(history().pastStates).toHaveLength(3);
    expect(el("arch")).toEqual(shape);
    expect(store().fills).toEqual({});
    history().undo();
    expect(el("arch").kind).toBe("photoFrame");
    history().undo();
    expect(el("arch")).toEqual(shape);
  });

  it("turns a shape back when its photo is moved away", () => {
    store().addElements([arch()]);
    store().addElements([{ kind: "photoFrame", id: "own", shape: "rect", box }]);
    store().putPhoto("arch", fill);
    store().swapPhotos("arch", "own");
    expect(el("arch").kind).toBe("shape");
    expect(store().fills).toEqual({ own: expect.objectContaining({ blobId: "p1" }) });
  });

  it("draws an arch again when it is resized", () => {
    store().addElements([arch()]);
    store().commitBox("arch", { w: 600 });
    expect(el("arch")).toMatchObject({ svgPath: archPath(600, 400) });
  });
});

describe("moving things off the canvas", () => {
  const box = (id = "a") => store().doc.elements.find((e) => e.id === id)!.box;
  const centre = () => [box().x + box().w / 2, box().y + box().h / 2];

  it.each(["template", "freeform"] as const)("keeps the middle on the canvas (%s)", (mode) => {
    store().loadProject({ ...project(), mode });
    store().commitBox("a", { x: -900, y: 5000 });
    expect(centre()).toEqual([0, 1350]);
    store().commitBox("a", { x: 9000, y: -500, w: 400 });
    expect(centre()).toEqual([2160, 0]);
    store().commitBox("a", { w: 9000, h: 100 }); // bigger than the canvas is fine
    expect(box().w).toBe(9000);
  });

  it("leaves what is already further out until it is moved", () => {
    const far = doc();
    far.elements[0].box = { x: -900, y: 0, w: 100, h: 100, rotation: 0 };
    store().loadProject({ ...project(), doc: far });
    store().commitBox("a", { x: -900, y: 0 });
    store().commitBox("a", { rotation: 10 });
    expect(box().x).toBe(-900);
  });
});

describe("a photo for something that is gone", () => {
  it("changes nothing, so redo stays", () => {
    store().commitBox("a", { x: 50 });
    history().undo();
    store().putPhoto("gone", { blobId: "x", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 });
    expect(store().fills).toEqual({});
    expect(history().futureStates).toHaveLength(1);
  });
});

describe("a template's own words", () => {
  const words = { kind: "text", id: "w", box: { x: 100, y: 100, w: 400, h: 100, rotation: 0 }, text: "hi", font: { family: "Inter", weight: 400, style: "normal" }, size: 40, color: "#000", align: "left" } as const;
  const load = (mode: Project["mode"]) => store().loadProject({ ...project(), mode, doc: { ...doc(), elements: [...doc().elements, { ...words }] } });
  const own = (id: string) => store().doc.elements.find((e) => e.id === id)?.added;

  it("become yours once moved, in one step that Undo takes back", () => {
    load("template");
    store().commitBox("w", { x: 100, y: 100 });
    expect(own("w")).toBeUndefined();
    store().commitBox("w", { x: 300, y: 200 });
    expect([own("w"), own("a"), history().pastStates.length]).toEqual([true, undefined, 1]);
    history().undo();
    expect(store().doc.elements.at(-1)).toEqual(words);
  });

  it("need no mark in your own layout", () => {
    load("freeform");
    store().commitBox("w", { x: 300 });
    expect(own("w")).toBeUndefined();
  });
});

describe("several items at once", () => {
  const box = (x: number) => ({ x, y: 0, w: 100, h: 100, rotation: 0 });
  const shape = (id: string, x: number, more = {}) => ({ kind: "shape", id, box: box(x), shape: "rect", fill: "#000000", ...more }) as unknown as Element;
  const words = { kind: "text", id: "words", box: box(500), text: "Hi", font: { family: "Inter", weight: 700, style: "normal" }, size: 40, color: "#000000", align: "left" } as unknown as Element;
  const st = () => useEditorStore.getState();
  const past = () => useEditorStore.temporal.getState().pastStates.length;
  const ids = () => st().doc.elements.map((e) => e.id);
  const open = (mode: "freeform" | "template", elements: Element[]) =>
    st().loadProject({ ...st().toProject(), id: "several", mode, fills: {}, doc: { ...st().doc, slideCount: 3, aspect: "4:5", elements } });

  it("are picked instead of one being selected, never both", () => {
    open("freeform", [shape("a", 0), shape("b", 200)]);
    st().select("a");
    st().pick(["a", "b"]);
    expect([st().selectedId, st().picked]).toEqual([null, ["a", "b"]]);
    st().togglePick("a");
    st().togglePick("b");
    expect(st().picked).toEqual([]);
    st().pick(["a", "b"]);
    st().select("b");
    expect([st().selectedId, st().picked]).toEqual(["b", []]);
  });

  it("move, are copied and are deleted in one step each", () => {
    open("freeform", [shape("a", 0), shape("b", 200), shape("c", 400)]);
    st().commitBoxes(new Map([["a", box(10)], ["b", box(210)]]));
    expect(past()).toBe(1);
    st().commitBoxes(new Map([["a", box(10)]]));
    expect(past()).toBe(1); // nothing moved
    st().duplicateElements(["b", "a"]);
    expect(past()).toBe(2);
    expect(st().doc.elements.slice(3).map((e) => e.box.x)).toEqual([50, 250]); // in drawing order
    expect(st().picked).toEqual(ids().slice(3));
    st().removeElements(st().picked);
    expect([past(), ids(), st().picked]).toEqual([3, ["a", "b", "c"], []]);
  });

  it("leave a template's own pieces in place, and make its words yours once moved", () => {
    open("template", [shape("own", 0), words, shape("mine", 700, { added: true })]);
    st().removeElements(["words"]); // not moved yet, so still the template's
    expect([past(), ids().includes("words")]).toEqual([0, true]);
    st().commitBoxes(new Map([["words", box(600)], ["mine", box(800)]]));
    expect(past()).toBe(1);
    expect(st().doc.elements[1]).toMatchObject({ added: true, box: { x: 600 } });
    st().removeElements(["own", "mine"]);
    expect(ids()).toEqual(["own", "words"]);
    const n = ids().length;
    st().duplicateElements(["own"]);
    expect(ids()).toHaveLength(n);
  });

  it("can be locked: nothing moves, copies or deletes them until they are unlocked", () => {
    open("freeform", [shape("a", 0), shape("b", 200)]);
    st().pick(["a"]);
    st().setLocked(["a"], true);
    expect([st().picked, past(), st().doc.elements[0].locked]).toEqual([[], 1, true]);
    st().removeElements(["a"]);
    st().duplicateElements(["a"]);
    expect(ids()).toEqual(["a", "b"]);
    st().setLocked(["a"], false);
    expect("locked" in st().doc.elements[0]).toBe(false);
  });
});
