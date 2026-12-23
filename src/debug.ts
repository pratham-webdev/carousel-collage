/**
 * Test hooks for browser tests and benchmarks. Loaded only when the URL has
 * ?debug (see main.tsx), so normal use never downloads this chunk.
 */
import { findEdges } from "./export/edgeCheck";
import { textInk } from "./export/textInk";
import { keptSlides } from "./export/keptSlides";
import { ensureFonts, fontsIn } from "./fonts/loadFonts";
import { loadBundledTemplates } from "./templates";
import type { Template } from "./model/types";
import { exportSlides } from "./export/exportSlides";
import { migrateTemplate } from "./model/migrate";
import { loadPreview } from "./photos/photoCache";
import { renderRegion, renderSlide, type SlideImages } from "./render/renderSlide";
import { templateThumbnail } from "./render/templateThumb";
import { db } from "./storage/db";
import { createProject, projectFromTemplate } from "./storage/projects";
import { useEditorStore } from "./store/editorStore";

async function previewImages(ids: string[]): Promise<SlideImages> {
  const m: SlideImages = new Map();
  for (const id of ids) m.set(id, await loadPreview(id));
  return m;
}

/** Decode originals at full size (for seam tests that compare renders). */
async function originalImages(ids: string[]): Promise<SlideImages> {
  const m: SlideImages = new Map();
  for (const id of ids) {
    const p = await db.photos.get(id);
    if (p) m.set(id, await createImageBitmap(p.original, { imageOrientation: "from-image" }));
  }
  return m;
}

/** Create a project from template JSON and return its id. */
async function createFromTemplate(json: unknown): Promise<string> {
  const project = projectFromTemplate(migrateTemplate(json));
  await createProject(project);
  return project.id;
}

/** The export preview's edge warnings for any layout, fonts loaded first. */
async function edgesOf(doc: Template) {
  await ensureFonts(fontsIn(doc));
  return findEdges(doc, textInk);
}

const api = {
  edgesOf,
  textInk,
  /** Whether finished slides of the open project are still held in memory. */
  holdsSlides: () => {
    const { doc, fills } = useEditorStore.getState();
    return [1, 2].some((scale) => keptSlides({ doc, fills, scale }) !== null);
  },
  bundledTemplates: loadBundledTemplates,
  db,
  store: useEditorStore,
  exportSlides,
  renderSlide,
  renderRegion,
  previewImages,
  originalImages,
  createFromTemplate,
  templateThumbnail,
};

(window as unknown as { __collage: typeof api }).__collage = api;
export default api;
