import { migrateTemplate } from "./model/migrate";
import type { Template } from "./model/types";
import polaroid1 from "../templates/polaroid-1.json";
import galleryPrint1 from "../templates/gallery-print-1.json";
import coverStory1 from "../templates/cover-story-1.json";
import contactSheet1 from "../templates/contact-sheet-1.json";
import diptych1 from "../templates/diptych-1.json";
import squareTrio1 from "../templates/square-trio-1.json";
import storyStack1 from "../templates/story-stack-1.json";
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
  // One-slide layouts
  "polaroid-1": polaroid1,
  "gallery-print-1": galleryPrint1,
  "cover-story-1": coverStory1,
  "contact-sheet-1": contactSheet1,
  "diptych-1": diptych1,
  "square-trio-1": squareTrio1,
  "story-stack-1": storyStack1,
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
