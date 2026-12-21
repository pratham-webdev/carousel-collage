import { useSyncExternalStore } from "react";
import type { FontRef, Template } from "../model/types";
import { BUNDLED_FONTS } from "./bundled";
import type { BundledFamily, FontFaceFile } from "./types";

/**
 * On-demand font loading (PLAN.md §5.6). Font files are only fetched when a
 * FontRef is used, then registered with the FontFace API. `document.fonts.load()`
 * resolves even when a font is missing, so success is checked with
 * `document.fonts.check()`.
 */

const byFamily = new Map(BUNDLED_FONTS.map((f) => [f.family.toLowerCase(), f]));
const faces = new Map<string, Promise<boolean>>(); // url -> loaded
const ready = new Set<string>(); // fontKey of loaded refs
let version = 0;
const listeners = new Set<() => void>();

export function findFamily(family: string): BundledFamily | undefined {
  return byFamily.get(family.toLowerCase());
}

export function fontKey(f: FontRef): string {
  return `${f.family}|${f.weight}|${f.style}`;
}

/** The face file that draws this ref: same style if offered, the weight inside a variable range or the nearest static weight. */
export function pickFace(family: BundledFamily, ref: Pick<FontRef, "weight" | "style">): FontFaceFile | undefined {
  const style = family.faces.some((f) => f.style === ref.style) ? ref.style : "normal";
  const candidates = family.faces.filter((f) => f.style === style);
  let best: FontFaceFile | undefined;
  let bestDist = Infinity;
  for (const f of candidates) {
    const [lo, hi = lo] = f.weight.split(" ").map(Number);
    const dist = ref.weight < lo ? lo - ref.weight : ref.weight > hi ? ref.weight - hi : 0;
    if (dist < bestDist) {
      best = f;
      bestDist = dist;
    }
  }
  return best;
}

function loadFace(family: string, face: FontFaceFile): Promise<boolean> {
  let p = faces.get(face.url);
  if (!p) {
    const ff = new FontFace(family, `url(${face.url}) format("woff2")`, { weight: face.weight, style: face.style, display: "block" });
    p = ff.load().then(
      (loaded) => {
        document.fonts.add(loaded);
        return true;
      },
      (err) => {
        console.warn(`Font failed to load: ${family}`, err);
        faces.delete(face.url); // retry next time
        return false;
      },
    );
    faces.set(face.url, p);
  }
  return p;
}

/** Load one font. Resolves true when the browser can draw it. */
export async function ensureFont(ref: FontRef): Promise<boolean> {
  const key = fontKey(ref);
  if (ready.has(key)) return true;
  if (typeof document === "undefined" || !("fonts" in document)) return false;
  const family = findFamily(ref.family);
  const face = family && pickFace(family, ref);
  if (face && family) await loadFace(family.family, face);
  const spec = `${ref.style === "italic" ? "italic " : ""}${ref.weight} 32px "${ref.family}"`;
  let ok = false;
  try {
    await document.fonts.load(spec);
    ok = !!face && document.fonts.check(spec);
  } catch {
    ok = false;
  }
  if (ok) {
    ready.add(key);
    version++;
    listeners.forEach((l) => l());
  }
  return ok;
}

/** Load every font; returns the refs that could not be loaded. */
export async function ensureFonts(refs: FontRef[]): Promise<FontRef[]> {
  const results = await Promise.all(refs.map(async (r) => [r, await ensureFont(r)] as const));
  return results.filter(([, ok]) => !ok).map(([r]) => r);
}

export function fontsIn(doc: Pick<Template, "elements">): FontRef[] {
  const seen = new Map<string, FontRef>();
  for (const el of doc.elements) if (el.kind === "text") seen.set(fontKey(el.font), el.font);
  return [...seen.values()];
}

export function isFontReady(ref: FontRef): boolean {
  return ready.has(fontKey(ref));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** True once the font is drawable; starts loading it on first use. Re-renders when it arrives. */
export function useFontReady(ref: FontRef, load = true): boolean {
  useSyncExternalStore(subscribe, () => version, () => version);
  const ok = ready.has(fontKey(ref));
  if (!ok && load) void ensureFont(ref);
  return ok;
}
