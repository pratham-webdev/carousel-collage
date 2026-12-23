import type { Aspect, Box, Element, Template } from "./types";

/** Every slide is this many rpx wide. */
export const SLIDE_W = 1080;
export const MIN_SLIDES = 1;
export const MAX_SLIDES = 20;

const SLIDE_H: Record<Aspect, number> = {
  "4:5": 1350,
  "3:4": 1440,
  "1:1": 1080,
  "9:16": 1920,
};

export function slideHeight(aspect: Aspect): number {
  return SLIDE_H[aspect];
}

export function canvasSize(doc: Pick<Template, "slideCount" | "aspect">) {
  return { width: doc.slideCount * SLIDE_W, height: slideHeight(doc.aspect) };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Axis-aligned bounds of a box after rotation around its centre. */
export function boxBounds(box: Box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const t = (box.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(t));
  const sin = Math.abs(Math.sin(t));
  const hw = (box.w * cos + box.h * sin) / 2;
  const hh = (box.w * sin + box.h * cos) / 2;
  return { minX: cx - hw, maxX: cx + hw, minY: cy - hh, maxY: cy + hh };
}

/** Whether a canvas point is in the box, turned as it is, or within the margins beside and above it. */
export function inBox(box: Box, p: { x: number; y: number }, mx = 0, my = 0) {
  const t = (-box.rotation * Math.PI) / 180;
  const dx = p.x - box.x - box.w / 2;
  const dy = p.y - box.y - box.h / 2;
  return (
    Math.abs(dx * Math.cos(t) - dy * Math.sin(t)) <= box.w / 2 + mx && Math.abs(dx * Math.sin(t) + dy * Math.cos(t)) <= box.h / 2 + my
  );
}

/** The box moved as little as it takes to have its middle on the canvas, so it can't be lost off it. */
export function keepOnCanvas(box: Box, doc: Pick<Template, "slideCount" | "aspect">): Box {
  const { width, height } = canvasSize(doc);
  const x = clamp(box.x + box.w / 2, 0, width) - box.w / 2;
  const y = clamp(box.y + box.h / 2, 0, height) - box.h / 2;
  return x === box.x && y === box.y ? box : { ...box, x, y };
}

/** Elements that would extend past a canvas of the given width (rpx). */
export function elementsOutside(elements: Element[], width: number): Element[] {
  return elements.filter((el) => boxBounds(el.box).maxX > width + 0.5);
}

/** Do two boxes share some area, going by their bounds? */
export function boxesOverlap(a: Box, b: Box): boolean {
  const p = boxBounds(a);
  const q = boxBounds(b);
  return p.maxX > q.minX && q.maxX > p.minX && p.maxY > q.minY && q.maxY > p.minY;
}

/** Does [minX, maxX] overlap the visible range [x0, x1]? */
export function overlapsRange(minX: number, maxX: number, x0: number, x1: number): boolean {
  return maxX >= x0 && minX <= x1;
}

/** The same angle between -180 and 180 degrees. */
export function normalizeAngle(a: number) {
  const r = ((a % 360) + 360) % 360;
  return r > 180 ? r - 360 : r;
}
