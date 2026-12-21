import { findFamily } from "../fonts/loadFonts";
import type { FontRef } from "../model/types";

const FALLBACK = {
  sans: "system-ui, sans-serif",
  serif: "Georgia, serif",
  display: "Impact, system-ui, sans-serif",
  script: "cursive",
  mono: "ui-monospace, monospace",
} as const;

/** CSS font-family list for a FontRef: the real face, then a similar generic family while it loads or if it is missing. */
export function fontFamilyStack(font: FontRef): string {
  const cat = findFamily(font.family)?.category ?? (/serif/i.test(font.family) && !/sans/i.test(font.family) ? "serif" : "sans");
  return `"${font.family}", ${FALLBACK[cat]}`;
}

/** Konva's fontStyle accepts e.g. "italic 700" or "400". */
export function konvaFontStyle(font: FontRef): string {
  return `${font.style === "italic" ? "italic " : ""}${font.weight}`;
}

/** CSS `font` shorthand, used by the HTML text editor overlay. */
export function cssFont(font: FontRef, sizePx: number, lineHeight: number): string {
  return `${font.style === "italic" ? "italic " : ""}${font.weight} ${sizePx}px/${lineHeight} ${fontFamilyStack(font)}`;
}
