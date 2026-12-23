import Dexie, { type Table } from "dexie";
import type { Project, Template } from "../model/types";

/** A project as stored. */
export type StoredProject = Project;

/**
 * A small JPEG of slide 1 for the home screen. Kept in its own table so that
 * saving a project is a single write (PLAN.md §7.6): a save started as the page
 * unloads must not need a read first, or it never completes.
 */
export type StoredThumb = { id: string; thumb: Blob };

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
  /** When it was taken: its EXIF date, else the file's. Absent on photos added before the date stamp. */
  takenAt?: number;
};

/** A template the user saved from a project ("Save as template"). */
export type StoredTemplate = Template & { createdAt: number };

class CollageDB extends Dexie {
  templates!: Table<StoredTemplate, string>;
  projects!: Table<StoredProject, string>;
  photos!: Table<StoredPhoto, string>;
  thumbs!: Table<StoredThumb, string>;

  constructor() {
    super("carousel-collage");
    this.version(1).stores({
      projects: "id, updatedAt",
      photos: "id",
    });
    // v2: thumbnails move out of the project records.
    this.version(2)
      .stores({ projects: "id, updatedAt", photos: "id", thumbs: "id" })
      .upgrade(async (tx) => {
        await tx.table("projects").toCollection().modify((p: Project & { thumb?: Blob }) => {
          if (p.thumb) void tx.table("thumbs").put({ id: p.id, thumb: p.thumb });
          delete p.thumb;
        });
      });
    // v3: user templates.
    this.version(3).stores({ projects: "id, updatedAt", photos: "id", thumbs: "id", templates: "id, createdAt" });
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
