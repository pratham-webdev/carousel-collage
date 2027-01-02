import { slug } from "../lib/slug";
import { transfer } from "comlink";
import { ensureFonts, fontsIn } from "../fonts/loadFonts";
import { SLIDE_W } from "../model/geometry";
import { coverScale } from "../model/photoFit";
import { photoArea } from "../model/shapes";
import type { PhotoFill, PhotoHolder, Template } from "../model/types";
import { lookOfId, photoIdOf } from "../photos/looks";
import { imageWorker } from "../photos/imageWorker";
import { db } from "../storage/db";
import {
  canvasToBlob, imageIdOf, isOnSlide, photoIdsOnSlide, releaseCanvas, renderSlide, type SlideImages,
} from "../render/renderSlide";

export type ExportOptions = {
  doc: Template;
  fills: Record<string, PhotoFill>;
  /** Which slides (0-based), in order. All of them if left out. */
  slides?: number[];
  /** Output width of one slide: 2160 (2×, default) or 1080 (1×). */
  slideWidthPx: number;
  quality?: number;
  onProgress?: (done: number, total: number) => void;
  /** Each slide as soon as it is encoded. */
  onSlide?: (slide: ExportedSlide) => void;
  signal?: AbortSignal;
};

export type ExportedSlide = { index: number; blob: Blob };

export type ExportResult = {
  slides: ExportedSlide[];
  /** Slides (0-based) with a photo that couldn't be found or read: it is a plain box there. */
  slidesMissingPhotos: number[];
  /** Font families that couldn't be loaded: their text uses a fallback. */
  missingFonts: string[];
};

/** Every slide of a document, by index. */
export const allSlides = (doc: Template) => Array.from({ length: doc.slideCount }, (_, i) => i);

/**
 * Render the chosen slides to JPEGs, one slide at a time (PLAN.md §6.1, §7.5):
 * - only photos on the current slide are decoded, at the size that slide needs,
 *   and freed once no later slide needs them;
 * - each slide's canvas is released before the next one;
 * - the browser gets a chance to paint between slides (progress, Cancel).
 * canvas.toBlob encodes off the main thread in Chrome.
 * A missing photo or font doesn't stop the export; the result says so.
 */
export async function exportSlides(opts: ExportOptions): Promise<ExportResult> {
  const { doc, fills, slides = allSlides(opts.doc), slideWidthPx, quality = 0.92, onProgress, onSlide, signal } = opts;
  const pxPerRpx = slideWidthPx / SLIDE_W;
  const out: ExportedSlide[] = [];
  const slidesMissingPhotos: number[] = [];
  performance.mark("export:start");
  onProgress?.(0, slides.length);
  const missingFonts = [...new Set((await ensureFonts(fontsIn(doc))).map((f) => f.family))];

  // Decoded photos carried over to the next slide (photos that cross a seam).
  let carried = new Map<string, ImageBitmap>();
  try {
    for (const [n, i] of slides.entries()) {
      signal?.throwIfAborted();
      const { images, missing } = await decodeForSlide(doc, fills, i, pxPerRpx, carried);
      if (missing) slidesMissingPhotos.push(i);
      const next = new Set(n + 1 < slides.length ? photoIdsOnSlide(doc, fills, slides[n + 1]) : []);
      const canvas = await renderSlide({ doc, fills, images, slide: i, slideWidthPx });
      try {
        out.push({ index: i, blob: await canvasToBlob(canvas, "image/jpeg", quality) });
        onSlide?.(out[out.length - 1]);
      } finally {
        releaseCanvas(canvas);
      }
      // Keep what the next slide needs; free the rest now.
      carried = new Map();
      for (const [id, bitmap] of images) {
        if (next.has(id)) carried.set(id, bitmap as ImageBitmap);
        else (bitmap as ImageBitmap).close();
      }
      onProgress?.(n + 1, slides.length);
      await yieldToBrowser();
    }
  } finally {
    for (const bitmap of carried.values()) bitmap.close();
  }
  performance.measure("export", "export:start");
  return { slides: out, slidesMissingPhotos, missingFonts };
}

