import Dexie, { type Table } from "dexie";
import type { Project } from "../model/types";

/** A project as stored, with an optional small JPEG of slide 1 for the home screen. */
export type StoredProject = Project & { thumb?: Blob };

/** An imported photo: the untouched original plus smaller copies made once at import. */
export type StoredPhoto = {
  id: string;
  /** The original file, used only for export. */
  original: Blob;
  /** About 2048 px on the long edge, used in the editor. */
  preview: Blob;
  /** 256 px on the long edge, for lists. */
  thumb: Blob;
  /** Size of the original, after EXIF orientation. */
  width: number;
  height: number;
  createdAt: number;
};

class CollageDB extends Dexie {
  projects!: Table<StoredProject, string>;
  photos!: Table<StoredPhoto, string>;

  constructor() {
    super("carousel-collage");
    this.version(1).stores({
      projects: "id, updatedAt",
      photos: "id",
    });
  }
}

export const db = new CollageDB();

/** Ask the browser not to clear our data under storage pressure (PLAN.md §6.8). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
