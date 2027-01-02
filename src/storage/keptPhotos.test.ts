/**
 * Photos a saved template keeps: they must outlive the carousel they came from,
 * go when the template goes, and be in every backup.
 */
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { migrateTemplate } from "../model/migrate";
import type { Element, Template } from "../model/types";
import { loadBundledTemplate } from "../templates";
import { createBackup, restoreBackup } from "./backup";
import { db, type StoredPhoto } from "./db";
import { startDraft, forgetDraft } from "./drafts";
import { cleanUpPhotos } from "./photoLock";
import { blankProject, collectUnusedPhotos, createProject, deleteProject, projectFromTemplate } from "./projects";
import {
  deleteUserTemplate,
  findTemplate,
  listUserTemplates,
  renameUserTemplate,
  saveUserTemplate,
  templateFromDoc,
  droppedPhotos,
  freeName,
  startTicked,
} from "./templates";

const photo = (id: string): StoredPhoto => ({
  id, original: new Blob([id]), preview: new Blob([id]), thumb: new Blob([id]), width: 40, height: 30, createdAt: 1,
});
const fill = (blobId: string) => ({ blobId, zoom: 2, offsetX: 0.1, offsetY: 0, rotation: 3, takenAt: 9 });
const box = { x: 0, y: 0, w: 300, h: 400, rotation: 0 };
const fit = { zoom: 1.5, offsetX: 0, offsetY: 0.2, rotation: 0 };
const ids = async () => (await db.photos.toCollection().primaryKeys()).sort();

/** A carousel with two filled frames, an added photo and an added arch holding one. */
function carousel() {
  const project = projectFromTemplate(loadBundledTemplate("good-things-3")!, 100);
  const [a, b] = project.doc.elements.filter((e) => e.kind === "photoFrame");
  project.fills = { [a.id]: fill("in-a"), [b.id]: fill("in-b"), arch: fill("in-arch") };
  project.doc.elements.push(
    { kind: "photo", id: "loose", box, blobId: "in-loose", fit, cornerRadius: 30, takenAt: 7, added: true },
    { kind: "photoFrame", id: "arch", box, shape: "path", outline: "arch", svgPath: "M0 0Z", paint: "#e0457b", added: true },
  );
  return { project, a: a.id, b: b.id };
}

beforeEach(async () => {
  await Promise.all([db.projects, db.photos, db.thumbs, db.templates].map((t) => t.clear()));
  await db.photos.bulkPut(["in-a", "in-b", "in-arch", "in-loose"].map(photo));
});

