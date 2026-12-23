import type { FontCategory } from "../fonts/types";

type Listed = { family: string; category: FontCategory };

/** What the font menu lists: under All, the recent fonts lead and aren't listed again. */
export function orderFonts<T extends Listed>(fonts: readonly T[], cat: FontCategory | "all", recent: string[]): T[] {
  if (cat !== "all") return fonts.filter((f) => f.category === cat);
  const first = recent.map((r) => fonts.find((f) => f.family === r)).filter((f): f is T => !!f);
  return [...first, ...fonts.filter((f) => !first.includes(f))];
}

/** Two rows of about the same length, filled left to right in the order given. */
export function twoRows<T>(items: readonly T[], width: (item: T) => number): [T[], T[]] {
  const rows: [T[], T[]] = [[], []];
  const length = [0, 0];
  for (const item of items) {
    const i = length[0] <= length[1] ? 0 : 1;
    rows[i].push(item);
    length[i] += width(item);
  }
  return rows;
}
