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
  /** Someone awaits it by name, so it is made even if nothing shows it. */
  awaited?: boolean;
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
  if (!e?.promise && !e?.error) void load(id).catch(() => {});
  return null;
}

export function loadPreview(id: string): Promise<ImageBitmap> {
  const e = entry(id);
  e.awaited = true;
  return load(id);
}

/** Forget that making this failed, and try again. */
export function retryPreview(id: string) {
  const e = entries.get(id);
  if (!e?.error) return;
  e.error = null;
  notify();
}

// Looks are made one at a time, so the order can still change while they wait.
type Job = { id: string; run: () => Promise<void>; drop: () => void };
const queue: Job[] = [];
let busy = false;
let rank: (id: string) => number = () => 0;

/** How urgent a waiting image is: lowest first (how far from the screen it is). */
export function setRank(by: (id: string) => number) {
  rank = by;
}

function pump() {
  if (busy) return;
  // Drop what nothing wants any more: another look was chosen while it waited.
  for (let i = queue.length - 1; i >= 0; i--) {
    const e = entries.get(queue[i].id);
    if (!e || (!e.users && !e.awaited)) queue.splice(i, 1)[0].drop();
  }
  let next = 0;
  for (let i = 1; i < queue.length; i++) if (rank(queue[i].id) < rank(queue[next].id)) next = i;
  const [job] = queue.splice(next, 1);
  if (!job) return;
  busy = true;
  void job.run().finally(() => {
    busy = false;
    later(pump);
  });
}

/** After whatever is being drawn now has said what it shows. */
const later = (run: () => void) => setTimeout(run, 0);

function load(id: string): Promise<ImageBitmap> {
  const e = entry(id);
  if (e.bitmap) return Promise.resolve(e.bitmap);
  if (e.promise) return e.promise;
  e.error = null;
  const make = async () => {
    const photo = await db.photos.get(photoIdOf(id));
    if (!photo) throw new Error(`Photo ${id} is missing`);
    // The file, not the decoded photo: copying that to the worker would hold up the screen.
    const look = lookOfId(id);
    if (look) return imageWorker().look(photo.preview, look);
    return createImageBitmap(photo.preview);
  };
  const made = lookOfId(id)
    ? new Promise<ImageBitmap>((resolve, reject) => {
        queue.push({
          id,
          run: () => make().then(resolve, reject),
          drop: () => {
            entries.delete(id);
            reject(new Error("Not wanted any more"));
          },
        });
        later(pump);
      })
    : make();
  e.promise = made.then(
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

/** Whether this image is decoded and ready to draw. */
export const hasPreview = (id: string) => !!entries.get(id)?.bitmap;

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
  notify();
  later(evict);
}

export function retain(id: string) {
  entry(id).users++;
}

export function release(id: string) {
  const e = entries.get(id);
  if (!e) return;
  e.users = Math.max(0, e.users - 1);
  // Not now: in the same step something else may be about to use it.
  later(evict);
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
