import { migrateTemplate } from "../model/migrate";
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { loadBundledTemplate } from "../templates";
import { createBackup, restoreBackup } from "./backup";
import { db, type StoredPhoto } from "./db";
import { blankProject } from "./projects";
import { cleanUpPhotos, holdPhotos } from "./photoLock";
import { findTemplate, listAllTemplates, saveUserTemplate, templateFromDoc } from "./templates";
import {
  collectUnusedPhotos, createProject, deleteProject, duplicateProject, getProject, getThumbnail, listProjects,
  projectFromTemplate, renameProject, saveProject, saveThumbnail,
} from "./projects";

const photo = (id: string): StoredPhoto => ({
  id,
  original: new Blob([`orig-${id}`], { type: "image/jpeg" }),
  preview: new Blob([`prev-${id}`], { type: "image/webp" }),
  thumb: new Blob([`thumb-${id}`], { type: "image/webp" }),
  width: 4000,
  height: 3000,
  createdAt: 1,
});

const template = () => loadBundledTemplate("good-things-3")!;

beforeEach(async () => {
  await db.projects.clear();
  await db.photos.clear();
  await db.thumbs.clear();
  await db.templates.clear();
});

describe("projects", () => {
  it("creates, saves and lists projects, newest first", async () => {
    const a = projectFromTemplate(template(), 100);
    const b = projectFromTemplate(template(), 200);
    await createProject(a);
    await createProject(b);
    expect((await listProjects()).map((p) => p.id)).toEqual([b.id, a.id]);

    await saveProject({ ...a, name: "Renamed", updatedAt: 300 });
    const list = await listProjects();
    expect(list[0].id).toBe(a.id);
    expect(list[0].name).toBe("Renamed");
  });

  it("renames without moving the project up the list", async () => {
    const [a, b] = [projectFromTemplate(template(), 100), projectFromTemplate(template(), 200)];
    await createProject(a);
    await createProject(b);
    await renameProject(a.id, "Lisbon");
    expect((await listProjects()).map((p) => p.name)).toEqual([b.name, "Lisbon"]);
  });

  it("duplicates with its picture, and deleting one keeps the other's photos", async () => {
    const a = { ...projectFromTemplate(template(), 100), name: "Lisbon", fills: { f1: { blobId: "p1", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 } } };
    await db.photos.put(photo("p1"));
    await createProject(a);
    await saveThumbnail(a.id, new Blob(["t"]));
    const id = (await duplicateProject(a.id))!;
    await duplicateProject(id);
    expect((await listProjects()).map((p) => p.name).sort()).toEqual(["Lisbon", "Lisbon copy", "Lisbon copy 2"]);
    expect(await getThumbnail(id)).toBeDefined();
    await deleteProject(a.id);
    expect(await collectUnusedPhotos()).toBe(0);
    expect((await getProject(id))?.fills).toEqual(a.fills);
  });

  it("keeps the thumbnail when the project is saved again", async () => {
    const a = projectFromTemplate(template());
    await createProject(a);
    await saveThumbnail(a.id, new Blob(["t"]));
    await saveProject({ ...a, name: "Again" });
    expect(await getThumbnail(a.id)).toBeDefined();
    expect((await listProjects())[0].thumb).toBeDefined();
  });
});

