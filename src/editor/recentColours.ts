import { HEX } from "../lib/colour";

const KEY = "recent-colours";
const MAX = 7;

/** Custom colours picked lately on this device, newest first. */
export function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((c) => typeof c === "string" && HEX.test(c)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function rememberColour(c: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([c, ...readRecent().filter((x) => x !== c)].slice(0, MAX)));
  } catch {
    // Storage is full or blocked: the colour is still used, just not listed.
  }
}
