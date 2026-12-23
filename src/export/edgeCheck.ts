import { SLIDE_W, boxBounds, normalizeAngle, slideHeight } from "../model/geometry";
import type { Box, Element, Template, TextElement } from "../model/types";

/**
 * What would look like a mistake once the canvas is cut into slides: a word cut
 * in half, text against an edge, a sliver of something on the next slide, or a
 * photo that just misses an edge. All sizes are in rpx.
 */

export type Rect = { minX: number; maxX: number; minY: number; maxY: number };
/** The painted area of each word, measured from the text box's top-left corner. */
export type InkLine = {
  text: string;
  words: (Rect & { text: string })[];
  /** The words couldn't be told apart: none of them is ever called cut. */
  whole?: boolean;
};

export type EdgeIssue = {
  rule: "cut" | "tight" | "sliver" | "near";
  id: string;
  /** Names this warning for this item where it is now: moving the item makes a new one. */
  key: string;
  /** The word or line, for text. */
  what: string;
  /** The slide edge concerned: 0 is the far left, slideCount the far right. */
  seam: number | "top" | "bottom";
  /** The slide it shows on, 0-based. For a cut word, the one left of the seam. */
  slide: number;
  /** The middle of the trouble, to show a close-up of it. */
  at: { x: number; y: number };
};

/** A word must reach this far past a seam on both sides to count as cut. */
const CUT = 4;
/** Text or a photo closer to an edge than this looks like a mistake. */
const NEAR = 16;
const SLIVER = 24;
/** Text this big is lettering to be cut on purpose. */
const DISPLAY = 300;
/** Degrees: anything turned further is meant to stick out. */
const LEVEL = 2;

/** Where a rect measured inside a box ends up on the canvas. */
function onCanvas(box: Box, r: Rect): Rect {
  const w = r.maxX - r.minX;
  const h = r.maxY - r.minY;
  const t = (box.rotation * Math.PI) / 180;
  const dx = r.minX + w / 2 - box.w / 2;
  const dy = r.minY + h / 2 - box.h / 2;
  const cx = box.x + box.w / 2 + dx * Math.cos(t) - dy * Math.sin(t);
  const cy = box.y + box.h / 2 + dx * Math.sin(t) + dy * Math.cos(t);
  return boxBounds({ x: cx - w / 2, y: cy - h / 2, w, h, rotation: box.rotation });
}

const union = (rects: Rect[]): Rect => ({
  minX: Math.min(...rects.map((r) => r.minX)),
  maxX: Math.max(...rects.map((r) => r.maxX)),
  minY: Math.min(...rects.map((r) => r.minY)),
  maxY: Math.max(...rects.map((r) => r.maxY)),
});

