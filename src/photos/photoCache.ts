import { db } from "../storage/db";
import { lookOfId, photoIdOf } from "./looks";
import { imageWorker } from "./imageWorker";

/**
 * Decoded editor previews, kept in memory with a byte budget (PLAN.md §7.3).
 * Entries in use by a mounted node are never evicted; unused ones are closed
 * oldest-first once the budget is exceeded. A photo in a look is an entry of
 * its own, made from its preview.
 */

const BUDGET_BYTES = 256 * 1024 * 1024;

type Entry = {
  bitmap: ImageBitmap | null;
  promise: Promise<ImageBitmap> | null;
  error: unknown;
  users: number;
  bytes: number;
};

const entries = new Map<string, Entry>(); // insertion order = least recently used first
const listeners = new Set<() => void>();
let totalBytes = 0;

function entry(id: string): Entry {
  let e = entries.get(id);
  if (!e) {
    e = { bitmap: null, promise: null, error: null, users: 0, bytes: 0 };
    entries.set(id, e);
  } else {
    // Touch: move to the most recently used end.
    entries.delete(id);
    entries.set(id, e);
  }
  return e;
}

function notify() {
  for (const l of listeners) l();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The decoded preview if it's ready; starts loading it otherwise. */
export function getPreview(id: string): ImageBitmap | null {
  const e = entries.get(id);
  if (e?.bitmap) return e.bitmap;
  if (!e?.promise && !e?.error) void loadPreview(id).catch(() => {});
  return null;
}

export function loadPreview(id: string): Promise<ImageBitmap> {
  const e = entry(id);
  if (e.bitmap) return Promise.resolve(e.bitmap);
  if (e.promise) return e.promise;
  e.error = null;
  e.promise = (async () => {
    const photo = await db.photos.get(photoIdOf(id));
    if (!photo) throw new Error(`Photo ${id} is missing`);
    // The file, not the decoded photo: copying that to the worker would hold up the screen.
    const look = lookOfId(id);
    if (look) return imageWorker().look(photo.preview, look);
    return createImageBitmap(photo.preview);
  })().then(
    (bitmap) => {
      put(id, bitmap);
      return bitmap;
    },
    (err) => {
      const cur = entries.get(id);
      if (cur) {
        cur.promise = null;
        cur.error = err;
      }
      notify();
      throw err;
    },
  );
  return e.promise;
}

/** Whether making this image failed. */
export const hasFailed = (id: string) => !!entries.get(id)?.error;

/** Add an already-decoded preview (e.g. straight after import). */
export function put(id: string, bitmap: ImageBitmap) {
  const e = entry(id);
  if (e.bitmap && e.bitmap !== bitmap) {
    totalBytes -= e.bytes;
    e.bitmap.close();
  }
  e.bitmap = bitmap;
  e.promise = null;
  e.error = null;
  e.bytes = bitmap.width * bitmap.height * 4;
  totalBytes += e.bytes;
  evict();
  notify();
}

export function retain(id: string) {
  entry(id).users++;
}

export function release(id: string) {
  const e = entries.get(id);
  if (!e) return;
  e.users = Math.max(0, e.users - 1);
  evict();
}

function evict() {
  if (totalBytes <= BUDGET_BYTES) return;
  for (const [id, e] of entries) {
    if (totalBytes <= BUDGET_BYTES) break;
    if (e.users > 0 || !e.bitmap) continue;
    e.bitmap.close();
    totalBytes -= e.bytes;
    entries.delete(id);
  }
}

export function cacheStats() {
  return { entries: entries.size, megabytes: Math.round(totalBytes / 1048576) };
}
