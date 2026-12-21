import { SLIDE_W, boxBounds, canvasSize } from "../model/geometry";
import type { Box, Element, Template } from "../model/types";

export type SnapResult = {
  /** How far to move the element (rpx) to snap. 0 when nothing is close. */
  dx: number;
  dy: number;
  /** Lines to draw as guides (rpx). */
  guidesX: number[];
  guidesY: number[];
};

/**
 * Snap a moving element's edges and centre to slide edges and centres, the
 * canvas edges, and other elements' edges and centres (PLAN.md §5.3).
 * `threshold` is in rpx (convert from screen pixels by dividing by the scale).
 */
export function snapBox(box: Box, doc: Template, movingId: string, threshold: number): SnapResult {
  const { width, height } = canvasSize(doc);
  const xs: number[] = [0, width];
  const ys: number[] = [0, height / 2, height];
  for (let i = 0; i < doc.slideCount; i++) {
    xs.push(i * SLIDE_W, i * SLIDE_W + SLIDE_W / 2);
  }
  for (const el of doc.elements as Element[]) {
    if (el.id === movingId) continue;
    const b = boxBounds(el.box);
    xs.push(b.minX, (b.minX + b.maxX) / 2, b.maxX);
    ys.push(b.minY, (b.minY + b.maxY) / 2, b.maxY);
  }

  const b = boxBounds(box);
  const mine = { x: [b.minX, (b.minX + b.maxX) / 2, b.maxX], y: [b.minY, (b.minY + b.maxY) / 2, b.maxY] };
  const best = (own: number[], targets: number[]) => {
    let delta = 0;
    let dist = threshold + 1e-9;
    for (const o of own) {
      for (const t of targets) {
        const d = t - o;
        if (Math.abs(d) < dist) {
          dist = Math.abs(d);
          delta = d;
        }
      }
    }
    return dist <= threshold ? delta : 0;
  };
  const dx = best(mine.x, xs);
  const dy = best(mine.y, ys);
  // Guides: every target line the snapped element now touches.
  const near = (own: number[], targets: number[], shift: number) =>
    [...new Set(targets.filter((t) => own.some((o) => Math.abs(o + shift - t) < 0.5)))];
  return {
    dx,
    dy,
    guidesX: dx !== 0 ? near(mine.x, xs, dx) : [],
    guidesY: dy !== 0 ? near(mine.y, ys, dy) : [],
  };
}
