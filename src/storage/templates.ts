import { migrateTemplate } from "../model/migrate";
import type { Element, PhotoFrameElement, Template } from "../model/types";
import { SCHEMA_VERSION } from "../model/types";
import { loadBundledTemplate, loadBundledTemplates } from "../templates";
import { db, type StoredTemplate } from "./db";
import { newId } from "./projects";

export const USER_TEMPLATE_PREFIX = "u-";

export type TemplateSource = "bundled" | "mine";
export type TemplateEntry = { template: Template; source: TemplateSource; createdAt?: number };

/**
 * "Save as template" (PLAN.md §9 M6): the layout of a project with every photo
 * turned into an empty frame of the same box, border and shadow. Template-mode
 * frames are already frames; their fills are simply not copied.
 */
export function templateFromDoc(doc: Template, name: string, id = USER_TEMPLATE_PREFIX + newId()): Template {
  const elements: Element[] = doc.elements.map((el) => {
    if (el.kind !== "photo") return structuredClone(el);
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
      ...(el.added ? { added: true } : {}),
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
  };
}

export async function saveUserTemplate(t: Template): Promise<void> {
  await db.templates.put({ ...t, createdAt: Date.now() });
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
