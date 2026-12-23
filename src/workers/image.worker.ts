/// <reference lib="webworker" />
import { expose, transfer } from "comlink";
import { filmPixels } from "../photos/film";
import { lookPixels } from "../photos/grade";
import type { PhotoLook } from "../photos/looks";

/**
 * Image work off the main thread (PLAN.md §7.3): decoding full-size photos and
 * making the smaller copies never blocks touch input.
 */

export type ProcessedImage = {
  width: number;
  height: number;
  preview: Blob;
  thumb: Blob;
};

const PREVIEW_EDGE = 2048;
const THUMB_EDGE = 256;

async function process(file: Blob): Promise<ProcessedImage> {
  // "from-image" applies the EXIF orientation, so phone photos come out upright.
  const full = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = full;
    const previewBitmap = await downscale(full, PREVIEW_EDGE);
    const preview = await encode(previewBitmap, 0.88);
    // Make the thumbnail from the preview: much cheaper than from the original.
    const thumbBitmap = await downscale(previewBitmap, THUMB_EDGE);
    const thumb = await encode(thumbBitmap, 0.8);
    if (previewBitmap !== full) previewBitmap.close();
    if (thumbBitmap !== previewBitmap) thumbBitmap.close();
    return { width, height, preview, thumb };
  } finally {
    full.close();
  }
}

async function downscale(src: ImageBitmap, maxEdge: number): Promise<ImageBitmap> {
  const s = Math.min(1, maxEdge / Math.max(src.width, src.height));
  if (s === 1) return src;
  return createImageBitmap(src, {
    resizeWidth: Math.max(1, Math.round(src.width * s)),
    resizeHeight: Math.max(1, Math.round(src.height * s)),
    resizeQuality: "high",
  });
}

async function encode(bitmap: ImageBitmap, quality: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context in worker");
  ctx.drawImage(bitmap, 0, 0);
  // WebP keeps transparency (PNG stickers) and is smaller than JPEG.
  const blob = await canvas.convertToBlob({ type: "image/webp", quality });
  canvas.width = canvas.height = 0;
  return blob;
}

/** A look, on a photo of any size, decoded or not. Returns an image of the same size. */
async function look(source: ImageBitmap | Blob, name: PhotoLook): Promise<ImageBitmap> {
  const photo = source instanceof Blob ? await createImageBitmap(source) : source;
  const { width, height } = photo;
  try {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No 2D context in worker");
    ctx.drawImage(photo, 0, 0);
    const src = ctx.getImageData(0, 0, width, height).data;
    // Shrinking and enlarging is a cheap blur. Its size follows the photo, so a
    // preview and a full-size export get the same look.
    const by = Math.max(2, (Math.max(width, height) / 1000) * 4);
    const small = new OffscreenCanvas(Math.max(1, Math.round(width / by)), Math.max(1, Math.round(height / by)));
    const smallCtx = small.getContext("2d");
    if (!smallCtx) throw new Error("No 2D context in worker");
    smallCtx.imageSmoothingQuality = "high";
    smallCtx.drawImage(photo, 0, 0, small.width, small.height);
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, width, height);
    const soft = ctx.getImageData(0, 0, width, height).data;
    canvas.width = canvas.height = 0;
    const pixels = name === "film" ? filmPixels(src, soft, width, height) : lookPixels(src, soft, width, height, name);
    const result = await createImageBitmap(new ImageData(pixels, width, height));
    return transfer(result, [result]);
  } finally {
    photo.close();
  }
}

const api = { process, look };
export type ImageWorkerApi = typeof api;
expose(api);
