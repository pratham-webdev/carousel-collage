import Konva from "konva";
import type { Background, TextElement } from "../model/types";
import { uid } from "../store/editorStore";
import { fontFamilyStack, konvaFontStyle } from "./fonts";

export const DEFAULT_LINE_HEIGHT = 1.15;

type Measurable = Pick<TextElement, "text" | "font" | "size" | "box" | "lineHeight" | "letterSpacing">;

let probe: Konva.Text | null = null;

/**
 * Height of the wrapped text at reference size (rpx). Text wraps once, at the
 * box width in rpx, so the editor and every export size break lines the same.
 */
export function measureTextHeight(el: Measurable): number {
  probe ??= new Konva.Text({ wrap: "word" });
  probe.setAttrs({
    text: el.text || " ",
    width: el.box.w,
    fontFamily: fontFamilyStack(el.font),
    fontStyle: konvaFontStyle(el.font),
    fontSize: el.size,
    lineHeight: el.lineHeight ?? DEFAULT_LINE_HEIGHT,
    letterSpacing: el.letterSpacing ?? 0,
  });
  return Math.ceil(probe.height());
}

/** The lines Konva draws, with the width each is aligned by. */
export function wrappedLines(el: Measurable): { text: string; width: number }[] {
  measureTextHeight(el);
  return probe?.textArr ?? [];
}

/** How many lines the text wraps to at its box width. */
export function countLines(el: Measurable): number {
  return Math.max(1, wrappedLines(el).length);
}

/**
 * When a style change (spacing, size, weight, font) would wrap the text onto
 * more lines than `before` had, widen the box just enough to keep the line
 * breaks, up to `maxW` (the canvas width). The box grows from the side it is
 * aligned to (centred text grows both ways) and stays on the canvas. Height is re-measured. Never narrows the box.
 */
export function widenToKeepLines<T extends TextElement>(before: Measurable, after: T, maxW: number): T {
  const want = countLines(before);
  const w0 = after.box.w;
  let fitted = after;
  if (countLines(after) > want && w0 < maxW) {
    const at = (w: number) => ({ ...after, box: { ...after.box, w } });
    let lo = w0;
    let hi = maxW;
    if (countLines(at(hi)) <= want) {
      // Binary search the narrowest width that keeps the line count.
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (countLines(at(mid)) <= want) hi = mid;
        else lo = mid;
      }
    }
    const w = Math.ceil(hi);
    const dx = after.align === "left" ? 0 : after.align === "right" ? w - w0 : (w - w0) / 2;
    // Keep the widened box on the canvas (0..maxW) rather than spilling off an edge.
    const x = Math.min(maxW - w, Math.max(0, Math.round(after.box.x - dx)));
    fitted = { ...after, box: { ...after.box, w, x } };
  }
  return withMeasuredHeight(fitted);
}

/** The same element with box.h matching its wrapped text, keeping the top edge. */
export function withMeasuredHeight<T extends TextElement>(el: T): T {
  const h = measureTextHeight(el);
  return h === el.box.h ? el : { ...el, box: { ...el.box, h } };
}

/** Pick black or white text for a background. */
export function contrastColor(bg: Background): string {
  const c = bg.type === "solid" ? bg.color : bg.type === "gradient" ? bg.stops[0]?.color ?? "#000" : "#000";
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return lum > 140 ? "#111111" : "#ffffff";
}

export function newTextElement(centre: { x: number; y: number }, bg: Background, text = "Your text"): TextElement {
  const w = 800;
  const el: TextElement = {
    kind: "text",
    id: uid(),
    box: { x: centre.x - w / 2, y: centre.y - 60, w, h: 120, rotation: 0 },
    text,
    font: { family: "Inter", weight: 700, style: "normal" },
    size: 96,
    color: contrastColor(bg),
    align: "center",
  };
  const sized = withMeasuredHeight(el);
  return { ...sized, box: { ...sized.box, y: centre.y - sized.box.h / 2 } };
}
