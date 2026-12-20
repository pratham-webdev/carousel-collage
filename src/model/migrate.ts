import { MAX_SLIDES, MIN_SLIDES } from "./geometry";
import { SCHEMA_VERSION, type Template } from "./types";

const ASPECTS = new Set(["4:5", "3:4", "1:1", "9:16"]);

/**
 * Loads a template from unknown JSON, upgrading older schema versions.
 * Throws if the data is not a usable template.
 */
export function migrateTemplate(json: unknown): Template {
  if (typeof json !== "object" || json === null) throw new Error("Template is not an object");
  const t = json as Record<string, unknown>;
  const version = t.schemaVersion;

  // Future upgrades go here, e.g. if (version === 1) t = upgrade1to2(t)
  if (version !== SCHEMA_VERSION) {
    throw new Error(`Unsupported template schemaVersion: ${String(version)}`);
  }
  if (typeof t.id !== "string" || typeof t.name !== "string") throw new Error("Template needs id and name");
  if (typeof t.slideCount !== "number" || t.slideCount < MIN_SLIDES || t.slideCount > MAX_SLIDES) {
    throw new Error(`slideCount must be ${MIN_SLIDES}–${MAX_SLIDES}`);
  }
  if (!ASPECTS.has(t.aspect as string)) throw new Error(`Unknown aspect: ${String(t.aspect)}`);
  if (!Array.isArray(t.elements)) throw new Error("Template needs an elements array");

  const ids = new Set<string>();
  for (const el of t.elements as { id?: unknown; box?: unknown }[]) {
    if (typeof el.id !== "string") throw new Error("Every element needs an id");
    if (ids.has(el.id)) throw new Error(`Duplicate element id: ${el.id}`);
    ids.add(el.id);
    if (typeof el.box !== "object" || el.box === null) throw new Error(`Element ${el.id} needs a box`);
  }
  return t as unknown as Template;
}
