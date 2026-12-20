import { SLIDE_W, clamp } from "../model/geometry";

/** Screen-pixel margins around the canvas inside the stage. */
export const VIEW_MARGIN = { top: 36, bottom: 24, side: 16 };

/**
 * Screen pixels per rpx.
 * - Fit the slide height, but never let one slide be wider than ~90% of the
 *   screen, so the next slide peeks in on a phone.
 * - If the whole canvas fits by shrinking at most 40% more (typical on desktop),
 *   show all slides at once.
 */
export function fitScale(containerW: number, containerH: number, canvasW: number, slideH: number): number {
  const availW = containerW - VIEW_MARGIN.side * 2;
  const byHeight = (containerH - VIEW_MARGIN.top - VIEW_MARGIN.bottom) / slideH;
  const byOneSlide = (availW * 0.9) / SLIDE_W;
  let scale = Math.min(byHeight, byOneSlide);
  const fitAll = availW / canvasW;
  if (fitAll < scale && fitAll >= scale * 0.6) scale = fitAll;
  return Math.max(0.05, scale);
}

/** Stage y (screen px): the canvas is centred vertically in the space below the slide numbers. */
export function stageY(containerH: number, canvasScreenH: number): number {
  const avail = containerH - VIEW_MARGIN.top - VIEW_MARGIN.bottom;
  return VIEW_MARGIN.top + Math.max(0, (avail - canvasScreenH) / 2);
}

/**
 * Clamp the stage's x position (screen px) so the canvas can't be scrolled
 * out of view. A canvas narrower than the screen is centred.
 */
export function clampStageX(x: number, containerW: number, canvasScreenW: number): number {
  const m = VIEW_MARGIN.side;
  if (canvasScreenW + m * 2 <= containerW) return (containerW - canvasScreenW) / 2;
  return clamp(x, containerW - canvasScreenW - m, m);
}

/** Visible horizontal range in rpx, with an overscan margin to avoid pop-in. */
export function visibleRange(stageX: number, containerW: number, scale: number, overscan = 0.25) {
  const x0 = -stageX / scale;
  const x1 = (containerW - stageX) / scale;
  const pad = (x1 - x0) * overscan;
  return { x0: x0 - pad, x1: x1 + pad };
}
