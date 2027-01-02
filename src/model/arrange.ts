/**
 * Lining up, spacing and resizing several items at once. Everything goes by what
 * you see: a turned item counts as the upright box around it (model/geometry.ts).
 */
import { SLIDE_W, boxBounds, clamp, slideHeight } from "./geometry";
import type { Box, Template } from "./types";

export type Bounds = ReturnType<typeof boxBounds>;
export type Edge = "left" | "centre" | "right" | "top" | "middle" | "bottom";
export type Axis = "across" | "down";
/** `fixed` items stay where they are, and the others go by them. */
export type Item = { id: string; box: Box; fixed?: boolean };
export type Boxes = Map<string, Box>;

/** The upright box around all of them. */
export function union(boxes: Box[]): Bounds {
  const all = boxes.map(boxBounds);
  return {
    minX: Math.min(...all.map((b) => b.minX)),
    maxX: Math.max(...all.map((b) => b.maxX)),
    minY: Math.min(...all.map((b) => b.minY)),
    maxY: Math.max(...all.map((b) => b.maxY)),
  };
}

export const boundsBox = (b: Bounds): Box => ({ x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY, rotation: 0 });

const round = (v: number) => Math.round(v * 100) / 100;
const shifted = (box: Box, dx: number, dy: number): Box => ({ ...box, x: round(box.x + dx), y: round(box.y + dy) });

/** The slide the middle of a box is on. */
function slideOf(box: Box, doc: Pick<Template, "slideCount" | "aspect">): Bounds {
  const i = clamp(Math.floor((box.x + box.w / 2) / SLIDE_W), 0, doc.slideCount - 1);
  return { minX: i * SLIDE_W, maxX: (i + 1) * SLIDE_W, minY: 0, maxY: slideHeight(doc.aspect) };
}

/**
 * Line items up: to each other, or each to its own slide when given the
 * carousel. To each other, they go by the fixed ones, if there are any.
 */
export function alignBoxes(items: Item[], edge: Edge, slides?: Pick<Template, "slideCount" | "aspect">): Boxes {
  const fixed = items.filter((i) => i.fixed);
  const all = slides ? null : union((fixed.length ? fixed : items).map((i) => i.box));
  const out: Boxes = new Map();
  for (const { id, box, fixed: stays } of items) {
    if (stays) continue;
    const b = boxBounds(box);
    const to = all ?? slideOf(box, slides!);
    const dx = { left: to.minX - b.minX, centre: (to.minX + to.maxX - b.minX - b.maxX) / 2, right: to.maxX - b.maxX }[edge as "left"] ?? 0;
    const dy = { top: to.minY - b.minY, middle: (to.minY + to.maxY - b.minY - b.maxY) / 2, bottom: to.maxY - b.maxY }[edge as "top"] ?? 0;
    out.set(id, shifted(box, dx, dy));
  }
  return out;
}

const along = (b: Bounds, axis: Axis) => (axis === "across" ? { from: b.minX, to: b.maxX } : { from: b.minY, to: b.maxY });
const inOrder = (items: Item[], axis: Axis) =>
  items
    .map((item) => ({ item, ...along(boxBounds(item.box), axis) }))
    .sort((a, b) => a.from + a.to - b.from - b.to);

/** The gaps between neighbours, in order. Negative where they overlap. */
export function gaps(items: Item[], axis: Axis): number[] {
  const row = inOrder(items, axis);
  return row.slice(1).map((r, i) => r.from - row[i].to);
}

/** The way a set is laid out: whichever leaves more room between its items. */
export function mainAxis(items: Item[]): Axis {
  const mean = (g: number[]) => g.reduce((a, b) => a + b, 0) / (g.length || 1);
  return mean(gaps(items, "down")) > mean(gaps(items, "across")) ? "down" : "across";
}

/**
 * Put the same gap between all of them. Without a `gap`, the outer two stay and
 * what is between them is spread evenly. The first fixed item never moves.
 */
export function spaceBoxes(items: Item[], axis: Axis, gap?: number): Boxes {
  const row = inOrder(items, axis);
  const out: Boxes = new Map();
  if (row.length < 2) return out;
  const size = (r: (typeof row)[number]) => r.to - r.from;
  const g = gap ?? (row[row.length - 1].to - row[0].from - row.reduce((sum, r) => sum + size(r), 0)) / (row.length - 1);
  let at = row[0].from;
  const places = row.map((r) => {
    const from = at;
    at += size(r) + g;
    return from;
  });
  const anchor = row.findIndex((r) => r.item.fixed);
  const back = anchor < 0 ? 0 : row[anchor].from - places[anchor];
  row.forEach((r, i) => {
    if (r.item.fixed) return;
    const d = places[i] + back - r.from;
    out.set(r.item.id, axis === "across" ? shifted(r.item.box, d, 0) : shifted(r.item.box, 0, d));
  });
  return out;
}

/** A box made `k` times as big, with everything around it, from one point. */
export function scaleFrom(box: Box, k: number, at: { x: number; y: number }): Box {
  const [w, h] = [box.w * k, box.h * k];
  const cx = at.x + (box.x + box.w / 2 - at.x) * k;
  const cy = at.y + (box.y + box.h / 2 - at.y) * k;
  return { ...box, x: round(cx - w / 2), y: round(cy - h / 2), w: round(w), h: round(h) };
}

/** Whether a drawn box takes an item: at least half of it is inside, so a backdrop behind isn't taken too. */
export function takenBy(area: Bounds, box: Box): boolean {
  const b = boxBounds(box);
  const w = Math.min(area.maxX, b.maxX) - Math.max(area.minX, b.minX);
  const h = Math.min(area.maxY, b.maxY) - Math.max(area.minY, b.minY);
  return w > 0 && h > 0 && w * h >= ((b.maxX - b.minX) * (b.maxY - b.minY)) / 2;
}
