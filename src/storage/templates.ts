import { migrateTemplate } from "../model/migrate";
import { photoIn, plainText } from "../model/shapes";
import type { Element, PhotoFill, PhotoFrameElement, Template } from "../model/types";
import { SCHEMA_VERSION } from "../model/types";
import { loadBundledTemplate, loadBundledTemplates } from "../templates";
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
 * kept. Template-mode frames are already frames. Nothing stays marked as added, locked or grouped:
 * in a project made from this, all of it is the template's own and stays put.
 */
export function templateFromDoc(doc: Template, name: string, id = USER_TEMPLATE_PREFIX + newId(), photos?: KeptPhotos): Template {
  const kept: [string, PhotoFill][] = [];
  const elements: Element[] = doc.elements.map((el) => {
    const { added: _, locked: _l, group: _g, ...own } = structuredClone(el);
    if (photos?.keep.has(el.id)) {
      const fill = el.kind === "photo" ? { blobId: el.blobId, ...el.fit, ...(el.takenAt !== undefined && { takenAt: el.takenAt }) } : photos.fills[el.id];
      if (fill) kept.push([el.id, { ...fill }]);
    }
    if (own.kind === "photoFrame") delete own.paint;
    // Without its photo a text is in its colour again.
    if (own.kind === "text" && kept.at(-1)?.[0] !== el.id) return plainText(own);
    if (el.kind !== "photo") return own as Element;
    const frame: PhotoFrameElement = {
      kind: "photoFrame",
      id: el.id,
      box: { ...el.box },
      shape: el.cornerRadius ? "rounded" : "rect",
      ...(el.cornerRadius ? { cornerRadius: el.cornerRadius } : {}),
      ...(el.border ? { border: { ...el.border } } : {}),
      ...(el.shadow ? { shadow: { ...el.shadow } } : {}),
      ...(el.opacity !== undefined ? { opacity: el.opacity } : {}),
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

/**
 * The name, or if a template has it already, the name with a number. A number at
 * the end is only counted up when it was added that way: "Walk 2" beside "Walk"
 * gives "Walk 3", but "Trip 2025" gives "Trip 2025 2".
 */
export function freeName(name: string, taken: Iterable<string>): string {
  const names = new Set(taken);
  const base = name.trim() || "My template";
  if (!names.has(base)) return base;
  const numbered = /^(.*\S) (\d{1,6})$/.exec(base);
  const [stem, from] = numbered && names.has(numbered[1]) ? [numbered[1], Number(numbered[2]) + 1] : [base, 2];
  let n = from;
  while (names.has(`${stem} ${n}`)) n++;
  return `${stem} ${n}`;
}

/** Photos to tick when saving over `old`: what it kept, and what now stands where it kept one. */
export function startTicked(old: Template, doc: Template, fills: Record<string, PhotoFill>): string[] {
  const kept = new Set(Object.values(old.kept ?? {}).map((f) => f.blobId));
  return doc.elements.flatMap((el) => {
    const blobId = photoIn(el, fills);
    return blobId && (old.kept?.[el.id] || kept.has(blobId)) ? [el.id] : [];
  });
}

/** How many photos `old` keeps that saving over it, with these ticks, would leave out. */
export function droppedPhotos(old: Template, doc: Template, fills: Record<string, PhotoFill>, keep: ReadonlySet<string>): number {
  const ticked = new Map(doc.elements.flatMap((el) => {
    const blobId = keep.has(el.id) ? photoIn(el, fills) : undefined;
    return blobId ? [[el.id, blobId] as const] : [];
  }));
  const taken = new Set(ticked.values());
  const lost = Object.entries(old.kept ?? {}).filter(([id, f]) => !ticked.has(id) && !taken.has(f.blobId));
  return new Set(lost.map(([, f]) => f.blobId)).size;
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
  return withPhotosThereAre(migrateTemplate(template));
}

/** A kept photo that is gone leaves its frame empty, rather than loading for ever. */
async function withPhotosThereAre(t: Template): Promise<Template> {
  if (!t.kept) return t;
  const { kept, ...rest } = t;
  const there = new Set(await db.photos.where(":id").anyOf(Object.values(kept).map((f) => f.blobId)).primaryKeys());
  const found = Object.entries(kept).filter(([, f]) => there.has(f.blobId));
  return { ...rest, ...(found.length && { kept: Object.fromEntries(found) }) };
}
