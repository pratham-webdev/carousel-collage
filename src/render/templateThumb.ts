import { canvasSize, slideHeight } from "../model/geometry";
import type { Template } from "../model/types";
import { canvasToBlob, releaseCanvas, renderRegion } from "./renderSlide";

/**
 * Whole-carousel previews for the template picker (PLAN.md §7.2). Rendered one
 * at a time in idle time, only when a card asks, and kept as object URLs for
 * the session (each is a few KB).
 */
const cache = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

function idle(): Promise<void> {
  return new Promise((resolve) => {
    if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 500 });
    else setTimeout(resolve, 16);
  });
}

function cacheKey(t: Template) {
  // Saved user templates never change in place, but keep the key honest anyway.
  return `${t.id}:${JSON.stringify(t).length}`;
}

/** Object URL of a preview strip `heightPx` tall (CSS pixels × devicePixelRatio, capped at 2). */
export function templateThumbnail(t: Template, heightPx = 200): Promise<string> {
  const key = `${cacheKey(t)}:${heightPx}`;
  let p = cache.get(key);
  if (!p) {
    const run = queue.then(async () => {
      await idle();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const { width } = canvasSize(t);
      const canvas = await renderRegion({
        doc: t,
        fills: {},
        images: new Map(),
        x0: 0,
        widthRpx: width,
        pxPerRpx: (heightPx * ratio) / slideHeight(t.aspect),
      });
      try {
        return URL.createObjectURL(await canvasToBlob(canvas, "image/webp", 0.85));
      } finally {
        releaseCanvas(canvas);
      }
    });
    queue = run.catch(() => {});
    p = run;
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export function forgetTemplateThumbnail(id: string) {
  for (const [key, p] of cache) {
    if (key.startsWith(`${id}:`)) {
      cache.delete(key);
      void p.then((url) => URL.revokeObjectURL(url)).catch(() => {});
    }
  }
}
