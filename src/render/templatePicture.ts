/** A picture of a whole template with your own photos in it, for the sheets and the Yours cards. */
import { transfer } from "comlink";
import { canvasSize, slideHeight } from "../model/geometry";
import type { PhotoFill, Template } from "../model/types";
import { lookOfId, photoIdOf } from "../photos/looks";
import { imageWorker } from "../photos/imageWorker";
import type { PictureStyle } from "../canvas/PhotoSource";
import { db } from "../storage/db";
import { imageIdOf, renderRegion, type SlideImages } from "./renderSlide";

/** Plenty for a picture a few hundred pixels tall. */
const EDGE = 768;

export type PhotoOf = (blobId: string) => Promise<Blob | undefined>;

export const storedPhoto: PhotoOf = async (blobId) => (await db.photos.get(blobId))?.preview;

async function small(blob: Blob): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob);
  const s = EDGE / Math.max(full.width, full.height);
  if (s >= 1) return full;
  try {
    return await createImageBitmap(full, { resizeWidth: Math.round(full.width * s), resizeHeight: Math.round(full.height * s), resizeQuality: "high" });
  } finally {
    full.close();
  }
}

/** Small copies of the photos a picture shows, in their looks. One that can't be had is left out. */
export async function pictureImages(doc: Template, fills: Record<string, PhotoFill>, photoOf: PhotoOf): Promise<SlideImages> {
  const images: SlideImages = new Map();
  for (const id of new Set(doc.elements.flatMap((el) => imageIdOf(el, fills) ?? []))) {
    try {
      const blob = await photoOf(photoIdOf(id));
      if (!blob) continue;
      const photo = await small(blob);
      const look = lookOfId(id);
      images.set(id, look ? await imageWorker().look(transfer(photo, [photo]), look) : photo);
    } catch (err) {
      console.warn(`No photo ${id} for the picture`, err);
    }
  }
  return images;
}

export const closeImages = (images: SlideImages) => images.forEach((image) => (image as ImageBitmap).close());

/** The whole carousel on one canvas, `heightPx` tall. */
export function drawPicture(
  doc: Template, fills: Record<string, PhotoFill>, images: SlideImages, heightPx: number, style: PictureStyle = { grey: true },
): Promise<HTMLCanvasElement> {
  return renderRegion({ doc, fills, images, x0: 0, widthRpx: canvasSize(doc).width, pxPerRpx: heightPx / slideHeight(doc.aspect), ...style });
}