describe("saving a template", () => {
  it("keeps only the photos chosen, and nothing moves in what is made from it", () => {
    const { project, a, b } = carousel();
    const t = templateFromDoc(project.doc, "Mine", "u-1", { fills: project.fills, keep: new Set([a, "loose"]) });
    expect(Object.keys(t.kept!).sort()).toEqual([a, "loose"].sort());
    expect(t.kept![a]).toEqual(fill("in-a"));
    expect(t.kept!.loose).toEqual({ blobId: "in-loose", ...fit, takenAt: 7 });
    expect(JSON.stringify(t)).not.toContain("in-b");
    expect(JSON.stringify(t)).not.toContain("in-arch");
    expect(t.elements.some((e) => "added" in e || "paint" in e)).toBe(false);
    expect(t.elements.find((e) => e.id === "loose")).toMatchObject({ kind: "photoFrame", shape: "rounded", cornerRadius: 30 });
    expect(t.elements.find((e) => e.id === "arch")).toMatchObject({ kind: "photoFrame", outline: "arch" });

    const made = projectFromTemplate(t);
    expect(made.doc).not.toHaveProperty("kept");
    expect(made.mode).toBe("template");
    expect(made.fills).toEqual(t.kept);
    expect(made.fills).not.toBe(t.kept);
    expect(made.doc.elements.find((e) => e.id === b)).toBeDefined();
  });

  it("keeps opacity, a photo's too, and drops groups", () => {
    const { project } = carousel();
    project.doc.elements = project.doc.elements.map((e) => ({ ...e, opacity: 0.5, group: "g" }));
    const t = templateFromDoc(project.doc, "Mine", "u-1", { fills: project.fills, keep: new Set() });
    expect(t.elements.every((e) => e.opacity === 0.5 && !("group" in e))).toBe(true);
  });

  it("keeps a photo in a text, or leaves the plain text without its film", () => {
    const project = blankProject({ slideCount: 1, aspect: "1:1", background: { type: "solid", color: "#000000" } });
    const words: Element = { kind: "text", id: "w", box: { x: 0, y: 0, w: 400, h: 100, rotation: 0 }, text: "Jam", font: { family: "Inter", weight: 400, style: "normal" }, size: 80, color: "#ffffff", align: "left" };
    const doc = { ...project.doc, elements: [{ ...words, look: "movie", leak: 1 } as Element] };
    const fills = { w: { blobId: "p", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 } };
    const kept = migrateTemplate(templateFromDoc(doc, "Mine", "u-1", { fills, keep: new Set(["w"]) }));
    expect([kept.elements, kept.kept]).toEqual([doc.elements, fills]);
    const plain = templateFromDoc(doc, "Mine", "u-1", { fills, keep: new Set() });
    expect([plain.elements, plain.kept]).toEqual([[words], undefined]);
  });

  it("opens one saved before the update the same, with its additions now staying put", () => {
    const old = templateFromDoc(loadBundledTemplate("good-things-3")!, "Old", "u-old");
    old.elements.push({ kind: "shape", id: "s", box, shape: "rect", fill: "#000000", added: true });
    const made = projectFromTemplate(migrateTemplate(old));
    expect(made.fills).toEqual({});
    expect(made.doc.elements.map((e) => e.box)).toEqual(old.elements.map((e) => e.box));
    expect(made.doc.elements.some((e) => e.added)).toBe(false);
  });

  it("drops kept entries that make no sense, and keeps the template", () => {
    const { project, a } = carousel();
    const t = templateFromDoc(project.doc, "Mine", "u-1", { fills: project.fills, keep: new Set([a]) });
    const read = (kept: unknown) => migrateTemplate({ ...t, kept }).kept;
    expect(read({ [a]: fill("p"), nobody: fill("p"), loose: { blobId: 4 } })).toEqual({ [a]: fill("p") });
    for (const bad of [null, 5, "x", [], { [a]: { ...fill("p"), zoom: null } }]) expect(read(bad)).toBeUndefined();
  });

  it("gives a second template of a name its own, and keeps the place of a replaced one", async () => {
    const base = templateFromDoc(loadBundledTemplate("good-things-3")!, "Market", "u-1");
    await saveUserTemplate(base);
    await saveUserTemplate({ ...base, id: "u-2" });
    await saveUserTemplate({ ...base, id: "u-3" });
    expect((await listUserTemplates()).map((t) => t.name).sort()).toEqual(["Market", "Market 2", "Market 3"]);
    const { createdAt } = (await db.templates.get("u-1"))!;
    await saveUserTemplate({ ...base, slideCount: 2 });
    expect(await db.templates.get("u-1")).toMatchObject({ name: "Market", slideCount: 2, createdAt });
    expect(await db.templates.count()).toBe(3);
  });

  it("renames, without clashing, and not one that is gone", async () => {
    const base = templateFromDoc(loadBundledTemplate("good-things-3")!, "Market", "u-1");
    await saveUserTemplate(base);
    await saveUserTemplate({ ...base, id: "u-2", name: "Lunch" });
    await renameUserTemplate("u-2", " Market ");
    expect((await findTemplate("u-2"))?.name).toBe("Market 2");
    await renameUserTemplate("u-9", "Ghost");
    expect(await db.templates.count()).toBe(2);
  });
});

