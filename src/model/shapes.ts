/**
 * What you add to a template can be moved, and its words; its other pieces can't. And photos in
 * shapes: a shape with a photo is a photo frame of the same outline, which
 * remembers the shape's colour so that it can turn back.
 */
import { boxBounds, boxesOverlap, SLIDE_W } from "./geometry";
import { newFit } from "./photoFit";
import type { Element, PhotoFill, PhotoFrameElement, PhotoHolder, ProjectMode, ShapeElement, Template, TextElement } from "./types";

/** Whether an item is yours, rather than a template's own piece. */
export const isYours = (el: Element, mode: ProjectMode) => mode === "freeform" || !!el.added;

/** Whether an item can be moved, resized and deleted as a whole. */
export const isFree = (el: Element, mode: ProjectMode) => isYours(el, mode) && !el.locked;

/** Whether it can be dragged. A template's own words can too: once moved they are free, like what you add. */
export const isMovable = (el: Element, mode: ProjectMode) => isFree(el, mode) || (el.kind === "text" && !el.locked);

/** A flat foot and a round top, which flattens when the arch is wider than tall. */
export function archPath(w: number, h: number): string {
  const round = (v: number) => Math.round(v * 100) / 100;
  const [r, top, right, foot] = [w / 2, Math.min(w / 2, h), w, h].map(round);
  return `M0 ${foot}V${top}A${r} ${top} 0 0 1 ${right} ${top}V${foot}Z`;
}

/** A drawn outline doesn't stretch with its box: draw an arch again for the size it is now. */
export function reshape<T extends Element>(el: T): T {
  if ((el.kind !== "shape" && el.kind !== "photoFrame") || el.outline !== "arch") return el;
  const svgPath = archPath(el.box.w, el.box.h);
  return svgPath === el.svgPath ? el : { ...el, svgPath };
}

export const takesPhoto = (el: Element): el is ShapeElement =>
  el.kind === "shape" && (el.shape === "rect" || el.shape === "ellipse" || el.outline === "arch");

function frameFrom({ kind: _, shape, fill, stroke, ...rest }: ShapeElement): PhotoFrameElement {
  return {
    ...rest,
    kind: "photoFrame",
    shape: shape === "ellipse" ? "circle" : shape === "path" ? "path" : rest.cornerRadius ? "rounded" : "rect",
    ...(stroke && { border: stroke }),
    paint: fill ?? "transparent",
  };
}

/** The shape a frame was, without what only a photo has. */
function shapeFrom({ kind: _, shape, border, paint, look: _l, stamp: _s, leak: _k, ...rest }: PhotoFrameElement): ShapeElement {
  return {
    ...rest,
    kind: "shape",
    shape: shape === "circle" ? "ellipse" : shape === "path" ? "path" : "rect",
    fill: paint,
    ...(border && { stroke: border }),
  };
}

/** The photo an item shows: its own, or the one put in it. */
export const photoIn = (el: Element, fills: Record<string, PhotoFill>): string | undefined =>
  el.kind === "photo" ? el.blobId : el.kind === "photoFrame" || el.kind === "text" ? fills[el.id]?.blobId : undefined;

export const showsPhoto = (el: Element, fills: Record<string, PhotoFill>): el is PhotoHolder => photoIn(el, fills) !== undefined;

/**
 * The size a photo is fitted to, with its corner `pad` up and left of the box's.
 * Letters reach out of their box: a tail, a slant, lines set close together.
 */
export function photoArea(el: PhotoHolder): { w: number; h: number; pad: number } {
  const pad = el.kind === "text" ? Math.round(el.size * 0.25) : 0;
  return { w: el.box.w + 2 * pad, h: el.box.h + 2 * pad, pad };
}

type Placed = { doc: Template; fills: Record<string, PhotoFill> };

const swapOut = (doc: Template, el: Element): Template => ({ ...doc, elements: doc.elements.map((e) => (e.id === el.id ? el : e)) });

/**
 * Put a photo in a frame, a shape or a text, or give a photo you added another one.
 * Null when it is gone or of a kind that can't hold one.
 */
