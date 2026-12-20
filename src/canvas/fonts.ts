import type { FontRef } from "../model/types";

/**
 * CSS font settings for a FontRef. Real Google Fonts loading arrives in M5;
 * until then the browser falls back to a similar generic family.
 */
export function fontFamilyStack(font: FontRef): string {
  const serif = /serif|playfair|garamond|lora|fraunces/i.test(font.family) && !/sans/i.test(font.family);
  return `"${font.family}", ${serif ? "Georgia, serif" : "system-ui, sans-serif"}`;
}

/** Konva's fontStyle accepts e.g. "italic 700" or "400". */
export function konvaFontStyle(font: FontRef): string {
  return `${font.style === "italic" ? "italic " : ""}${font.weight}`;
}
