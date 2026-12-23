/// <reference lib="webworker" />
import { expose, transfer } from "comlink";
import { filmPixels } from "../photos/film";
import type { PhotoLook } from "../photos/looks";
import { isTableLook, TABLE_BYTES, tablePixels, type TableLook } from "../photos/tableLook";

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

// Each look's colour table (photos/tables/NOTICE.md) is fetched the first time it is used.
const TABLES: Record<TableLook, URL> = {
  reel: new URL("../photos/tables/reel.bin", import.meta.url),
  bold: new URL("../photos/tables/bold.bin", import.meta.url),
  deep: new URL("../photos/tables/deep.bin", import.meta.url),
  faded: new URL("../photos/tables/faded.bin", import.meta.url),
  flash: new URL("../photos/tables/flash.bin", import.meta.url),
  sunburn: new URL("../photos/tables/sunburn.bin", import.meta.url),
  movie: new URL("../photos/tables/movie.bin", import.meta.url),
};
const tables = new Map<TableLook, Promise<Uint8Array>>();

function colourTable(look: TableLook): Promise<Uint8Array> {
  let table = tables.get(look);
  if (!table) {
    // A request that hangs would hold up every look after it: give up, and let a tap try again.
    table = fetch(TABLES[look], { signal: AbortSignal.timeout(20_000) }).then(async (response) => {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!response.ok || bytes.length !== TABLE_BYTES) throw new Error(`No colour table for ${look}`);
      return bytes;
    });
    tables.set(look, table);
    // Offline before it was ever kept: ask again next time.
    table.catch(() => tables.delete(look));
  }
  return table;
}

/** A look, on a photo of any size, decoded or not. Returns an image of the same size. */
async function look(source: ImageBitmap | Blob, name: PhotoLook): Promise<ImageBitmap> {
  const photo = source instanceof Blob ? await createImageBitmap(source) : source;
  const { width, height } = photo;
  try {
    const table = isTableLook(name) ? await colourTable(name) : undefined;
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
    const pixels = isTableLook(name)
      ? tablePixels(src, soft, width, height, name, table!)
      : filmPixels(src, soft, width, height);
    const result = await createImageBitmap(new ImageData(pixels, width, height));
    return transfer(result, [result]);
  } finally {
    photo.close();
  }
}

const api = { process, look };
export type ImageWorkerApi = typeof api;
expose(api);
