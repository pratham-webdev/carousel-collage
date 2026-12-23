import { fontFamilyStack, konvaFontStyle } from "../canvas/fonts";
import { DEFAULT_LINE_HEIGHT, wrappedLines } from "../canvas/textLayout";
import type { TextElement } from "../model/types";
import type { InkLine } from "./edgeCheck";

/**
 * Where each word's letters are painted inside a text box, placed the way
 * Konva's Text draws it (canvas/ElementNode.tsx). Load the fonts first.
 */
export function textInk(el: TextElement): InkLine[] {
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = `${konvaFontStyle(el.font)} ${el.size}px ${fontFamilyStack(el.font)}`;
  const spacing = el.letterSpacing ?? 0;
  // Spaced text is drawn a letter at a time, so without kerning.
  ctx.fontKerning = spacing ? "none" : "auto";
  const advance = (s: string) =>
    spacing ? [...s].reduce((x, c) => x + ctx.measureText(c).width + spacing, 0) : ctx.measureText(s).width;
  const lineHeight = el.size * (el.lineHeight ?? DEFAULT_LINE_HEIGHT);
  const m = ctx.measureText("M");
  const baseline = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + lineHeight / 2;

  return wrappedLines(el).map((line, i) => {
    const free = el.box.w - line.width;
    const left = el.align === "center" ? free / 2 : el.align === "right" ? free : 0;
    const y = baseline + i * lineHeight;
    let before = "";
    const words = line.text.split(" ").map((text) => {
      const x = left + advance(before);
      before += `${text} `;
      const letters = [...text];
      const ink = ctx.measureText(text);
      // The first and last letters decide how far the paint reaches sideways.
      const first = ctx.measureText(spacing ? (letters[0] ?? "") : text);
      const last = ctx.measureText(spacing ? (letters[letters.length - 1] ?? "") : text);
      const lastAt = spacing ? x + advance(letters.slice(0, -1).join("")) : x;
      return {
        text,
        minX: x - first.actualBoundingBoxLeft,
        maxX: lastAt + last.actualBoundingBoxRight,
        minY: y - ink.actualBoundingBoxAscent,
        maxY: y + ink.actualBoundingBoxDescent,
      };
    });
    return { text: line.text, words };
  });
}
