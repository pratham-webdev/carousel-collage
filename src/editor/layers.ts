import { SLIDE_W, boxBounds } from "../model/geometry";
import { membersOf, moveBlock, tidyGroups, ungrouped } from "../model/groups";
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

/** A line of the list: an item, or a group, whose items follow it, `inside`, while it is open. */
export type Row =
  | { kind: "item"; id: string; el: Element; inside: boolean }
  | { kind: "group"; id: string; group: string; els: Element[] };

/** The list as rows. An item's id is its row's; a group's row has its own. */
export function rowsOf(items: Element[], isOpen: (group: string) => boolean): Row[] {
  const rows: Row[] = [];
  let last: Extract<Row, { kind: "group" }> | undefined;
  for (const el of items) {
    if (el.group && last?.group !== el.group) {
      last = { kind: "group", id: `group-${el.group}`, group: el.group, els: items.filter((e) => e.group === el.group) };
      rows.push(last);
    } else if (!el.group) last = undefined;
    if (!el.group || isOpen(el.group)) rows.push({ kind: "item", id: el.id, el, inside: !!el.group });
  }
  return rows;
}

export const idsOf = (row: Row) => (row.kind === "group" ? row.els.map((e) => e.id) : [row.id]);
const groupOf = (row?: Row) => (row?.kind === "group" ? row.group : row?.el.group);

/** The rows as they are while `row` is dragged: a group's own items go with it. */
export const rowsWhile = (rows: Row[], row: Row) =>
  row.kind === "group" ? rows.filter((r) => r === row || groupOf(r) !== row.group) : rows;

/** The group an item would be in, dropped at `to`: between two of a group's items, or after its last if it is of that group. */
export function landsIn(rows: Row[], from: number, to: number): string | undefined {
  const moved = rows[from];
  if (moved?.kind !== "item") return undefined;
  const rest = rows.filter((r) => r !== moved);
  const [above, below] = [rest[to - 1], rest[to]];
  if (below?.kind === "item" && below.inside) return below.el.group;
  return above && moved.inside && groupOf(above) === moved.el.group ? moved.el.group : undefined;
}

/**
 * The elements after the row at `from` is moved to `to`, in a list that is front
 * first: just in front of the row that will be below it, or, going back, just
 * behind the row that will be above it. Nothing else changes places, on any
 * slide. Between a group's items it joins them; outside, it leaves its group.
 * `rows` are those of `rowsWhile`. The same array comes back when nothing changes.
 */
export function moveRow(elements: Element[], rows: Row[], from: number, to: number, top?: string): Element[] {
  const moved = rows[from];
  if (from === to || !moved || !rows[to]) return elements;
  const ids = idsOf(moved).flatMap((id) => (moved.kind === "group" ? membersOf(elements, moved.group) : [id]));
  const rest = rows.filter((r) => r !== moved);
  const [above, below] = [rest[to - 1], rest[to]];
  const into = landsIn(rows, from, to);
  /** The front or the back of what a row stands for: a group counts whole. */
  const end = (row: Row, side: "front" | "behind") => {
    const group = groupOf(row);
    if (!group) return row.id;
    const all = membersOf(elements, group);
    return side === "front" ? all[all.length - 1] : all[0];
  };
  const go = (anchor: string, side: "front" | "behind") => moveBlock(elements, ids, anchor, side);
  const next =
    into ? (groupOf(below) === into ? go(below.id, "front") : go(above.id, "behind"))
    // A template's list leaves out its lettering: to the front means over that too.
    : to === 0 && top && !ids.includes(top) ? go(top, "front")
    : to < from ? go(end(below, "front"), "front") : go(end(above, "behind"), "behind");
  if (moved.kind === "group" || moved.el.group === into) return next;
  // A group is locked whole, so what joins one is too.
  const locked = elements.some((e) => e.group === into && e.locked);
  const joined = (e: Element): Element => ({ ...e, group: into, ...(locked && { locked }) });
  return tidyGroups(next.map((e) => (e.id === moved.id ? (into ? joined(e) : ungrouped(e)) : e)));
}
