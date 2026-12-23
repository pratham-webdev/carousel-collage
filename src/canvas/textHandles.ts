import type { TextElement } from "../model/types";

/** A box shorter than this on screen stacks its corner handles against the side ones. */
const SHORT_PX = 64;
/** How far a round handle reaches in from the edge. */
const REACH_PX = 10;
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];

/**
 * The corner handles a text box keeps: none on a short box, and otherwise none
 * that the first or last line's letters reach. The side handles stay, so it can
 * always be resized. `lines` are the widths of the wrapped lines, rpx; `scale`
 * is screen px per rpx.
 */
export function cornerHandles(lines: number[], align: TextElement["align"], box: { w: number; h: number }, scale: number): string[] {
  if (box.h * scale < SHORT_PX) return [];
  const share = align === "left" ? 0 : align === "right" ? 1 : 0.5;
  return CORNERS.filter((corner) => {
    const width = (corner.startsWith("top") ? lines[0] : lines.at(-1)) ?? 0;
    const side = corner.endsWith("left") ? share : 1 - share;
    return width === 0 || (box.w - width) * side * scale >= REACH_PX;
  });
}
