/**
 * Groups: items that are selected, moved and copied as one. A group is only a
 * shared `group` id on its items, one level deep, and its items always sit next
 * to each other in drawing order, so that it can move in front of things whole.
 */
import { boxesOverlap } from "./geometry";
import type { Element } from "./types";

export const membersOf = (elements: Element[], group: string): string[] => elements.filter((e) => e.group === group).map((e) => e.id);

/** These items, and everything they are grouped with. */
export function withGroups(elements: Element[], ids: readonly string[]): string[] {
  const groups = new Set(elements.flatMap((e) => (e.group && ids.includes(e.id) ? [e.group] : [])));
  if (groups.size === 0) return [...new Set(ids)];
  return [...new Set(ids.flatMap((id) => {
    const group = elements.find((e) => e.id === id)?.group;
    return group ? membersOf(elements, group) : [id];
  }))];
}

/** The group these are, if they are all of one and nothing else. */
export function wholeGroup(elements: Element[], ids: readonly string[]): string | null {
  const group = elements.find((e) => e.id === ids[0])?.group;
  return group && ids.length === membersOf(elements, group).length && elements.every((e) => (e.group === group) === ids.includes(e.id)) ? group : null;
}

/** Add an item to those picked, or take it out; its group goes along. */
export function togglePicked(elements: Element[], picked: readonly string[], id: string): string[] {
  const all = withGroups(elements, [id]);
  return picked.includes(id) ? picked.filter((p) => !all.includes(p)) : [...picked, ...all];
}

export function ungrouped<T extends Element>(el: T): T {
  if (!el.group) return el;
  const { group: _, ...rest } = el;
  return rest as unknown as T;
}

/** A group of one is no group. */
export function tidyGroups(elements: Element[]): Element[] {
  const size = new Map<string, number>();
  for (const { group } of elements) if (group) size.set(group, (size.get(group) ?? 0) + 1);
  return [...size.values()].every((n) => n > 1) ? elements : elements.map((e) => (e.group && size.get(e.group)! < 2 ? ungrouped(e) : e));
}

/** Put these together as `group`, in the order they are drawn, where the front one is. */
export function groupItems(elements: Element[], ids: readonly string[], group: string): Element[] {
  const mine = elements.filter((e) => ids.includes(e.id));
  if (mine.length < 2) return elements;
  const front = mine[mine.length - 1];
  return tidyGroups(elements.flatMap((e) => (e === front ? mine.map((m) => ({ ...m, group })) : mine.includes(e) ? [] : [e])));
}

/** Put these items in front of the item at `at`, or behind it. Nothing else changes places. */
export function moveBlock(elements: Element[], ids: readonly string[], anchor: string, side: "front" | "behind"): Element[] {
  const mine = elements.filter((e) => ids.includes(e.id));
  const rest = elements.filter((e) => !ids.includes(e.id));
  const at = rest.findIndex((e) => e.id === anchor);
  if (!mine.length || at < 0) return elements;
  rest.splice(side === "front" ? at + 1 : at, 0, ...mine);
  return rest.every((e, i) => e === elements[i]) ? elements : rest;
}

/**
 * The item to pass so that these get in front of, or behind, the next thing they
 * overlap: null when there is none. A group is passed whole, and an item of one
 * only ever passes the others in it.
 */
export function nextPast(elements: Element[], ids: readonly string[], dir: "up" | "down"): string | null {
  const places = elements.flatMap((e, i) => (ids.includes(e.id) ? [i] : []));
  if (!places.length) return null;
  const mine = places.map((i) => elements[i]);
  const inside = mine.length === 1 ? mine[0].group : undefined;
  const step = dir === "up" ? 1 : -1;
  for (let j = (dir === "up" ? places[places.length - 1] : places[0]) + step; elements[j]; j += step) {
    const other = elements[j];
    if (inside && other.group !== inside) return null;
    if (!mine.some((m) => boxesOverlap(m.box, other.box))) continue;
    if (!other.group || inside) return other.id;
    const all = membersOf(elements, other.group);
    return dir === "up" ? all[all.length - 1] : all[0];
  }
  return null;
}
