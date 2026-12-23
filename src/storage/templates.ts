import { migrateTemplate } from "../model/migrate";
import type { Element, PhotoFill, PhotoFrameElement, Template } from "../model/types";
import { SCHEMA_VERSION } from "../model/types";
import { loadBundledTemplate, loadBundledTemplates } from "../templates";
import { frameFrom, takesPhoto } from "../model/shapes";
import { db, type StoredTemplate } from "./db";
import { newId } from "./projects";

export const USER_TEMPLATE_PREFIX = "u-";

export type TemplateSource = "bundled" | "mine";
export type TemplateEntry = { template: Template; source: TemplateSource; createdAt?: number };

/** The photos in a project to take along: its fills, and which frames and photos keep theirs. */
export type KeptPhotos = { fills: Record<string, PhotoFill>; keep: ReadonlySet<string> };

/**
 * "Save as template" (PLAN.md §9 M6): the layout of a project with every photo
 * turned into an empty frame of the same box, border and shadow, unless it is
 * kept. Template-mode frames are already frames. Nothing stays marked as added:
 * in a project made from this, all of it is the template's own and stays put.
 */
export function templateFromDoc(doc: Template, name: string, id = USER_TEMPLATE_PREFIX + newId(), photos?: KeptPhotos): Template {
  const kept: [string, PhotoFill][] = [];
  const elements: Element[] = doc.elements.map((el) => {
    // A shape you added is somewhere for a photo, whether or not it has had one yet.
    const { added: _, ...own } = structuredClone(el.added && takesPhoto(el) ? frameFrom(el) : el);
    if (photos?.keep.has(el.id)) {
      const fill = el.kind === "photo" ? { blobId: el.blobId, ...el.fit, ...(el.takenAt !== undefined && { takenAt: el.takenAt }) } : photos.fills[el.id];
      if (fill) kept.push([el.id, { ...fill }]);
    }
    if (own.kind === "photoFrame") delete own.paint;
    if (el.kind !== "photo") return own as Element;
    const frame: PhotoFrameElement = {
      kind: "photoFrame",
      id: el.id,
      box: { ...el.box },
      shape: el.cornerRadius ? "rounded" : "rect",
      ...(el.cornerRadius ? { cornerRadius: el.cornerRadius } : {}),
      ...(el.border ? { border: { ...el.border } } : {}),
      ...(el.shadow ? { shadow: { ...el.shadow } } : {}),
      ...(el.look ? { look: el.look } : {}),
      ...(el.stamp ? { stamp: true } : {}),
      ...(el.leak ? { leak: el.leak } : {}),
    };
    return frame;
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name: name.trim() || "My template",
    tags: ["mine", `${doc.slideCount}-slide`],
    slideCount: doc.slideCount,
    aspect: doc.aspect,
    background: structuredClone(doc.background),
    elements,
    ...(kept.length && { kept: Object.fromEntries(kept) }),
  };
}

/** The name, or the name with the first number that no other template has. */
export function freeName(name: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  const base = name.trim() || "My template";
  if (!names.has(base)) return base;
  const stem = base.replace(/ \d+$/, "");
  let n = 2;
  while (names.has(`${stem} ${n}`)) n++;
  return `${stem} ${n}`;
}

async function otherNames(id: string): Promise<string[]> {
  return (await db.templates.toArray()).filter((t) => t.id !== id).map((t) => t.name);
}

/**
 * Save a template, or replace the one with its id, which keeps its place in the
 * list. One transaction, so it is saved whole or not at all, and no two get one name.
 */
export async function saveUserTemplate(t: Template): Promise<void> {
  await db.transaction("rw", db.templates, async () => {
    const old = await db.templates.get(t.id);
    await db.templates.put({ ...t, name: freeName(t.name, await otherNames(t.id)), createdAt: old?.createdAt ?? Date.now() });
  });
}

export async function renameUserTemplate(id: string, name: string): Promise<void> {
  await db.transaction("rw", db.templates, async () => {
    await db.templates.update(id, { name: freeName(name, await otherNames(id)) });
  });
}

export async function deleteUserTemplate(id: string): Promise<void> {
  await db.templates.delete(id);
}

export async function listUserTemplates(): Promise<StoredTemplate[]> {
  return db.templates.orderBy("createdAt").reverse().toArray();
}

export type TemplateList = {
  /** The user's own first, newest first, then the bundled ones. */
  entries: TemplateEntry[];
  /** Ids of saved templates that can't be used. */
  damaged: string[];
};

/** Every template. A damaged one is reported on its own and never hides the others. */
export async function listAllTemplates(): Promise<TemplateList> {
  const entries: TemplateEntry[] = [];
  const damaged: string[] = [];
  for (const { createdAt, ...stored } of await listUserTemplates()) {
    try {
      entries.push({ template: migrateTemplate(stored), source: "mine", createdAt });
    } catch (err) {
      console.warn(`Saved template ${stored.id} is damaged`, err);
      damaged.push(stored.id);
    }
  }
  entries.push(...loadBundledTemplates().map((template): TemplateEntry => ({ template, source: "bundled" })));
  return { entries, damaged };
}

export async function findTemplate(id: string): Promise<Template | null> {
  if (!id.startsWith(USER_TEMPLATE_PREFIX)) return loadBundledTemplate(id);
  const t = await db.templates.get(id);
  if (!t) return null;
  const { createdAt: _c, ...template } = t;
  return migrateTemplate(template);
}
