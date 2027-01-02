import { SLIDE_W, boxBounds, canvasSize } from "../model/geometry";
import type { Bounds } from "../model/arrange";
import type { Box, Template } from "../model/types";

/** A space between two items, shown with its width: from one side to the other, at `at` on the other axis. */
export type GapMark = { axis: "x" | "y"; from: number; to: number; at: number };

export type SnapResult = {
  /** How far to move the element (rpx) to snap. 0 when nothing is close. */
  dx: number;
  dy: number;
  /** Lines to draw as guides (rpx). */
  guidesX: number[];
  guidesY: number[];
  /** Equal spaces to draw. */
  gaps: GapMark[];
};

/** All there is to snap to. It stays the same for a whole drag, so it is worked out once. */
export type SnapTargets = { xs: number[]; ys: number[]; others: Bounds[] };

/** Slide edges and centres, the canvas edges, and the other elements (PLAN.md §5.3). */
export function snapTargets(doc: Template, moving: string[]): SnapTargets {
  const { width, height } = canvasSize(doc);
  const xs: number[] = [0, width];
  const ys: number[] = [0, height / 2, height];
  for (let i = 0; i < doc.slideCount; i++) xs.push(i * SLIDE_W, i * SLIDE_W + SLIDE_W / 2);
  const others = doc.elements.filter((el) => !moving.includes(el.id)).map((el) => boxBounds(el.box));
  for (const b of others) {
    xs.push(b.minX, (b.minX + b.maxX) / 2, b.maxX);
    ys.push(b.minY, (b.minY + b.maxY) / 2, b.maxY);
  }
  return { xs, ys, others };
}

/** A box seen along one axis: where it starts and ends, and the same across it. */
type Span = { from: number; to: number; lo: number; hi: number };
const spanX = (b: Bounds): Span => ({ from: b.minX, to: b.maxX, lo: b.minY, hi: b.maxY });
const spanY = (b: Bounds): Span => ({ from: b.minY, to: b.maxY, lo: b.minX, hi: b.maxX });
const beside = (a: Span, b: Span) => a.hi > b.lo && b.hi > a.lo;
/** Smaller than this is a seam rather than a gap. */
const LEAST_GAP = 2;

type Even = { delta: number; gaps: [Span, Span][] };

/** Places that make the gaps beside `me` equal: midway between two, or as far from one as that is from the next. */
function evenGaps(me: Span, all: Span[], threshold: number): Even[] {
  const row = all.filter((s) => beside(s, me));
  const before = (s: Span) => row.filter((o) => o !== s && o.to <= s.from + (s === me ? threshold : 0) && beside(o, s)).sort((a, b) => b.to - a.to)[0];
  const after = (s: Span) => row.filter((o) => o !== s && o.from >= s.to - (s === me ? threshold : 0) && beside(o, s)).sort((a, b) => a.from - b.from)[0];
  const [left, right] = [before(me), after(me)];
  const size = me.to - me.from;
  const out: Even[] = [];
  if (left && right && right.from - left.to - size >= 2 * LEAST_GAP) {
    out.push({ delta: (left.to + right.from - size) / 2 - me.from, gaps: [[left, me], [me, right]] });
  }
  const next = left && before(left);
  if (next && left.from - next.to >= LEAST_GAP) out.push({ delta: left.to + (left.from - next.to) - me.from, gaps: [[next, left], [left, me]] });
  const last = right && after(right);
  if (last && last.from - right.to >= LEAST_GAP) out.push({ delta: right.from - (last.from - right.to) - me.to, gaps: [[me, right], [right, last]] });
  return out;
}

/** The spaces of an even row, once `me` has moved by `delta`. */
function marks(axis: GapMark["axis"], { delta, gaps }: Even, me: Span, by: number): GapMark[] {
  const now = (s: Span) => (s === me ? { from: s.from + delta, to: s.to + delta, lo: s.lo + by, hi: s.hi + by } : s);
  return gaps.map(([a, b]) => {
    const [p, q] = [now(a), now(b)];
    return { axis, from: p.to, to: q.from, at: (Math.max(p.lo, q.lo) + Math.min(p.hi, q.hi)) / 2 };
  });
}

/**
 * Snap a moving box's edges and centre to the lines there are, or to where it
 * leaves the same gap as its neighbours do, whichever is nearer.
 * `threshold` is in rpx (convert from screen pixels by dividing by the scale).
 */
export function snapBox(box: Box, { xs, ys, others }: SnapTargets, threshold: number): SnapResult {
  const b = boxBounds(box);
  const axis = (own: number[], targets: number[], me: Span, all: Span[]) => {
    let delta = 0;
    let dist = Infinity;
    for (const o of own) {
      for (const t of targets) {
        if (Math.abs(t - o) < dist) [dist, delta] = [Math.abs(t - o), t - o];
      }
    }
    const even = evenGaps(me, all, threshold);
    const nearest = even.reduce<Even | undefined>((best, e) => (!best || Math.abs(e.delta) < Math.abs(best.delta) ? e : best), undefined);
    if (nearest && Math.abs(nearest.delta) < dist - 0.5) [dist, delta] = [Math.abs(nearest.delta), nearest.delta];
    if (dist > threshold + 1e-9) return { delta: 0, guides: [], even: [] };
    return {
      delta,
      // Every line it now touches, and every gap that is now even.
      guides: delta === 0 ? [] : [...new Set(targets.filter((t) => own.some((o) => Math.abs(o + delta - t) < 0.5)))],
      even: even.filter((e) => Math.abs(e.delta - delta) < 0.5),
    };
  };
  const [meX, meY] = [spanX(b), spanY(b)];
  const x = axis([b.minX, (b.minX + b.maxX) / 2, b.maxX], xs, meX, others.map(spanX));
  const y = axis([b.minY, (b.minY + b.maxY) / 2, b.maxY], ys, meY, others.map(spanY));
  const gaps = [...x.even.flatMap((e) => marks("x", e, meX, y.delta)), ...y.even.flatMap((e) => marks("y", e, meY, x.delta))];
  const seen = new Set<string>();
  return {
    dx: x.delta,
    dy: y.delta,
    guidesX: x.guides,
    guidesY: y.guides,
    gaps: gaps.filter((g) => {
      const key = `${g.axis}${Math.round(g.from)}:${Math.round(g.to)}:${Math.round(g.at)}`;
      return !seen.has(key) && !!seen.add(key);
    }),
  };
}
