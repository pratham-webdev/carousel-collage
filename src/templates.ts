import { migrateTemplate } from "./model/migrate";
import type { Template } from "./model/types";
import thatWas3 from "../templates/that-was-3.json";
import printsOnAView3 from "../templates/prints-on-a-view-3.json";
import goodThings3 from "../templates/good-things-3.json";
import filmReel3 from "../templates/film-reel-3.json";
import loosePrints3 from "../templates/loose-prints-3.json";
import longView3 from "../templates/long-view-3.json";
import filmStrips2 from "../templates/film-strips-2.json";
import thisOrThat2 from "../templates/this-or-that-2.json";
import filmFrame1 from "../templates/film-frame-1.json";
import photoBooth1 from "../templates/photo-booth-1.json";
import weekendCover1 from "../templates/weekend-cover-1.json";
import eightAndAWord1 from "../templates/eight-and-a-word-1.json";

/** Templates bundled with the app (JSON files in /templates), in picker order. */
const BUNDLED: Record<string, unknown> = {
  "that-was-3": thatWas3,
  "film-reel-3": filmReel3,
  "prints-on-a-view-3": printsOnAView3,
  "good-things-3": goodThings3,
  // One-slide layouts, two across in the picker
  "film-frame-1": filmFrame1,
  "photo-booth-1": photoBooth1,
  "weekend-cover-1": weekendCover1,
  "eight-and-a-word-1": eightAndAWord1,
  "film-strips-2": filmStrips2,
  "this-or-that-2": thisOrThat2,
  "loose-prints-3": loosePrints3,
  "long-view-3": longView3,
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
