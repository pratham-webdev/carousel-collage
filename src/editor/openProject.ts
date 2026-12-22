import { migrateProject } from "../model/migrate";
import { newFill } from "../model/photoFit";
import type { Project } from "../model/types";
import type { ImportedPhoto } from "../photos/importPhoto";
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
    useEditorStore.getState().loadProject(migrateProject(stored));
    return true;
  });
}

/** Where a photo goes: a template frame, or a slide of the canvas (0-based). */
export type Place = { frameId: string } | { slide?: number };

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
export function placePhoto(projectId: string, photo: ImportedPhoto, place: Place = {}, batch?: PhotoBatch): Promise<string | null> {
  return inOrder(async () => {
    const frameId = "frameId" in place ? place.frameId : null;
    const slide = "slide" in place ? place.slide : undefined;
    const newElements = (doc: Project["doc"]) =>
      layoutNewPhotos(doc, [{ blobId: photo.id, width: photo.width, height: photo.height }], slide);

    const store = useEditorStore.getState();
    if (store.meta.id === projectId) {
      const added = frameId ? [] : newElements(store.doc);
      inBatch(batch, () => (frameId ? store.commitFill(frameId, newFill(photo.id)) : store.addElements(added, false)));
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
    const { doc, fills } = migrateProject(stored);
    await updateProject(
      projectId,
      frameId
        ? { fills: { ...fills, [frameId]: newFill(photo.id) } }
        : { doc: { ...doc, elements: [...doc.elements, ...newElements(doc)] } },
    );
    return null;
  });
}

/** A new project closed before its first photo was ready: that photo is its first change. */
async function keepDraft(id: string) {
  const draft = getDraft(id);
  if (draft && !(await getProject(id))) await saveProject(draft);
}