describe("unused photo cleanup", () => {
  it("deletes only photos no project uses", async () => {
    await db.photos.bulkPut([photo("used"), photo("orphan"), photo("kept")]);
    const p = projectFromTemplate(template());
    p.fills.hero = { blobId: "used", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
    await createProject(p);

    expect(await collectUnusedPhotos(["kept"])).toBe(1);
    expect((await db.photos.toCollection().primaryKeys()).sort()).toEqual(["kept", "used"]);
  });

  it("deleting a project removes its photos", async () => {
    await db.photos.put(photo("p1"));
    const p = projectFromTemplate(template());
    p.fills.hero = { blobId: "p1", zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
    await createProject(p);
    await deleteProject(p.id);
    expect(await cleanUpPhotos()).toBe(1);
    expect(await db.photos.count()).toBe(0);
  });

  it("waits while an editor or an import holds the photos", async () => {
    await db.photos.put(photo("for-undo"));
    const editor = holdPhotos();
    await editor.ready;
    expect(await cleanUpPhotos()).toBe(0);
    expect(await db.photos.count()).toBe(1);
    editor.release();
    expect(await cleanUpPhotos()).toBe(1);
  });
});

describe("backup", () => {
  it("round-trips projects, thumbnails and photos", async () => {
    await db.photos.put(photo("p1"));
    const p = projectFromTemplate(template());
    p.fills.hero = { blobId: "p1", zoom: 1.5, offsetX: 0.1, offsetY: 0, rotation: 5 };
    await createProject(p);
    await saveThumbnail(p.id, new Blob(["thumb-bytes"], { type: "image/jpeg" }));

    const backup = await createBackup();
    await db.projects.clear();
    await db.photos.clear();
    await db.thumbs.clear();

    expect(await restoreBackup(backup)).toEqual({ projects: 1, photos: 1, templates: 0, damaged: 0 });
    const restored = await getProject(p.id);
    expect(restored?.fills.hero).toEqual(p.fills.hero);
    expect(await (await getThumbnail(p.id))?.text()).toBe("thumb-bytes");
    const ph = await db.photos.get("p1");
    expect(await ph?.original.text()).toBe("orig-p1");
    expect(ph?.original.type).toBe("image/jpeg");
  });

  it("rejects files that are not backups", async () => {
    await expect(restoreBackup(new Blob(["nope"]))).rejects.toThrow();
  });
});

describe("user templates", () => {
  it("keeps the date stamp and leak, but not the photo's date", () => {
    const doc = migrateTemplate({
      schemaVersion: 1, id: "x", name: "x", slideCount: 1, aspect: "4:5", background: { type: "solid", color: "#000" },
      elements: [{ kind: "photo", id: "p", blobId: "b", takenAt: 5, look: "sunburn", stamp: true, leak: 2, box: { x: 0, y: 0, w: 1, h: 1, rotation: 0 }, fit: { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 } }],
    });
    const [frame] = templateFromDoc(doc, "mine").elements;
    expect(frame).toMatchObject({ look: "sunburn", stamp: true, leak: 2 });
    expect(frame).not.toHaveProperty("takenAt");
  });

  it("saves what you added as part of the template, photos and shapes as frames to fill", async () => {
    const project = projectFromTemplate(template(), 100);
    const box = { x: 0, y: 0, w: 300, h: 400, rotation: 0 };
    const fit = { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
    project.doc.elements.push(
      { kind: "photo", id: "mine-photo", box, blobId: "blob-1", fit, added: true },
      { kind: "shape", id: "mine-shape", shape: "path", outline: "arch", svgPath: "M0 0Z", fill: "#e0457b", box, added: true },
      { kind: "shape", id: "mine-oval", shape: "ellipse", fill: "#000000", stroke: { width: 8, color: "#ffffff" }, box, added: true },
      { kind: "shape", id: "mine-line", shape: "line", fill: "#000000", box, added: true },
    );
    const saved = templateFromDoc(project.doc, "Mine").elements.slice(-4);
    expect(saved[0]).toMatchObject({ kind: "photoFrame" });
    expect(saved[1]).toEqual({ kind: "photoFrame", id: "mine-shape", shape: "path", outline: "arch", svgPath: "M0 0Z", box });
    expect(saved[2]).toEqual({ kind: "photoFrame", id: "mine-oval", shape: "circle", border: { width: 8, color: "#ffffff" }, box });
    // A line can't hold a photo.
    expect(saved[3]).toMatchObject({ kind: "shape", shape: "line" });
    expect(saved.some((e) => "added" in e)).toBe(false);
    // The template's own shapes, and those of your own carousel, stay shapes.
    const own = templateFromDoc({ ...project.doc, elements: [{ kind: "shape", id: "s", shape: "rect", fill: "#000000", box }] }, "Mine");
    expect(own.elements[0].kind).toBe("shape");
  });

  it("turns freeform photos into empty frames with the same look", () => {
    const p = blankProject({ slideCount: 2, aspect: "1:1", background: { type: "solid", color: "#000000" } });
    p.doc.elements.push({
      kind: "photo", id: "a", blobId: "blob-1", box: { x: 10, y: 20, w: 300, h: 200, rotation: 5 },
      fit: { zoom: 2, offsetX: 0.1, offsetY: 0, rotation: 0 }, cornerRadius: 32,
      border: { width: 24, color: "#ffffff" },
    });
    const t = templateFromDoc(p.doc, "  Night  ", "u-test");
    expect(t.id).toBe("u-test");
    expect(t.name).toBe("Night");
    expect(t.tags).toContain("2-slide");
    expect(t.elements[0]).toEqual({
      kind: "photoFrame", id: "a", box: { x: 10, y: 20, w: 300, h: 200, rotation: 5 },
      shape: "rounded", cornerRadius: 32, border: { width: 24, color: "#ffffff" },
    });
    expect(JSON.stringify(t)).not.toContain("blob-1");
  });

  it("lists the others when one is damaged, and backs up and restores without it", async () => {
    await saveUserTemplate(templateFromDoc(template(), "Good", "u-good"));
    const { tags: _t, ...noTags } = templateFromDoc(template(), "No tags", "u-tags");
    await db.templates.put({ ...noTags, createdAt: 1 } as never);
    await db.templates.put({ ...noTags, id: "u-bad", elements: [{ kind: "text", id: "x" }], createdAt: 2 } as never);
    const { entries, damaged } = await listAllTemplates();
    expect(entries.filter((e) => e.source === "mine").map((e) => [e.template.id, e.template.tags.length > 0])).toEqual([["u-good", true], ["u-tags", false]]);
    expect(damaged).toEqual(["u-bad"]);
    await expect(findTemplate("u-bad")).rejects.toThrow();
    expect(await restoreBackup(await createBackup())).toMatchObject({ templates: 2, damaged: 1 });
  });

  it("saves, lists before the bundled ones, finds, and survives a backup", async () => {
    const t = templateFromDoc(template(), "Mine", "u-1");
    await saveUserTemplate(t);
    const { entries: all } = await listAllTemplates();
    expect(all[0]).toMatchObject({ source: "mine", template: { id: "u-1", name: "Mine" } });
    expect(all.at(-1)!.source).toBe("bundled");
    expect((await findTemplate("u-1"))?.name).toBe("Mine");
    expect((await findTemplate("film-reel-3"))?.id).toBe("film-reel-3");

    const backup = await createBackup();
    await db.templates.clear();
    expect((await restoreBackup(backup)).templates).toBe(1);
    expect((await findTemplate("u-1"))?.elements.length).toBe(t.elements.length);
  });
});