export function putPhoto(doc: Template, fills: Record<string, PhotoFill>, id: string, photo: PhotoFill): Placed | null {
  const el = doc.elements.find((e) => e.id === id);
  // Deleted or undone while the picture was being read: the photo is dropped.
  if (!el) return null;
  if (el.kind === "photo") {
    const { blobId, takenAt } = photo;
    const { takenAt: _, ...rest } = el;
    return { doc: swapOut(doc, { ...rest, blobId, fit: newFit(), ...(takenAt !== undefined && { takenAt }) }), fills };
  }
  if (el.kind === "photoFrame" || el.kind === "text") return { doc, fills: { ...fills, [id]: photo } };
  return takesPhoto(el) ? { doc: swapOut(doc, frameFrom(el)), fills: { ...fills, [id]: photo } } : null;
}

/** Take the photo out of a frame or a text. A frame that you made from a shape turns back into it. */
export function takePhoto(doc: Template, fills: Record<string, PhotoFill>, id: string, mode: ProjectMode): Placed | null {
  const el = doc.elements.find((e) => e.id === id);
  if (el?.kind !== "photoFrame" && el?.kind !== "text") return null;
  const { [id]: gone, ...rest } = fills;
  if (el.kind === "text") return gone ? { doc: swapOut(doc, plainText(el)), fills: rest } : null;
  const back = el.paint !== undefined && isYours(el, mode);
  if (!gone && !back) return null;
  return { doc: back ? swapOut(doc, shapeFrom(el)) : doc, fills: rest };
}

/** Slide by slide, then row by row, then left to right: the order photos fill frames in. */
export function readingOrder<T extends Element>(elements: T[]): T[] {
  const mid = (e: T) => e.box.y + e.box.h / 2;
  const slide = (e: T) => Math.floor((e.box.x + e.box.w / 2) / SLIDE_W);
  const sorted = [...elements].sort((a, b) => slide(a) - slide(b) || mid(a) - mid(b));
  const rows: T[][] = [];
  for (const el of sorted) {
    const row = rows.at(-1);
    // In the same row when its middle is within half a height of the row's first.
    if (row && slide(row[0]) === slide(el) && mid(el) - mid(row[0]) < Math.min(row[0].box.h, el.box.h) / 2) row.push(el);
    else rows.push([el]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.box.x - b.box.x));
}

/** A text without what only its photo had. */
export function plainText({ look: _l, leak: _k, ...rest }: TextElement): TextElement {
  return rest;
}

const emptyFrame = (el: Element, fills: Record<string, PhotoFill>) => el.kind === "photoFrame" && !el.locked && !fills[el.id];

/** Empty photo frames in reading order. */
export function emptyFrameIds({ doc, fills }: Placed): string[] {
  return readingOrder(doc.elements.filter((el) => emptyFrame(el, fills))).map((el) => el.id);
}

/**
 * Where several photos picked for one frame or shape go: that one, the empty
 * ones after it in reading order, then round from the start. Starting from a
 * shape takes in your other shapes too, but not one with something on it, which
 * is a backdrop. Only itself when it has a photo already, or is a text.
 */
export function fillOrder(doc: Template, fills: Record<string, PhotoFill>, target: string, mode: ProjectMode): string[] {
  const from = doc.elements.find((el) => el.id === target);
  const shapes = !!from && takesPhoto(from);
  if (!from || (!shapes && !emptyFrame(from, fills))) return [target];
  const bare = (el: Element, i: number) => {
    const b = boxBounds(el.box);
    const at = { x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY, rotation: 0 };
    return !doc.elements.slice(i + 1).some((over) => boxesOverlap(at, over.box));
  };
  const open = doc.elements.filter(
    (el, i) => el === from || emptyFrame(el, fills) || (shapes && takesPhoto(el) && isFree(el, mode) && bare(el, i)),
  );
  const ids = readingOrder(open).map((el) => el.id);
  const at = ids.indexOf(target);
  return [...ids.slice(at), ...ids.slice(0, at)];
}

/** The picture mark in an empty frame, as a part of its shorter side. */
export const MARK = 0.18;

/** Empty frames whose mark has a photo or a shape over it: peeping out from under one, it looks like a fault. */
export function coveredMarks(elements: Element[]): Set<string> {
  return new Set(
    elements.flatMap((el, i) => {
      if (el.kind !== "photoFrame") return [];
      const { x, y, w, h } = el.box;
      const side = Math.min(w, h) * MARK;
      const mark = { x: x + (w - side) / 2, y: y + (h - side) / 2, w: side, h: side, rotation: 0 };
      return elements.slice(i + 1).some((over) => over.kind !== "text" && boxesOverlap(mark, over.box)) ? [el.id] : [];
    }),
  );
}
