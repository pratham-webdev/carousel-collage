import { migrateTemplate } from "./model/migrate";
import type { Template } from "./model/types";
import circleSpotlight2 from "../templates/circle-spotlight-2.json";
import filmStrip3 from "../templates/film-strip-3.json";
import gridDiary3 from "../templates/grid-diary-3.json";
import heroSpill3 from "../templates/hero-spill-3.json";
import panoramaCaption3 from "../templates/panorama-caption-3.json";
import staggeredPolaroids4 from "../templates/staggered-polaroids-4.json";

/** Templates bundled with the app (JSON files in /templates), in picker order. */
const BUNDLED: Record<string, unknown> = {
  "hero-spill-3": heroSpill3,
  "film-strip-3": filmStrip3,
  "staggered-polaroids-4": staggeredPolaroids4,
  "panorama-caption-3": panoramaCaption3,
  "grid-diary-3": gridDiary3,
  "circle-spotlight-2": circleSpotlight2,
};

export function bundledTemplateIds(): string[] {
  return Object.keys(BUNDLED);
}

export function loadBundledTemplate(id: string): Template | null {
  const json = BUNDLED[id];
  return json ? migrateTemplate(structuredClone(json)) : null;
}

export function loadBundledTemplates(): Template[] {
  return bundledTemplateIds().map((id) => loadBundledTemplate(id)!);
}
