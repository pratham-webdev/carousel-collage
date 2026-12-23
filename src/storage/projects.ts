import { SCHEMA_VERSION, type Project, type Template } from "../model/types";
import { db, type StoredProject } from "./db";
import { currentDraft, forgetDraft } from "./drafts";

export function newId(): string {
  return crypto.randomUUID();
}

export function projectFromTemplate(template: Template, now = Date.now()): Project {
  const { kept, ...doc } = structuredClone(template);
  // All of a template is its own and stays put, also one saved when additions stayed marked.
  for (const el of doc.elements) delete el.added;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: template.name,
    mode: "template",
    templateId: template.id,
    doc,
    fills: kept ?? {},
    createdAt: now,
    updatedAt: now,
  };
}

export async function createProject(project: Project): Promise<void> {
  await db.projects.put(project);
}

export async function getProject(id: string): Promise<StoredProject | undefined> {
  return db.projects.get(id);
}

/** Save project content: one write, so it completes even when started during page unload. */
export async function saveProject(project: Project): Promise<void> {
  await db.projects.put(project);
  forgetDraft(project.id);
}

/** Change part of a stored project. Does nothing if it was deleted. */
export async function updateProject(id: string, patch: Partial<Pick<Project, "doc" | "fills">>): Promise<void> {
  await db.projects.update(id, { ...patch, updatedAt: Date.now() });
}

export async function renameProject(id: string, name: string): Promise<void> {
  await db.projects.update(id, { name });
}

/** Copy a project and its picture. Photos are stored once and shared by id. */
export async function duplicateProject(id: string): Promise<string | null> {
  return db.transaction("rw", db.projects, db.thumbs, async () => {
    const original = await db.projects.get(id);
    if (!original) return null;
    const now = Date.now();
    const names = new Set((await db.projects.toArray()).map((p) => p.name));
    const base = original.name.replace(/ copy( \d+)?$/, "");
    let name = `${base} copy`;
    for (let n = 2; names.has(name); n++) name = `${base} copy ${n}`;
    const copy = { ...original, id: newId(), name, createdAt: now, updatedAt: now };
    await db.projects.put(copy);
    const thumb = await db.thumbs.get(id);
    if (thumb) await db.thumbs.put({ ...thumb, id: copy.id });
    return copy.id;
  });
}

export async function saveThumbnail(id: string, thumb: Blob): Promise<void> {
  await db.thumbs.put({ id, thumb });
}

export async function getThumbnail(id: string): Promise<Blob | undefined> {
  return (await db.thumbs.get(id))?.thumb;
}

export type ProjectListItem = StoredProject & { thumb?: Blob };

/** Most recently edited first, with thumbnails. */
export async function listProjects(): Promise<ProjectListItem[]> {
  const projects = await db.projects.orderBy("updatedAt").reverse().toArray();
  const thumbs = await db.thumbs.bulkGet(projects.map((p) => p.id));
  return projects.map((p, i) => ({ ...p, thumb: thumbs[i]?.thumb }));
}

/** Delete a project. Its photos go with the next `cleanUpPhotos`. */
export async function deleteProject(id: string): Promise<void> {
  await db.transaction("rw", db.projects, db.thumbs, async () => {
    await db.projects.delete(id);
    await db.thumbs.delete(id);
  });
}

/** Every photo id a project refers to (frame fills and freeform photos). */
export function photoIdsIn(project: Project): Set<string> {
  const ids = new Set<string>();
  for (const fill of Object.values(project.fills)) ids.add(fill.blobId);
  for (const el of project.doc.elements) {
    if (el.kind === "photo") ids.add(el.blobId);
    if (el.kind === "sticker" && el.asset.kind === "blob") ids.add(el.asset.blobId);
  }
  const bg = project.doc.background;
  if (bg.type === "image" && bg.asset.kind === "blob") ids.add(bg.asset.blobId);
  return ids;
}

/**
 * Delete photos no project or saved template refers to (PLAN.md §6.8). An open
 * editor's undo history may still need them, so the app goes through
 * `cleanUpPhotos` (photoLock.ts). Pass `keep` to protect extra ids.
 */
export async function collectUnusedPhotos(keep: Iterable<string> = []): Promise<number> {
  return db.transaction("rw", db.projects, db.photos, db.templates, async () => {
    const used = new Set(keep);
    const draft = currentDraft();
    if (draft) for (const id of photoIdsIn(draft)) used.add(id);
    await db.projects.each((p) => {
      for (const id of photoIdsIn(p)) used.add(id);
    });
    // Read with care: a damaged template can't be listed, but its photos stay until it is deleted.
    await db.templates.each((t) => {
      for (const fill of Object.values(t.kept ?? {})) if (fill?.blobId) used.add(fill.blobId);
    });
    const unused = (await db.photos.toCollection().primaryKeys()).filter((id) => !used.has(id));
    await db.photos.bulkDelete(unused);
    return unused.length;
  });
}

export type BlankOptions = {
  slideCount: number;
  aspect: Template["aspect"];
  background: Template["background"];
  name?: string;
};

/** A new "make your own" project: an empty canvas. */
export function blankProject(opts: BlankOptions, now = Date.now()): Project {
  const id = newId();
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name: opts.name ?? "My carousel",
    mode: "freeform",
    templateId: null,
    doc: {
      schemaVersion: SCHEMA_VERSION,
      id: `doc-${id}`,
      name: opts.name ?? "My carousel",
      tags: [],
      slideCount: opts.slideCount,
      aspect: opts.aspect,
      background: opts.background,
      elements: [],
    },
    fills: {},
    createdAt: now,
    updatedAt: now,
  };
}
