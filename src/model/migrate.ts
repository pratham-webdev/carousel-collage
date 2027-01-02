import { HEX } from "../lib/colour";
import { MAX_SLIDES, MIN_SLIDES } from "./geometry";
import { SCHEMA_VERSION, type Project, type Template } from "./types";

const ASPECTS = new Set(["4:5", "3:4", "1:1", "9:16"]);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const allNumbers = (o: Record<string, unknown>, keys: string[]) => keys.every((k) => typeof o[k] === "number");

function isBackground(v: unknown): boolean {
  if (!isObject(v)) return false;
  if (v.type === "solid") return typeof v.color === "string";
  if (v.type === "image") return isObject(v.asset);
  return (
    v.type === "gradient" && typeof v.angle === "number" && Array.isArray(v.stops) &&
    v.stops.every((s) => isObject(s) && typeof s.offset === "number" && typeof s.color === "string")
  );
}

/** Whether an element has what drawing it needs. */
function isDrawable(el: Record<string, unknown>): boolean {
  if (!isObject(el.box) || !allNumbers(el.box, ["x", "y", "w", "h", "rotation"])) return false;
  switch (el.kind) {
    case "text":
      return typeof el.text === "string" && typeof el.size === "number" && isObject(el.font) && typeof el.font.family === "string";
    case "photo":
      return typeof el.blobId === "string" && isObject(el.fit) && allNumbers(el.fit, ["zoom", "offsetX", "offsetY", "rotation"]);
    case "sticker":
      return isObject(el.asset);
    case "shape":
      return el.shape !== "path" || typeof el.svgPath === "string";
    default:
      return typeof el.kind === "string";
  }
}

/** Kept photos that make sense; the rest are dropped, not the template. */
function keptIn(kept: unknown, frames: Set<string>): Template["kept"] {
  if (!isObject(kept)) return undefined;
  const good = Object.entries(kept).filter(
    ([id, f]) => frames.has(id) && isObject(f) && typeof f.blobId === "string" && allNumbers(f, ["zoom", "offsetX", "offsetY", "rotation"]),
  );
  return good.length ? (Object.fromEntries(good) as Template["kept"]) : undefined;
}

/**
 * Loads a template from unknown JSON, upgrading older schema versions.
 * Missing tags are only a search aid, so they become an empty list. Throws if
 * anything needed to draw the template is missing.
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
  if (!isBackground(t.background)) throw new Error("Template needs a background");
  if (!Array.isArray(t.elements)) throw new Error("Template needs an elements array");

  const ids = new Set<string>();
  for (const el of t.elements as unknown[]) {
    if (!isObject(el) || typeof el.id !== "string") throw new Error("Every element needs an id");
    if (ids.has(el.id)) throw new Error(`Duplicate element id: ${el.id}`);
    ids.add(el.id);
    if (!isDrawable(el)) throw new Error(`Element ${el.id} is incomplete`);
  }
  const tags = Array.isArray(t.tags) ? t.tags.filter((tag) => typeof tag === "string") : [];
  const { kept: raw, ...rest } = t;
  const kept = keptIn(raw, new Set((t.elements as { id: string; kind: string }[]).filter((e) => e.kind === "photoFrame" || e.kind === "text").map((e) => e.id)));
  return { ...rest, tags, ...(kept && { kept }) } as unknown as Template;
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
  const project = { ...(p as unknown as Project), doc };
  // Only answers to warnings: a damaged list is dropped, not the project.
  if (project.okEdges !== undefined && !(Array.isArray(project.okEdges) && project.okEdges.every((k) => typeof k === "string"))) {
    delete project.okEdges;
  }
  if (project.colours !== undefined) {
    const good = Array.isArray(project.colours) ? project.colours.filter((c) => typeof c === "string" && HEX.test(c)) : [];
    if (good.length) project.colours = good;
    else delete project.colours;
  }
  return project;
}
