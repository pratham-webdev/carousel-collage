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

/** Zoom is a multiplier on the fitted view: 1 fits the slide. 3× shows about as much detail as the largest export. */
export const MAX_ZOOM = 3;

/** Where the stage sits: its position in screen px, and screen px per rpx. */
export type View = { x: number; y: number; scale: number };
/** The space the canvas is shown in: the stage, minus what the top bar and the tray cover. */
export type Frame = { width: number; height: number; insetTop: number; insetBottom: number };
type Size = { width: number; height: number };

const bandHeight = (f: Frame) => Math.max(120, f.height - f.insetTop - f.insetBottom);

/** The middle of the visible canvas, in screen px. */
export function frameCentre(f: Frame): { x: number; y: number } {
  return { x: f.width / 2, y: f.insetTop + bandHeight(f) / 2 };
}

/** Keep the canvas on screen. Up and down, it is centred until it is taller than the space it has. */
export function clampView(view: View, f: Frame, canvas: Size): View {
  const band = bandHeight(f);
  const h = canvas.height * view.scale;
  const top = f.insetTop + VIEW_MARGIN.top;
  const lowest = f.insetTop + band - VIEW_MARGIN.bottom - h;
  return {
    scale: view.scale,
    x: clampStageX(view.x, f.width, canvas.width * view.scale),
    y: lowest >= top ? f.insetTop + stageY(band, h) : clamp(view.y, lowest, top),
  };
}

/** Change the scale and keep the canvas point that was at `from` under `to` (screen px). */
export function zoomAround(view: View, scale: number, from: { x: number; y: number }, to = from): View {
  const k = scale / view.scale;
  return { scale, x: to.x - (from.x - view.x) * k, y: to.y - (from.y - view.y) * k };
}

/** The canvas point (rpx) in the middle of the visible area, and the view that puts a point there. */
export function viewCentre(view: View, f: Frame): { x: number; y: number } {
  const c = frameCentre(f);
  return { x: (c.x - view.x) / view.scale, y: (c.y - view.y) / view.scale };
}
export function viewAt(point: { x: number; y: number }, scale: number, f: Frame): View {
  const c = frameCentre(f);
  return { scale, x: c.x - point.x * scale, y: c.y - point.y * scale };
}

/** The smallest move that brings min..max inside lo..hi. Something longer than the space fills it instead. */
export function nudge(min: number, max: number, lo: number, hi: number): number {
  const a = lo - min;
  const b = hi - max;
  return clamp(0, Math.min(a, b), Math.max(a, b));
}

/** A drop in height bigger than this while a text field is in use is the phone keyboard. */
const KEYBOARD_MIN_PX = 120;
export type Screen = { width: number; height: number; keyboard: boolean };
/** The screen as it is without the phone keyboard, so opening and closing the keyboard doesn't refit the canvas. */
export function withoutKeyboard(prev: Screen, width: number, height: number, typing: boolean): Screen {
  if (width === prev.width && prev.height - height > KEYBOARD_MIN_PX && (typing || prev.keyboard)) {
    return prev.keyboard ? prev : { ...prev, keyboard: true };
  }
  return width === prev.width && height === prev.height && !prev.keyboard ? prev : { width, height, keyboard: false };
}

/** How far to zoom in for one element: big enough to work on, with its surroundings still in view. */
export function zoomForBox(w: number, h: number, fit: number, f: Frame): number {
  const z = Math.min((f.width * 0.6) / (w * fit), (bandHeight(f) * 0.5) / (h * fit));
  return clamp(z, 1.5, MAX_ZOOM);
}
