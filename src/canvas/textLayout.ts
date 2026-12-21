import Konva from "konva";
import type { Background, TextElement } from "../model/types";
import { uid } from "../store/editorStore";
import { fontFamilyStack, konvaFontStyle } from "./fonts";

export const DEFAULT_LINE_HEIGHT = 1.15;

let probe: Konva.Text | null = null;

/**
 * Height of the wrapped text at reference size (rpx). Text wraps once, at the
 * box width in rpx, so the editor and every export size break lines the same.
 */
export function measureTextHeight(el: Pick<TextElement, "text" | "font" | "size" | "box" | "lineHeight" | "letterSpacing">): number {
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
