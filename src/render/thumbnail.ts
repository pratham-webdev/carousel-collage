import type { PhotoFill, Template } from "../model/types";
import { SLIDE_W, slideHeight } from "../model/geometry";
import { loadPreview } from "../photos/photoCache";
import { canvasToBlob, photoIdsOnSlide, releaseCanvas, renderRegion, type SlideImages } from "./renderSlide";

/** Thumbnail height in device px: the home card is 184 CSS px tall. */
const THUMB_HEIGHT = 300;
/** The strip shows at most this many slides, so long carousels stay small. */
const MAX_SLIDES = 6;

/**
 * A JPEG strip of the first slides for the home screen, drawn from editor
 * previews, so the card shows the carousel as one continuous picture.
 */
export async function renderThumbnail(doc: Template, fills: Record<string, PhotoFill>): Promise<Blob> {
  const slides = Math.min(doc.slideCount, MAX_SLIDES);
  const images: SlideImages = new Map();
  const ids = new Set<string>();
  for (let s = 0; s < slides; s++) for (const id of photoIdsOnSlide(doc, fills, s)) ids.add(id);
  for (const id of ids) {
    try {
      images.set(id, await loadPreview(id));
    } catch {
      // A missing photo just shows as an empty frame in the thumbnail.
    }
  }
  const canvas = await renderRegion({
    doc,
    fills,
    images,
    x0: 0,
    widthRpx: slides * SLIDE_W,
    pxPerRpx: THUMB_HEIGHT / slideHeight(doc.aspect),
  });
  try {
    return await canvasToBlob(canvas, "image/jpeg", 0.8);
  } finally {
    releaseCanvas(canvas);
  }
}
