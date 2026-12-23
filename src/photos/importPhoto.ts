import { db } from "../storage/db";
import { takenAt as readTakenAt } from "./exifDate";
import { newId } from "../storage/projects";
import { imageWorker } from "./imageWorker";
import { put } from "./photoCache";

const HEIC = /\.(heic|heif)$/i;

function isHeic(file: File) {
  return file.type === "image/heic" || file.type === "image/heif" || HEIC.test(file.name);
}

/**
 * Store a picked photo: the original plus a preview and thumbnail made in the
 * worker. The decoded preview goes straight into the
 * editor cache, so the photo appears without another decode.
 * Returns the new photo's id, size and capture date.
 */
export type ImportedPhoto = { id: string; width: number; height: number; takenAt?: number };

export async function importPhoto(file: File): Promise<ImportedPhoto> {
  performance.mark("photo:import-start");
  let source: Blob = file;
  let processed;
  try {
    processed = await imageWorker().process(source);
  } catch (err) {
    // Chrome can't decode HEIC; convert it only when one actually arrives (PLAN.md §6.2).
    if (!isHeic(file)) throw new Error(`Couldn't read ${file.name}: ${errorText(err)}`);
    const { default: heic2any } = await import("heic2any");
    const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.95 });
    source = Array.isArray(converted) ? converted[0] : converted;
    processed = await imageWorker().process(source);
  }

  const id = newId();
  // From the file as picked: converting a HEIC photo drops its details.
  const takenAt = await readTakenAt(file);
  await db.photos.put({
    id,
    original: source,
    preview: processed.preview,
    thumb: processed.thumb,
    width: processed.width,
    height: processed.height,
    createdAt: Date.now(),
    takenAt,
  });
  put(id, await createImageBitmap(processed.preview));
  performance.measure("photo:import", "photo:import-start");
  return { id, width: processed.width, height: processed.height, takenAt };
}

function errorText(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
