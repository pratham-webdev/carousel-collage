import { describe, expect, it } from "vitest";
import { migrateProject, migrateTemplate } from "./migrate";
import { bundledTemplateIds, loadBundledTemplate } from "../templates";

const valid = {
  schemaVersion: 1, id: "t", name: "T", tags: [], slideCount: 2, aspect: "4:5",
  background: { type: "solid", color: "#fff" }, elements: [],
};

describe("migrateTemplate", () => {
  it("accepts a valid v1 template", () => {
    expect(migrateTemplate(valid).id).toBe("t");
  });

  it("rejects unknown schema versions, bad slide counts and duplicate ids", () => {
    expect(() => migrateTemplate({ ...valid, schemaVersion: 99 })).toThrow(/schemaVersion/);
    expect(() => migrateTemplate({ ...valid, slideCount: 21 })).toThrow(/slideCount/);
    expect(() => migrateTemplate({ ...valid, aspect: "2:1" })).toThrow(/aspect/);
    const el = { kind: "shape", id: "a", shape: "rect", box: { x: 0, y: 0, w: 1, h: 1, rotation: 0 } };
    expect(() => migrateTemplate({ ...valid, elements: [el, el] })).toThrow(/Duplicate/);
  });
});

describe("damaged templates", () => {
  const box = { x: 0, y: 0, w: 1, h: 1, rotation: 0 };

  it("treats missing or odd tags as none", () => {
    expect(migrateTemplate({ ...valid, tags: undefined }).tags).toEqual([]);
    expect(migrateTemplate({ ...valid, tags: ["a", 1, null] }).tags).toEqual(["a"]);
  });

  it.each([
    ["no background", { background: undefined }],
    ["a gradient without stops", { background: { type: "gradient", angle: 0 } }],
    ["an empty element", { elements: [null] }],
    ["a box without numbers", { elements: [{ kind: "shape", id: "a", shape: "rect", box: {} }] }],
    ["text without a font", { elements: [{ kind: "text", id: "a", box, text: "x", size: 10 }] }],
    ["a photo without a fit", { elements: [{ kind: "photo", id: "a", box, blobId: "b" }] }],
  ])("rejects %s", (_name, patch) => {
    expect(() => migrateTemplate({ ...valid, ...patch })).toThrow();
  });
});

describe("bundled templates", () => {
  it.each(bundledTemplateIds())("%s loads and fits its canvas", (id) => {
    const t = loadBundledTemplate(id)!;
    expect(t).not.toBeNull();
    for (const el of t.elements) {
      expect(el.box.x).toBeGreaterThanOrEqual(0);
      expect(el.box.x + el.box.w).toBeLessThanOrEqual(t.slideCount * 1080);
    }
  });
});

describe("a project's own colours", () => {
  it("are kept, and what isn't a colour is dropped", () => {
    const doc = { schemaVersion: 1, id: "d", name: "d", slideCount: 1, aspect: "4:5", background: { type: "solid", color: "#fff" }, elements: [] };
    const project = { schemaVersion: 1, id: "p", mode: "freeform", fills: {}, doc };
    expect(migrateProject({ ...project, colours: ["#b3475d", "red", 4] }).colours).toEqual(["#b3475d"]);
    expect("colours" in migrateProject({ ...project, colours: "#b3475d" })).toBe(false);
    expect("colours" in migrateProject(project)).toBe(false);
  });
});

describe("answered edge warnings", () => {
  const project = { schemaVersion: 1, id: "p", mode: "freeform", fills: {}, doc: { schemaVersion: 1, id: "d", name: "d", slideCount: 1, aspect: "4:5", background: { type: "solid", color: "#fff" }, elements: [] } };
  it("are kept, and a damaged list is dropped without losing the project", () => {
    expect(migrateProject({ ...project, okEdges: ["a"] }).okEdges).toEqual(["a"]);
    expect(migrateProject(project).okEdges).toBeUndefined();
    expect(migrateProject({ ...project, okEdges: "a" }).okEdges).toBeUndefined();
  });
});
