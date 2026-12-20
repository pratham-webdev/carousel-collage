import { migrateTemplate } from "./model/migrate";
import type { Template } from "./model/types";
import heroSpill3 from "../templates/hero-spill-3.json";

/** Templates bundled with the app (JSON files in /templates). */
const BUNDLED: Record<string, unknown> = {
  "hero-spill-3": heroSpill3,
};

export function bundledTemplateIds(): string[] {
  return Object.keys(BUNDLED);
}

export function loadBundledTemplate(id: string): Template | null {
  const json = BUNDLED[id];
  return json ? migrateTemplate(structuredClone(json)) : null;
}
