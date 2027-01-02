import { migrateProject } from "../model/migrate";
import { newFill } from "../model/photoFit";
import { putPhoto } from "../model/shapes";
import type { Project, ProjectMode } from "../model/types";
import type { ImportedPhoto } from "../photos/importPhoto";
import { exifDate, wallClock } from "../photos/exifDate";
import { db, type StoredPhoto } from "../storage/db";
import { getDraft } from "../storage/drafts";
import { getProject, saveProject, updateProject } from "../storage/projects";
import { useEditorStore } from "../store/editorStore";
import { layoutNewPhotos } from "./freeformLayout";

/**
 * Opening projects and placing imported photos. An import can outlive the
 * editor it started in, so each photo goes to its own project, whether that is
 * open, closed or being reopened. Jobs run one at a time: a photo can't be saved
 * between reading a project and showing it, where it would be lost.
 */
let queue: Promise<unknown> = Promise.resolve();

function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
}

/** The project autosave is watching. Changes to any other must be saved by hand. */
let autosavedId: string | null = null;

export function setAutosavedProject(id: string | null) {
  autosavedId = id;
}

/** Load a project into the editor. False when it doesn't exist; does nothing once `signal` is aborted. */
export function openProject(id: string, signal: AbortSignal): Promise<boolean> {
  return inOrder(async () => {
    if (signal.aborted) return false;
    const stored = (await getProject(id)) ?? getDraft(id);
    if (!stored || signal.aborted) return false;
    const project = await withPhotoDates(migrateProject(stored));
    if (signal.aborted) return false;
    useEditorStore.getState().loadProject(project);
    return true;
  });
}

/** Photos placed before the date stamp have no date yet: take it from the stored photo. */
async function withPhotoDates(project: Project): Promise<Project> {
  const dates = new Map<string, number>();
  const ids = [
    ...Object.values(project.fills).flatMap((f) => (f.takenAt === undefined ? [f.blobId] : [])),
    ...project.doc.elements.flatMap((el) => (el.kind === "photo" && el.takenAt === undefined ? [el.blobId] : [])),
  ];
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const photo = await db.photos.get(id).catch(() => undefined);
      if (photo) dates.set(id, photo.takenAt ?? (await oldPhotoDate(photo)));
    }),
  );
  if (dates.size === 0) return project;
  const dated = <T extends { blobId: string; takenAt?: number }>(p: T): T =>
    p.takenAt === undefined && dates.has(p.blobId) ? { ...p, takenAt: dates.get(p.blobId) } : p;
  return {
    ...project,
    fills: Object.fromEntries(Object.entries(project.fills).map(([id, f]) => [id, dated(f)])),
    doc: { ...project.doc, elements: project.doc.elements.map((el) => (el.kind === "photo" ? dated(el) : el)) },
  };
}

/** The original file is kept, so its EXIF date can still be read; else the day it was added. */
async function oldPhotoDate(photo: StoredPhoto): Promise<number> {
  try {
    return exifDate(new Uint8Array(await photo.original.slice(0, 256 * 1024).arrayBuffer())) ?? wallClock(photo.createdAt);
  } catch {
    return wallClock(photo.createdAt);
  }
}

/** Where a photo goes: a frame, a shape or a photo to replace, or a slide of the canvas (0-based). */
export type Place = { frameId: string } | { slide?: number };

/** Where it goes, worked out once the photo is ready: what was empty when it was picked may not be by then. */
export type Chooser = (now: Pick<Project, "doc" | "fills">) => Place;

/** Photos picked together. They share one undo step, unless something else is changed in between. */
export type PhotoBatch = { step?: unknown };

const lastStep = () => useEditorStore.temporal.getState().pastStates.at(-1);

/** Run a change as part of the batch's undo step. */
function inBatch(batch: PhotoBatch | undefined, change: () => void) {
  const history = useEditorStore.temporal.getState();
  const join = !!batch?.step && batch.step === lastStep() && history.isTracking;
  if (join) history.pause();
  change();
  if (join) history.resume();
  else if (batch) batch.step = lastStep();
}

/**
 * Put an imported photo in its project. Resolves to the id of the element that
 * shows it, or null when the project isn't open.
 */
export function placePhoto(projectId: string, photo: ImportedPhoto, to: Place | Chooser = {}, batch?: PhotoBatch): Promise<string | null> {
  return inOrder(async () => {
    const choose = (now: Pick<Project, "doc" | "fills">) => {
      const place = typeof to === "function" ? to(now) : to;
      return { frameId: "frameId" in place ? place.frameId : null, slide: "slide" in place ? place.slide : undefined };
    };
    const newElements = (doc: Project["doc"], mode: ProjectMode, slide?: number) =>
      layoutNewPhotos(doc, [{ blobId: photo.id, width: photo.width, height: photo.height, takenAt: photo.takenAt }], slide, mode);
    /** What it was for was deleted or undone meanwhile: drop it, and don't keep the file. */
    const gone = async (doc: Project["doc"], frameId: string | null) => {
      if (!frameId || doc.elements.some((el) => el.id === frameId)) return false;
      await db.photos.delete(photo.id);
      return true;
    };

    const store = useEditorStore.getState();
    if (store.meta.id === projectId) {
      const { frameId, slide } = choose(store);
      if (await gone(store.doc, frameId)) return null;
      const added = frameId ? [] : newElements(store.doc, store.meta.mode, slide);
      inBatch(batch, () => (frameId ? store.putPhoto(frameId, newFill(photo.id, photo.takenAt)) : store.addElements(added, false)));
      if (autosavedId !== projectId) {
        await keepDraft(projectId);
        const { doc, fills } = useEditorStore.getState();
        await updateProject(projectId, { doc, fills });
      }
      return frameId ?? added[0].id;
    }

    await keepDraft(projectId);
    const stored = await getProject(projectId);
    if (!stored) return null; // deleted meanwhile
    const { doc, fills, mode } = migrateProject(stored);
    const { frameId, slide } = choose({ doc, fills });
    if (await gone(doc, frameId)) return null;
    const added = () => newElements(doc, mode, slide).map((el) => (mode === "template" ? { ...el, added: true } : el));
    const next = frameId ? putPhoto(doc, fills, frameId, newFill(photo.id, photo.takenAt)) : { doc: { ...doc, elements: [...doc.elements, ...added()] } };
    if (next) await updateProject(projectId, next);
    return null;
  });
}

/** A new project closed before its first photo was ready: that photo is its first change. */
async function keepDraft(id: string) {
  const draft = getDraft(id);
  if (draft && !(await getProject(id))) await saveProject(draft);
}