/** What to tell the user about an export that isn't complete. Empty when it is. */
export function exportWarnings({ slidesMissingPhotos, missingFonts }: Omit<ExportResult, "slides">): string[] {
  const list = new Intl.ListFormat("en-GB", { type: "conjunction" });
  const warnings: string[] = [];
  if (slidesMissingPhotos.length > 0) {
    const one = slidesMissingPhotos.length === 1;
    const numbers = list.format(slidesMissingPhotos.map((i) => String(i + 1)));
    warnings.push(
      `Not every photo could be loaded: slide${one ? "" : "s"} ${numbers} ${one ? "has" : "have"} a plain box instead. Add the photo again, then export again.`,
    );
  }
  if (missingFonts.length > 0) {
    warnings.push(`${list.format(missingFonts)} couldn't be loaded, so that text uses another font.`);
  }
  return warnings;
}

/**
 * Decode every photo on a slide at the resolution it is drawn at. The 2048 px
 * preview is used when it is already big enough (typical at 1×); otherwise the
 * original. Photos already decoded for the previous slide are reused.
 * `missing` is true when a photo couldn't be found or decoded.
 */
async function decodeForSlide(
  doc: Template,
  fills: Record<string, PhotoFill>,
  slide: number,
  pxPerRpx: number,
  carried: Map<string, ImageBitmap>,
): Promise<{ images: SlideImages; missing: boolean }> {
  const images: SlideImages = new Map();
  let missing = false;
  const ids = photoIdsOnSlide(doc, fills, slide);
  for (const id of ids) {
    const reuse = carried.get(id);
    if (reuse) {
      images.set(id, reuse);
      continue;
    }
    const photo = await db.photos.get(photoIdOf(id));
    if (!photo) {
      missing = true;
      continue;
    }
    // Largest on-screen size this photo is drawn at, in export pixels.
    let neededScale = 0;
    for (const el of doc.elements) {
      if (imageIdOf(el, fills) !== id) continue;
      const f = el.kind === "photo" ? el.fit : fills[el.id];
      const area = photoArea(el as PhotoHolder);
      const s = coverScale(area.w, area.h, photo.width, photo.height, f.rotation) * f.zoom * pxPerRpx;
      neededScale = Math.max(neededScale, s);
    }
    const scale = Math.min(1, neededScale || 1);
    const needW = Math.max(1, Math.ceil(photo.width * scale));
    const needH = Math.max(1, Math.ceil(photo.height * scale));
    const previewLongEdge = Math.min(2048, Math.max(photo.width, photo.height));
    const previewEnough = Math.max(needW, needH) <= previewLongEdge;
    const source = previewEnough ? photo.preview : photo.original;
    const options: ImageBitmapOptions = { imageOrientation: "from-image" };
    if (scale < 1) {
      options.resizeWidth = needW;
      options.resizeHeight = needH;
      options.resizeQuality = "high";
    }
    try {
      const bitmap = await createImageBitmap(source, options);
      const look = lookOfId(id);
      images.set(id, look ? await imageWorker().look(transfer(bitmap, [bitmap]), look) : bitmap);
    } catch (err) {
      console.error(`Photo ${id} couldn't be decoded`, err);
      missing = true;
    }
  }
  return { images, missing };
}

function yieldToBrowser(): Promise<void> {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (s?.yield) return s.yield();
  return new Promise((r) => setTimeout(r, 0));
}

/** `summer-notes-2026-12-22-143507-01.jpg`: new for each `stamp`, and in slide order when sorted. */
export function slideFileName(projectName: string, stamp: string, index: number, total: number) {
  const digits = Math.max(2, String(total).length);
  return `${slug(projectName)}-${stamp}-${String(index + 1).padStart(digits, "0")}.jpg`;
}

/** Photo frames with no photo on these slides: worth a warning before export. */
export function emptyFrameCount(doc: Template, fills: Record<string, PhotoFill>, slides = allSlides(doc)) {
  return doc.elements.filter(
    (el) => el.kind === "photoFrame" && !fills[el.id] && slides.some((i) => isOnSlide(el, i)),
  ).length;
}
