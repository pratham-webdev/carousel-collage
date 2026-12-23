import { SLIDE_W, boxBounds, slideHeight } from "../model/geometry";
import { newFit } from "../model/photoFit";
import type { Box, PhotoElement, ProjectMode, Template } from "../model/types";
import { uid } from "../store/editorStore";

export type NewPhoto = { blobId: string; width: number; height: number; takenAt?: number };

const FILL = 0.76; // a new photo takes up to 76% of a slide's width or height
const STEP = 48; // offset when a slide already has photos

// Extra photos in a template are smaller: they go on top of its own pieces.
const EXTRA = { w: 454, h: 0.42, step: 56, perSlide: 5 };

/**
 * Place new photos "side by side across the slides at a sensible size"
 * (PLAN.md §5.3): one per slide, from `from` or the first slide with no photo,
 * centred and sized to fit, with a small offset when a slide is reused.
 *
 * In a template they all go on slide `from`, stepped, and carry on to the next
 * slide once it has five.
 */
export function layoutNewPhotos(doc: Template, photos: NewPhoto[], from?: number, mode?: ProjectMode): PhotoElement[] {
  const extra = mode === "template";
  const slideH = slideHeight(doc.aspect);
  const perSlide = new Array<number>(doc.slideCount).fill(0);
  for (const el of doc.elements) {
    if (el.kind !== "photo" && (extra || el.kind !== "photoFrame")) continue;
    const b = boxBounds(el.box);
    const s = Math.min(doc.slideCount - 1, Math.max(0, Math.floor((b.minX + b.maxX) / 2 / SLIDE_W)));
    perSlide[s]++;
  }
  let start = from ?? perSlide.findIndex((n) => n === 0);
  if (start < 0) start = 0;

  return photos.map((p, i) => {
    let slide = (start + i) % doc.slideCount;
    if (extra) {
      // The first slide, from `from`, with room in this round of five.
      const full = (Math.floor(Math.min(...perSlide) / EXTRA.perSlide) + 1) * EXTRA.perSlide;
      slide = start;
      while (perSlide[slide] >= full) slide = (slide + 1) % doc.slideCount;
    }
    const n = perSlide[slide]++;
    const offset = extra ? (n % EXTRA.perSlide) * EXTRA.step : n * STEP;
    const s = extra
      ? Math.min(EXTRA.w / p.width, (slideH * EXTRA.h) / p.height)
      : Math.min((SLIDE_W * FILL) / p.width, (slideH * FILL) / p.height);
    const w = Math.round(p.width * s);
    const h = Math.round(p.height * s);
    const box: Box = {
      x: slide * SLIDE_W + (SLIDE_W - w) / 2 + offset,
      y: (slideH - h) / 2 + offset,
      w,
      h,
      rotation: 0,
    };
    return { kind: "photo", id: uid(), box, blobId: p.blobId, fit: newFit(), ...(p.takenAt !== undefined && { takenAt: p.takenAt }) };
  });
}