describe("kept photos and clean-up", () => {
  async function saved() {
    const { project, a } = carousel();
    await createProject(project);
    await saveUserTemplate(templateFromDoc(project.doc, "Mine", "u-1", { fills: project.fills, keep: new Set([a, "loose"]) }));
    return { project, a };
  }

  it("keeps them when the carousel they came from is deleted", async () => {
    const { project } = await saved();
    await deleteProject(project.id);
    expect(await cleanUpPhotos()).toBe(2);
    expect(await ids()).toEqual(["in-a", "in-loose"]);
  });

  it("lets them go with the template, once nothing else uses them", async () => {
    const { project, a } = await saved();
    await deleteProject(project.id);
    const made = projectFromTemplate((await findTemplate("u-1"))!);
    await createProject({ ...made, fills: { [a]: made.fills[a] } });
    await deleteUserTemplate("u-1");
    await collectUnusedPhotos();
    expect(await ids()).toEqual(["in-a"]);
  });

  it("keeps them even for a template too damaged to list", async () => {
    await db.templates.put({ id: "u-bad", createdAt: 1, elements: 3, kept: { x: fill("in-b"), y: null } } as never);
    await collectUnusedPhotos();
    expect(await ids()).toEqual(["in-b"]);
  });

  it("keeps those of a new carousel not saved yet", async () => {
    const made = projectFromTemplate(loadBundledTemplate("good-things-3")!);
    made.fills = { x: fill("in-a") };
    startDraft(made);
    await collectUnusedPhotos();
    expect(await ids()).toEqual(["in-a"]);
    forgetDraft(made.id);
    await collectUnusedPhotos();
    expect(await ids()).toEqual([]);
  });

  it("backs them up and brings them back", async () => {
    const { project } = await saved();
    const before = (await findTemplate("u-1")) as Template;
    await deleteProject(project.id);
    await cleanUpPhotos();
    const backup = await createBackup();
    await Promise.all([db.photos, db.templates].map((t) => t.clear()));
    expect(await restoreBackup(backup)).toMatchObject({ templates: 1, photos: 2, damaged: 0 });
    expect(await findTemplate("u-1")).toEqual(before);
    await collectUnusedPhotos();
    expect(await ids()).toEqual(["in-a", "in-loose"]);
  });

  it("saves nothing twice when saved twice, and nothing at all when the save fails", async () => {
    const t = templateFromDoc(blankProject({ slideCount: 1, aspect: "1:1", background: { type: "solid", color: "#000000" } }).doc, "Twice", "u-t");
    await Promise.all([saveUserTemplate(t), saveUserTemplate(t)]);
    expect(await db.templates.count()).toBe(1);
    expect((await findTemplate("u-t"))?.name).toBe("Twice");
    const full = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    db.templates.hook("creating", full);
    await expect(saveUserTemplate({ ...t, id: "u-u" })).rejects.toThrow();
    db.templates.hook("creating").unsubscribe(full);
    expect(await db.templates.count()).toBe(1);
  });
});

describe("a name for a new template", () => {
  it.each([
    ["Trip 2025", [], "Trip 2025"],
    ["Trip 2025", ["Trip 2025"], "Trip 2025 2"],
    ["Trip 2025", ["Trip 2025", "Trip 2025 2"], "Trip 2025 3"],
    ["Room 101", ["Room 101"], "Room 101 2"],
    ["Walk", ["Walk", "Walk 2"], "Walk 3"],
    ["Walk 2", ["Walk", "Walk 2"], "Walk 3"],
    ["Day 14", ["Day", "Day 14"], "Day 15"],
  ])("%s beside %j is %s", (name, taken, want) => {
    expect(freeName(name as string, taken as string[])).toBe(want);
  });
});

describe("saving over a template that keeps photos", () => {
  const box = { x: 0, y: 0, w: 100, h: 100, rotation: 0 };
  const fit = { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
  const doc: Template = {
    schemaVersion: 1, id: "d", name: "d", tags: [], slideCount: 1, aspect: "4:5", background: { type: "solid", color: "#000" },
    elements: [{ kind: "photoFrame", id: "a", box, shape: "rect" }, { kind: "photoFrame", id: "b", box, shape: "rect" }],
  };
  const old: Template = { ...doc, kept: { a: { blobId: "kept", ...fit } } };
  const with_ = (a?: string, b?: string) => Object.fromEntries(Object.entries({ a, b }).filter(([, v]) => v).map(([k, v]) => [k, { blobId: v!, ...fit }]));

  it("ticks the photo it kept, one swapped into its place, and one moved elsewhere", () => {
    expect(startTicked(old, doc, with_("kept", "other"))).toEqual(["a"]);
    expect(startTicked(old, doc, with_("swapped"))).toEqual(["a"]);
    expect(startTicked(old, doc, with_("other", "kept"))).toEqual(["a", "b"]);
  });

  it("counts the kept photos that would be left out", () => {
    expect(droppedPhotos(old, doc, with_("kept"), new Set(["a"]))).toBe(0);
    expect(droppedPhotos(old, doc, with_("kept"), new Set())).toBe(1);
    expect(droppedPhotos(old, doc, with_("swapped"), new Set(["a"]))).toBe(0);
    expect(droppedPhotos(old, doc, with_(), new Set())).toBe(1);
    expect(droppedPhotos(old, doc, with_(undefined, "kept"), new Set(["b"]))).toBe(0);
  });
});

describe("a kept photo that is gone from storage", () => {
  it("leaves its frame empty in what is opened", async () => {
    const t = { ...loadBundledTemplate("instant-print-1")!, id: "u-gone" };
    const frame = t.elements.find((e) => e.kind === "photoFrame")!;
    await saveUserTemplate({ ...t, kept: { [frame.id]: { blobId: "nowhere", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 } } });
    const found = (await findTemplate("u-gone"))!;
    expect(found.kept).toBeUndefined();
    expect(projectFromTemplate(found).fills).toEqual({});
  });
});
