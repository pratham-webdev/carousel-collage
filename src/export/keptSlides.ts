import type { PhotoFill, Template } from "../model/types";

/**
 * The last finished export, so reopening the preview is instant. Only the JPEGs
 * are held, and only until the layout or a photo changes.
 */
export type RenderKey = { doc: Template; fills: Record<string, PhotoFill>; scale: number };

let kept: { key: RenderKey; slides: Blob[] } | null = null;

export const sameRender = (a: RenderKey, b: RenderKey) => a.doc === b.doc && a.fills === b.fills && a.scale === b.scale;

export function keepSlides(key: RenderKey, slides: Blob[]) {
  kept = { key, slides };
}

export function keptSlides(key: RenderKey): Blob[] | null {
  return kept && sameRender(kept.key, key) ? kept.slides : null;
}

/** The editor was left: free them. */
export function forgetSlides() {
  kept = null;
}

/** Call with each new state of the project. */
export function dropKept({ doc, fills }: Pick<RenderKey, "doc" | "fills">) {
  if (kept && (kept.key.doc !== doc || kept.key.fills !== fills)) kept = null;
}
