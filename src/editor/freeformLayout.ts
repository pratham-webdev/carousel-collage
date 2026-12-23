import { SLIDE_W, boxBounds, slideHeight } from "../model/geometry";
import { newFit } from "../model/photoFit";
import type { Box, PhotoElement, Template } from "../model/types";
import { uid } from "../store/editorStore";

export type NewPhoto = { blobId: string; width: number; height: number; takenAt?: number };

const FILL = 0.76; // a new photo takes up to 76% of a slide's width or height
const STEP = 48; // offset when a slide already has photos

/**
 * Place new photos "side by side across the slides at a sensible size"
 * (PLAN.md §5.3): one per slide, from `from` or the first slide with no photo,
 * centred and sized to fit, with a small offset when a slide is reused.
 */
export function layoutNewPhotos(doc: Template, photos: NewPhoto[], from?: number): PhotoElement[] {
  const slideH = slideHeight(doc.aspect);
  const perSlide = new Array<number>(doc.slideCount).fill(0);
  for (const el of doc.elements) {
    if (el.kind !== "photo" && el.kind !== "photoFrame") continue;
    const b = boxBounds(el.box);
    const s = Math.min(doc.slideCount - 1, Math.max(0, Math.floor((b.minX + b.maxX) / 2 / SLIDE_W)));
    perSlide[s]++;
  }
  let start = from ?? perSlide.findIndex((n) => n === 0);
  if (start < 0) start = 0;

  return photos.map((p, i) => {
    const slide = (start + i) % doc.slideCount;
    const n = perSlide[slide]++;
    const s = Math.min((SLIDE_W * FILL) / p.width, (slideH * FILL) / p.height);
    const w = Math.round(p.width * s);
    const h = Math.round(p.height * s);
    const box: Box = {
      x: slide * SLIDE_W + (SLIDE_W - w) / 2 + n * STEP,
      y: (slideH - h) / 2 + n * STEP,
      w,
      h,
      rotation: 0,
    };
    return { kind: "photo", id: uid(), box, blobId: p.blobId, fit: newFit(), ...(p.takenAt !== undefined && { takenAt: p.takenAt }) };
  });
}
