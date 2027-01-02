/** Copy style: the look of one item on another, as far as both have such a thing. */
import { isYours, showsPhoto } from "./shapes";
import type { Border, Element, PhotoFill, ProjectMode, Shadow } from "./types";

const isLine = (el: Element) => el.kind === "shape" && el.shape === "line";

/** Its colour: the letters of a text, the fill of a shape, a line itself. */
const colourOf = (el: Element) => (el.kind === "text" ? el.color : el.kind === "shape" ? (isLine(el) ? el.stroke?.color : el.fill) : undefined);

/** Whether an item has sides that can take a border and a shadow. */
const hasSides = (el: Element) => el.kind === "photo" || el.kind === "photoFrame" || (el.kind === "shape" && !isLine(el));
const borderOf = (el: Element): Border | undefined => (el.kind === "shape" ? el.stroke : el.kind === "photo" || el.kind === "photoFrame" ? el.border : undefined);
const shadowOf = (el: Element): Shadow | undefined => (el.kind === "text" || el.kind === "sticker" ? undefined : el.shadow);

/** Its corner radius, 0 for square ones; undefined for an outline without corners. */
function cornersOf(el: Element): number | undefined {
  if (el.kind === "photo") return el.cornerRadius ?? 0;
  if (el.kind === "shape") return el.shape === "rect" ? (el.cornerRadius ?? 0) : undefined;
  if (el.kind !== "photoFrame") return undefined;
  return el.shape === "rounded" ? (el.cornerRadius ?? 24) : el.shape === "rect" ? 0 : undefined;
}

/**
 * What to change on `to` so that it looks like `from`: colour, font, size and
 * spacing, film, border, shadow, corners and opacity. Never the words, the
 * photo, the place or the size of the box. Text is to be measured again after.
 */
export function styleFor(from: Element, to: Element, fills: Record<string, PhotoFill>, mode: ProjectMode): Partial<Element> {
  const out: Record<string, unknown> = {};
  // A template's own frames and shapes keep their form, as they do everywhere else.
  const open = isYours(to, mode);
  if (open || to.kind === "text") out.opacity = from.opacity;
  const colour = colourOf(from);
  if (colour && to.kind === "text") out.color = colour;
  if (colour && to.kind === "shape" && open) Object.assign(out, isLine(to) ? { stroke: { width: to.stroke?.width ?? 6, color: colour } } : { fill: colour });
  if (from.kind === "text" && to.kind === "text") {
    Object.assign(out, { font: { ...from.font }, size: from.size, letterSpacing: from.letterSpacing, lineHeight: from.lineHeight });
  }
  if (showsPhoto(from, fills) && showsPhoto(to, fills)) {
    out.look = from.look;
    if (from.kind !== "text" && to.kind !== "text") out.stamp = from.stamp;
  }
  if (open && hasSides(from) && hasSides(to)) {
    const border = borderOf(from);
    out[to.kind === "shape" ? "stroke" : "border"] = border && { ...border };
    const shadow = shadowOf(from);
    out.shadow = shadow && { ...shadow };
    const corners = cornersOf(from);
    if (corners !== undefined && cornersOf(to) !== undefined) {
      out.cornerRadius = corners || undefined;
      if (to.kind === "photoFrame") out.shape = corners ? "rounded" : "rect";
    }
  }
  return out as Partial<Element>;
}

/** Whether an item looks the way `style` says. */
export const wears = (el: Element, style: Partial<Element>): boolean =>
  Object.entries(style).every(([key, value]) => JSON.stringify(value) === JSON.stringify((el as Record<string, unknown>)[key]));
