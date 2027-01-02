import { SLIDE_W, boxBounds } from "../model/geometry";
import { isFree, isYours } from "../model/shapes";
import type { Element, PhotoFill, ProjectMode, Template } from "../model/types";

/** Whether this item can change its place in the order. Everything about that is decided here. */
export function canReorder(el: Element, mode: ProjectMode): boolean {
  return isFree(el, mode);
}

/** Whether the list shows it: what you can move, and a template's frames. */
export function isListed(el: Element, mode: ProjectMode): boolean {
  return isYours(el, mode) || el.kind === "photoFrame";
}

/** What is on one slide, front first. An item over a cut is on both. */
export function itemsOnSlide(doc: Pick<Template, "elements">, slide: number, mode: ProjectMode): Element[] {
  return doc.elements
    .filter((el) => {
      const { minX, maxX } = boxBounds(el.box);
      return isListed(el, mode) && maxX > slide * SLIDE_W + 0.5 && minX < (slide + 1) * SLIDE_W - 0.5;
    })
    .reverse();
}

/** What a row calls its item: text by its words. */
export function itemName(el: Element, fills: Record<string, PhotoFill>): string {
  switch (el.kind) {
    case "text":
      return el.text.replace(/\s+/g, " ").trim() || "Text";
    case "photo":
      return "Photo";
    case "photoFrame":
      return fills[el.id] ? "Photo" : "Empty frame";
    case "shape":
      if (el.outline === "arch") return "Arch";
      if (el.shape === "rect" && el.cornerRadius) return "Rounded";
      return { rect: "Rectangle", ellipse: "Oval", line: "Line", path: "Shape" }[el.shape];
    case "sticker":
      return "Sticker";
  }
}

export type Side = "front" | "behind";

/**
 * Where the row at `from` goes when it is moved to `to`, in a list that is front
 * first: just in front of the row that will be below it, or, going back, just
 * behind the row that will be above it. Null when it stays where it is.
 */
export function anchorFor(rows: Element[], from: number, to: number, top?: string): { anchorId: string; side: Side } | null {
  if (from === to || !rows[from] || !rows[to]) return null;
  // A template's list leaves out its lettering: to the front means over that too.
  if (to === 0 && top && top !== rows[from].id) return { anchorId: top, side: "front" };
  return { anchorId: rows[to].id, side: to < from ? "front" : "behind" };
}

/**
 * Move one item next to another in drawing order (back to front). Nothing else
 * changes places, on any slide. The same array comes back when nothing moves.
 */
export function reorder(elements: Element[], id: string, anchorId: string, side: Side): Element[] {
  const moved = elements.find((e) => e.id === id);
  if (!moved || id === anchorId) return elements;
  const rest = elements.filter((e) => e !== moved);
  const at = rest.findIndex((e) => e.id === anchorId);
  if (at < 0) return elements;
  rest.splice(side === "front" ? at + 1 : at, 0, moved);
  return rest.every((e, i) => e === elements[i]) ? elements : rest;
}
