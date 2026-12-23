import type { PhotoFill, Template } from "../model/types";
import { SLIDE_W, slideHeight } from "../model/geometry";
import { loadPreview, release, retain } from "../photos/photoCache";
import { canvasToBlob, photoIdsOnSlide, releaseCanvas, renderRegion, renderSlide, type SlideImages } from "./renderSlide";

/** Thumbnail height in device px: the home card is 184 CSS px tall. */
const THUMB_HEIGHT = 300;
/** The strip shows at most this many slides, so long carousels stay small. */
const MAX_SLIDES = 6;

/** Editor previews by photo id. A missing photo just shows as an empty frame. */
async function previewsFor(ids: Set<string>): Promise<SlideImages> {
  const images: SlideImages = new Map();
  for (const id of ids) {
    try {
      images.set(id, await loadPreview(id));
      retain(id); // until it has been drawn
    } catch {
      // Left out: drawn as an empty frame.
    }
  }
  return images;
}

const letGo = (images: SlideImages) => images.forEach((_, id) => release(id));

/** A small JPEG of one slide, drawn from editor previews, for choosing slides to export. */
export async function renderSlideThumbnail(doc: Template, fills: Record<string, PhotoFill>, slide: number): Promise<Blob> {
  const images = await previewsFor(new Set(photoIdsOnSlide(doc, fills, slide)));
  const canvas = await renderSlide({ doc, fills, images, slide, slideWidthPx: 240 });
  try {
    return await canvasToBlob(canvas, "image/jpeg", 0.8);
  } finally {
    releaseCanvas(canvas);
    letGo(images);
  }
}

/**
 * A JPEG strip of the first slides for the home screen, drawn from editor
 * previews, so the card shows the carousel as one continuous picture.
 */
export async function renderThumbnail(doc: Template, fills: Record<string, PhotoFill>): Promise<Blob> {
  const slides = Math.min(doc.slideCount, MAX_SLIDES);
  const ids = new Set<string>();
  for (let s = 0; s < slides; s++) for (const id of photoIdsOnSlide(doc, fills, s)) ids.add(id);
  const images = await previewsFor(ids);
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
    letGo(images);
  }
}
