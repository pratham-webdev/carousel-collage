import { fontFamilyStack, konvaFontStyle } from "../canvas/fonts";
import { DEFAULT_LINE_HEIGHT, wrappedLines } from "../canvas/textLayout";
import type { TextElement } from "../model/types";
import type { InkLine } from "./edgeCheck";

// Konva spaces letters by these (its stringToArray), so an emoji family counts as one.
const graphemes = (s: string) => Array.from(new Intl.Segmenter().segment(s), (g) => g.segment);

const RTL = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\u200F\u202B\u202E\u2067]/u;
/** Only right-to-left letters and spaces: the words simply run the other way. */
const allRtl = (line: string) => [...line].every((c) => c === " " || /\p{M}/u.test(c) || (/\p{L}/u.test(c) && RTL.test(c)));

/**
 * Where each word's letters are painted inside a text box, placed the way
 * Konva's Text draws it (canvas/ElementNode.tsx). Load the fonts first.
 */
export function textInk(el: TextElement): InkLine[] {
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = `${konvaFontStyle(el.font)} ${el.size}px ${fontFamilyStack(el.font)}`;
  ctx.direction = "ltr"; // as the slide's canvas draws
  ctx.textAlign = "left";
  const spacing = el.letterSpacing ?? 0;
  // Spaced text is drawn a letter at a time, so without kerning.
  ctx.fontKerning = spacing ? "none" : "auto";
  const advance = (s: string) =>
    spacing ? graphemes(s).reduce((x, c) => x + ctx.measureText(c).width + spacing, 0) : ctx.measureText(s).width;
  const lineHeight = el.size * (el.lineHeight ?? DEFAULT_LINE_HEIGHT);
  const m = ctx.measureText("M");
  const baseline = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + lineHeight / 2;

  return wrappedLines(el).map((line, i) => {
    const free = el.box.w - line.width;
    const left = el.align === "center" ? free / 2 : el.align === "right" ? free : 0;
    const y = baseline + i * lineHeight;
    /** The paint of a piece of text drawn from x. */
    const paint = (text: string, x: number) => {
      const letters = spacing ? graphemes(text) : [text];
      const ink = ctx.measureText(text);
      // The first and last letters decide how far the paint reaches sideways.
      const first = ctx.measureText(letters[0] ?? "");
      const last = ctx.measureText(letters[letters.length - 1] ?? "");
      const lastAt = x + (letters.length > 1 ? advance(letters.slice(0, -1).join("")) : 0);
      return {
        text,
        minX: x - first.actualBoundingBoxLeft,
        maxX: lastAt + last.actualBoundingBoxRight,
        minY: y - ink.actualBoundingBoxAscent,
        maxY: y + ink.actualBoundingBoxDescent,
      };
    };
    // Spaced text is placed left to right letter by letter, whatever the script.
    // Unspaced, the browser draws the line in one go and reorders right-to-left runs.
    const reordered = !spacing && RTL.test(line.text);
    if (reordered && !allRtl(line.text)) return { text: line.text, words: [paint(line.text, left)], whole: true };
    const end = left + ctx.measureText(line.text).width;
    let before = "";
    const words = line.text.split(" ").map((text) => {
      const x = reordered ? end - advance(before + text) : left + advance(before);
      before += `${text} `;
      return paint(text, x);
    });
    return { text: line.text, words };
  });
}
