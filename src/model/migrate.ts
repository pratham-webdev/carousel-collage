import { MAX_SLIDES, MIN_SLIDES } from "./geometry";
import { SCHEMA_VERSION, type Project, type Template } from "./types";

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

/** Loads a project from unknown JSON, upgrading older schema versions. */
export function migrateProject(json: unknown): Project {
  if (typeof json !== "object" || json === null) throw new Error("Project is not an object");
  const p = json as Record<string, unknown>;
  if (p.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`Unsupported project schemaVersion: ${String(p.schemaVersion)}`);
  }
  if (typeof p.id !== "string") throw new Error("Project needs an id");
  if (p.mode !== "template" && p.mode !== "freeform") throw new Error(`Unknown project mode: ${String(p.mode)}`);
  if (typeof p.fills !== "object" || p.fills === null) throw new Error("Project needs fills");
  const doc = migrateTemplate(p.doc);
  return { ...(p as unknown as Project), doc };
}
