import { migrateProject } from "../model/migrate";
import { newFill } from "../model/photoFit";
import type { Project } from "../model/types";
import type { ImportedPhoto } from "../photos/importPhoto";
import { getProject, updateProject } from "../storage/projects";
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
    const stored = await getProject(id);
    if (!stored || signal.aborted) return false;
    useEditorStore.getState().loadProject(migrateProject(stored));
    return true;
  });
}

/** Put an imported photo in a frame of its project, or on the canvas when `frameId` is null. */
export function placePhoto(projectId: string, photo: ImportedPhoto, frameId: string | null): Promise<void> {
  return inOrder(async () => {
    const newElements = (doc: Project["doc"]) =>
      layoutNewPhotos(doc, [{ blobId: photo.id, width: photo.width, height: photo.height }]);

    const store = useEditorStore.getState();
    if (store.meta.id === projectId) {
      if (frameId) store.commitFill(frameId, newFill(photo.id));
      else store.addElements(newElements(store.doc));
      if (autosavedId === projectId) return;
      const { doc, fills } = useEditorStore.getState();
      await updateProject(projectId, { doc, fills });
      return;
    }

    const stored = await getProject(projectId);
    if (!stored) return; // deleted meanwhile
    const { doc, fills } = migrateProject(stored);
    await updateProject(
      projectId,
      frameId
        ? { fills: { ...fills, [frameId]: newFill(photo.id) } }
        : { doc: { ...doc, elements: [...doc.elements, ...newElements(doc)] } },
    );
  });
}
