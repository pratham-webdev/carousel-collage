import type { Arrow, Cell, Flow, PartId } from "./flows";

/** The canvas is split into slides, as in the editor. Sizes are React Flow units (px at 100%). */
export const SLIDE_W = 480;
export const SLIDE_H = 720;
export const PART_W = 168;
export const PART_H = 68;

const SIDE = 24;
const TOP = 134;
const ROW = 146;

export type Side = "top" | "right" | "bottom" | "left";

/** Top left corner of a part, inside its slide. */
export function cellPosition([col, row]: Cell) {
  return { x: col === 0 ? SIDE : SLIDE_W - SIDE - PART_W, y: TOP + row * ROW };
}

/** Which sides an arrow leaves and enters by: across within a row, otherwise down or up. */
export function arrowSides(a: Cell, b: Cell): [Side, Side] {
  if (a[1] === b[1]) return a[0] < b[0] ? ["right", "left"] : ["left", "right"];
  return a[1] < b[1] ? ["bottom", "top"] : ["top", "bottom"];
}

/** The sides of a part that have an arrow, so only those show a connection dot. */
export function usedSides(flow: Flow, id: PartId): Side[] {
  const sides = new Set<Side>();
  for (const arrow of flow.arrows) {
    const ends = arrowCells(flow, arrow);
    if (!ends) continue;
    const [from, to] = arrowSides(...ends);
    if (arrow.from === id) sides.add(from);
    if (arrow.to === id) sides.add(to);
  }
  return [...sides];
}

export function arrowCells(flow: Flow, arrow: Arrow): [Cell, Cell] | null {
  const a = flow.cells[arrow.from];
  const b = flow.cells[arrow.to];
  return a && b ? [a, b] : null;
}
