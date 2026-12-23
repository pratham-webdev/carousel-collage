import type { PhotoFill, PhotoFit } from "./types";

/**
 * Minimum scale at which an iw×ih image, rotated by `rotation` degrees,
 * fully covers an fw×fh frame (PLAN.md §6.3).
 */
export function coverScale(fw: number, fh: number, iw: number, ih: number, rotation: number): number {
  const t = (rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(t));
  const s = Math.abs(Math.sin(t));
  return Math.max((fw * c + fh * s) / iw, (fw * s + fh * c) / ih);
}

export const MAX_ZOOM = 8;

/**
 * Clamp a fill so the photo always covers the frame:
 * zoom stays in [1, MAX_ZOOM] and the offset keeps all four frame corners
 * inside the rotated photo. Returns the same object if nothing changed.
 */
export function clampFill<T extends PhotoFit>(fill: T, fw: number, fh: number, iw: number, ih: number): T {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, fill.zoom));
  const scale = coverScale(fw, fh, iw, ih, fill.rotation) * zoom;
  const a = (iw * scale) / 2; // half width of the scaled photo
  const b = (ih * scale) / 2; // half height

  const t = (fill.rotation * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  // Rotate a frame-space vector into photo space (by -θ).
  const toPhoto = (x: number, y: number) => ({ x: x * cos + y * sin, y: -x * sin + y * cos });
  // And back (by +θ).
  const toFrame = (x: number, y: number) => ({ x: x * cos - y * sin, y: x * sin + y * cos });

  // Corners relative to the frame centre, in photo space.
  const corners = [
    toPhoto(-fw / 2, -fh / 2),
    toPhoto(fw / 2, -fh / 2),
    toPhoto(fw / 2, fh / 2),
    toPhoto(-fw / 2, fh / 2),
  ];
  // The photo centre u (photo space) must satisfy |corner - u| ≤ (a, b) for every corner.
  const minUx = Math.max(...corners.map((p) => p.x)) - a;
  const maxUx = Math.min(...corners.map((p) => p.x)) + a;
  const minUy = Math.max(...corners.map((p) => p.y)) - b;
  const maxUy = Math.min(...corners.map((p) => p.y)) + b;

  const centre = toPhoto(fill.offsetX * fw, fill.offsetY * fh);
  const ux = clampTo(centre.x, minUx, maxUx);
  const uy = clampTo(centre.y, minUy, maxUy);
  const back = toFrame(ux, uy);
  const offsetX = noNegZero(back.x / fw);
  const offsetY = noNegZero(back.y / fh);

  if (zoom === fill.zoom && offsetX === fill.offsetX && offsetY === fill.offsetY) return fill;
  return { ...fill, zoom, offsetX, offsetY };
}

function clampTo(v: number, min: number, max: number) {
  // min > max only through float error at exactly the cover scale: centre it.
  if (min > max) return (min + max) / 2;
  return Math.min(max, Math.max(min, v));
}

function noNegZero(v: number) {
  return Object.is(v, -0) ? 0 : v;
}

/**
 * Where to draw the photo inside the frame (frame-local coordinates):
 * centre position, scale and rotation, for an image of size iw×ih.
 */
export function fillPlacement(fill: PhotoFit, fw: number, fh: number, iw: number, ih: number) {
  const scale = coverScale(fw, fh, iw, ih, fill.rotation) * fill.zoom;
  return {
    x: fw / 2 + fill.offsetX * fw,
    y: fh / 2 + fill.offsetY * fh,
    scale,
    rotation: fill.rotation,
  };
}

export function newFit(): PhotoFit {
  return { zoom: 1, offsetX: 0, offsetY: 0, rotation: 0 };
}

export function newFill(blobId: string, takenAt?: number): PhotoFill {
  return { blobId, ...(takenAt !== undefined && { takenAt }), ...newFit() };
}

/** The same photo, placed afresh. */
export const resetFill = (fill: PhotoFill): PhotoFill => newFill(fill.blobId, fill.takenAt);
