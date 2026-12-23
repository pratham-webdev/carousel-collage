import { useEffect, useState } from "react";
import { useEditorStore } from "../store/editorStore";
import { exportSlides, exportWarnings } from "./exportSlides";
import { dropKept, keepSlides, keptSlides, sameRender, type RenderKey } from "./keptSlides";

useEditorStore.subscribe(dropKept);

type Render = {
  key: RenderKey;
  /** By slide, filled in order as they are drawn. */
  slides: Blob[];
  warnings: string[];
  error: string | null;
};

/**
 * Draw every slide of the open project as soon as this is used, and again when
 * the size changes. Leaving stops it and frees what it decoded.
 */
export function useExportRender(scale: number) {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const [attempt, setAttempt] = useState(0);
  const [render, setRender] = useState<Render | null>(null);

  useEffect(() => {
    const key = { doc, fills, scale };
    const kept = keptSlides(key);
    const blank = { key, slides: kept ?? [], warnings: [], error: null };
    setRender(blank);
    if (kept) return;
    const stop = new AbortController();
    const slides: Blob[] = [];
    exportSlides({
      doc,
      fills,
      slideWidthPx: 1080 * scale,
      signal: stop.signal,
      onSlide: ({ index, blob }) => {
        slides[index] = blob;
        if (!stop.signal.aborted) setRender({ ...blank, slides: [...slides] });
      },
    }).then(
      (result) => {
        if (stop.signal.aborted) return;
        const warnings = exportWarnings(result);
        // An incomplete export is drawn again next time: what was missing may be back.
        if (warnings.length === 0) keepSlides(key, slides);
        setRender({ ...blank, slides, warnings });
      },
      (err) => {
        if (stop.signal.aborted) return;
        console.error("Export failed", err);
        setRender({ ...blank, error: err instanceof Error ? err.message : String(err) });
      },
    );
    return () => stop.abort();
  }, [doc, fills, scale, attempt]);

  // Never hand out slides of an older layout or size, even for one frame.
  const now = render && sameRender(render.key, { doc, fills, scale }) ? render : null;
  return {
    slides: now?.slides ?? [],
    warnings: now?.warnings ?? [],
    error: now?.error ?? null,
    retry: () => setAttempt((n) => n + 1),
  };
}
