import { useEffect, useRef, useState } from "react";
import { saveProject, saveThumbnail } from "../storage/projects";
import { renderThumbnail } from "../render/thumbnail";
import { useEditorStore } from "../store/editorStore";

export type SaveStatus = "saved" | "unsaved" | "saving" | "error";

const SAVE_DELAY_MS = 1000;
const THUMB_MIN_INTERVAL_MS = 5000;

/**
 * Debounced autosave (PLAN.md §7.6): writes only the project JSON, about a
 * second after the last change, and immediately when the page is hidden or the
 * editor closes. Photos were already stored at import.
 */
export function useAutosave(enabled: boolean): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const timer = useRef(0);
  const dirty = useRef(false);
  const lastThumb = useRef(0);
  const thumbDirty = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    const save = async () => {
      window.clearTimeout(timer.current);
      if (!dirty.current) return;
      dirty.current = false;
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
      if (s.doc === prev.doc && s.fills === prev.fills && s.meta.name === prev.meta.name) return;
      if (s.meta.id !== prev.meta.id) return; // a project was just opened
      dirty.current = true;
      thumbDirty.current = true;
      setStatus("unsaved");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(save, SAVE_DELAY_MS);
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
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);

    return () => {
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