export function findEdges(doc: Template, inkOf: (el: TextElement) => InkLine[]): EdgeIssue[] {
  const n = doc.slideCount;
  const height = slideHeight(doc.aspect);
  const found = new Map<string, EdgeIssue>(); // one per rule, item and edge

  const add = (el: Element, rule: EdgeIssue["rule"], seam: EdgeIssue["seam"], slide: number, b: Rect, what = "") => {
    const once = `${rule}:${el.id}:${seam}`;
    if (found.has(once)) return;
    const { x, y, w, h, rotation } = el.box;
    const key = `${once}:${[x, y, w, h, rotation].map(Math.round).join(",")}${what && `:${what}`}`;
    const at = {
      x: typeof seam === "number" ? seam * SLIDE_W : (b.minX + b.maxX) / 2,
      y: seam === "top" ? 0 : seam === "bottom" ? height : (b.minY + b.maxY) / 2,
    };
    found.set(once, { rule, id: el.id, key, what, seam, slide, at });
  };

  /** How far a rect stops from the slide edge at `seam`, and on which slide; null if it lies across it. */
  const gap = (b: Rect, seam: number, spare: number) => {
    const x = seam * SLIDE_W;
    const inner = seam > 0 && seam < n;
    // Off the far left or right counts as too close: that part is simply gone.
    if (!inner) return { d: seam === 0 ? b.minX : x - b.maxX, slide: seam === 0 ? 0 : n - 1 };
    if (b.maxX <= x + spare) return { d: x - b.maxX, slide: seam - 1 };
    if (b.minX >= x - spare) return { d: b.minX - x, slide: seam };
    return null;
  };
  const offCanvas = (b: Rect) => b.maxX <= 0 || b.minX >= n * SLIDE_W || b.maxY <= 0 || b.minY >= height;
  const slideAt = (x: number) => Math.min(n - 1, Math.max(0, Math.floor(x / SLIDE_W)));

  for (const el of doc.elements) {
    if (el.kind === "text") {
      if (el.size >= DISPLAY) continue;
      for (const line of inkOf(el)) {
        const words = line.words.filter((w) => w.text);
        if (words.length === 0) continue;
        const b = onCanvas(el.box, union(words));
        if (offCanvas(b)) continue;
        for (const word of line.whole ? [] : words) {
          const at = onCanvas(el.box, word);
          for (let seam = 1; seam < n; seam++) {
            const x = seam * SLIDE_W;
            if (at.minX + CUT < x && x < at.maxX - CUT) add(el, "cut", seam, seam - 1, at, word.text);
          }
        }
        const what = line.text.trim();
        for (let seam = 0; seam <= n; seam++) {
          const g = gap(b, seam, CUT);
          if (g && g.d < NEAR && !found.has(`cut:${el.id}:${seam}`)) add(el, "tight", seam, g.slide, b, what);
        }
        const slide = slideAt((b.minX + b.maxX) / 2);
        if (b.minY < NEAR) add(el, "tight", "top", slide, b, what);
        if (height - b.maxY < NEAR) add(el, "tight", "bottom", slide, b, what);
      }
      continue;
    }
    if (Math.abs(normalizeAngle(el.box.rotation)) > LEVEL) continue;
    const b = boxBounds(el.box);
    if (offCanvas(b)) continue;
    const photo = el.kind === "photo" || el.kind === "photoFrame";
    for (let seam = 0; seam <= n; seam++) {
      const x = seam * SLIDE_W;
      if (seam > 0 && seam < n && b.minX < x && b.maxX > x) {
        const [left, right] = [x - b.minX, b.maxX - x];
        const over = Math.min(left, right);
        if (over >= 1 && over <= SLIVER) add(el, "sliver", seam, left < right ? seam - 1 : seam, b);
      } else if (photo) {
        const g = gap(b, seam, 0);
        if (g && g.d >= 1 && g.d < NEAR) add(el, "near", seam, g.slide, b);
      }
    }
    if (photo) {
      const slide = slideAt((b.minX + b.maxX) / 2);
      if (b.minY >= 1 && b.minY < NEAR) add(el, "near", "top", slide, b);
      if (height - b.maxY >= 1 && height - b.maxY < NEAR) add(el, "near", "bottom", slide, b);
    }
  }
  return [...found.values()].sort((a, b) => a.slide - b.slide);
}

const quoted = (s: string) => `“${s.length > 24 ? `${s.slice(0, 23).trimEnd()}…` : s}”`;
const THING: Partial<Record<Element["kind"], string>> = { photo: "photo", photoFrame: "photo", shape: "shape", sticker: "sticker" };

/** The warning in words: what is wrong, and where. */
export function describeEdge(issue: EdgeIssue, doc: Template): { title: string; where: string } {
  const thing = THING[doc.elements.find((e) => e.id === issue.id)?.kind ?? "shape"] ?? "item";
  const { rule, seam, slide, what } = issue;
  const side = seam === "top" || seam === "bottom" ? seam : seam === slide ? "left" : "right";
  const where = `at the ${side} of slide ${slide + 1}`;
  const between = typeof seam === "number" ? `between slides ${seam} and ${seam + 1}` : where;
  if (rule === "cut") return { title: `${quoted(what)} is cut in half`, where: between };
  if (rule === "tight") return { title: `${quoted(what)} is very close to the edge`, where };
  if (rule === "sliver") return { title: `A sliver of a ${thing} shows on slide ${slide + 1}`, where: between };
  return { title: `A ${thing} stops just short of the edge`, where };
}
