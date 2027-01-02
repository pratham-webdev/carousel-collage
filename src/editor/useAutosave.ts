import { useEffect, useRef, useState } from "react";
import { saveProject, saveThumbnail } from "../storage/projects";
import { renderThumbnail } from "../render/thumbnail";
import { useEditorStore } from "../store/editorStore";
import { isLiveEditing } from "./liveEdit";
import { setAutosavedProject } from "./openProject";

export type SaveStatus = "saved" | "unsaved" | "saving" | "error";

/** While a slider or colour is being dragged. Anything else is saved straight away. */
const LIVE_DELAY_MS = 1000;
/** Even during constant changes, save at least this often. */
const MAX_WAIT_MS = 2000;
const THUMB_MIN_INTERVAL_MS = 5000;

/**
 * Autosave (PLAN.md §7.6): writes only the project JSON, straight after each
 * change, because a write started while the page unloads may not finish. During
 * a drag it waits for a pause of a second, but saves at least every 2 s.
 * Photos were already stored at import.
 */
export function useAutosave(enabled: boolean): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const timer = useRef(0);
  const dirty = useRef(false);
  const dirtySince = useRef(0);
  const lastThumb = useRef(0);
  const thumbDirty = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    const save = async () => {
      window.clearTimeout(timer.current);
      if (!dirty.current) return;
      dirty.current = false;
      dirtySince.current = 0;
      setStatus("saving");
      const state = useEditorStore.getState();
      try {
        await saveProject(state.toProject());
        setStatus(dirty.current ? "unsaved" : "saved");
      } catch (err) {
        console.error("Autosave failed", err);
        dirty.current = true;
        setStatus("error");
        return;
      }
      if (thumbDirty.current && Date.now() - lastThumb.current > THUMB_MIN_INTERVAL_MS) {
        thumbDirty.current = false;
        lastThumb.current = Date.now();
        void updateThumbnail(state.meta.id);
      }
    };

    const unsubscribe = useEditorStore.subscribe((s, prev) => {
      if (s.doc === prev.doc && s.fills === prev.fills && s.meta.name === prev.meta.name && s.meta.okEdges === prev.meta.okEdges && s.meta.colours === prev.meta.colours && s.meta.savedTemplateId === prev.meta.savedTemplateId) return;
      if (s.meta.id !== prev.meta.id) return; // a project was just opened
      const now = Date.now();
      if (!dirty.current) dirtySince.current = now;
      dirty.current = true;
      thumbDirty.current = true;
      setStatus("unsaved");
      window.clearTimeout(timer.current);
      const delay = isLiveEditing() ? Math.max(0, Math.min(LIVE_DELAY_MS, dirtySince.current + MAX_WAIT_MS - now)) : 0;
      timer.current = window.setTimeout(save, delay);
    });

    const flush = () => {
      void save();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush();
        if (thumbDirty.current) {
          thumbDirty.current = false;
          void updateThumbnail(useEditorStore.getState().meta.id);
        }
      }
    };
    setAutosavedProject(useEditorStore.getState().meta.id);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);

    return () => {
      setAutosavedProject(null);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
      if (thumbDirty.current) void updateThumbnail(useEditorStore.getState().meta.id);
    };
  }, [enabled]);

  return status;
}

async function updateThumbnail(projectId: string) {
  const { doc, fills, meta } = useEditorStore.getState();
  if (meta.id !== projectId) return;
  try {
    await saveThumbnail(projectId, await renderThumbnail(doc, fills));
  } catch (err) {
    console.warn("Thumbnail failed", err);
  }
}

/** Render and save a thumbnail now (e.g. for a brand-new project). */
export { updateThumbnail };
