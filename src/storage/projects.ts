import { SCHEMA_VERSION, type Project, type Template } from "../model/types";
import { db, type StoredProject } from "./db";

export function newId(): string {
  return crypto.randomUUID();
}

export function projectFromTemplate(template: Template, now = Date.now()): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    name: template.name,
    mode: "template",
    templateId: template.id,
    doc: structuredClone(template),
    fills: {},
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

/** Save project content, keeping any existing thumbnail. */
export async function saveProject(project: Project): Promise<void> {
  await db.transaction("rw", db.projects, async () => {
    const existing = await db.projects.get(project.id);
    await db.projects.put({ ...project, thumb: existing?.thumb });
  });
}

export async function saveThumbnail(id: string, thumb: Blob): Promise<void> {
  await db.projects.update(id, { thumb });
}

/** Most recently edited first. */
export async function listProjects(): Promise<StoredProject[]> {
  return db.projects.orderBy("updatedAt").reverse().toArray();
}

export async function deleteProject(id: string): Promise<void> {
  await db.projects.delete(id);
  await collectUnusedPhotos();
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
 * Delete photos no project refers to (PLAN.md §6.8). Runs when no editor is
 * open, so undo history can't still need them. Pass `keep` to protect extra ids.
 */
export async function collectUnusedPhotos(keep: Iterable<string> = []): Promise<number> {
  return db.transaction("rw", db.projects, db.photos, async () => {
    const used = new Set(keep);
    await db.projects.each((p) => {
      for (const id of photoIdsIn(p)) used.add(id);
    });
    const unused = (await db.photos.toCollection().primaryKeys()).filter((id) => !used.has(id));
    await db.photos.bulkDelete(unused);
    return unused.length;
  });
}
