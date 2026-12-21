import type { PhotoFill, Template } from "../model/types";
import { loadPreview } from "../photos/photoCache";
import { canvasToBlob, photoIdsOnSlide, releaseCanvas, renderSlide, type SlideImages } from "./renderSlide";

const THUMB_WIDTH = 240;

/** A small JPEG of slide 1 for the home screen, drawn from editor previews. */
export async function renderThumbnail(doc: Template, fills: Record<string, PhotoFill>): Promise<Blob> {
  const images: SlideImages = new Map();
  for (const id of photoIdsOnSlide(doc, fills, 0)) {
    try {
      images.set(id, await loadPreview(id));
    } catch {
      // A missing photo just shows as an empty frame in the thumbnail.
    }
  }
  const canvas = await renderSlide({ doc, fills, images, slide: 0, slideWidthPx: THUMB_WIDTH });
  try {
    return await canvasToBlob(canvas, "image/jpeg", 0.8);
  } finally {
    releaseCanvas(canvas);
  }
}
