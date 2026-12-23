import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import Konva from "konva";
import { SLIDE_W } from "../model/geometry";
import type { Box } from "../model/types";
import { useEditorStore } from "../store/editorStore";

/** The most pixels one kept bitmap may have: a bigger frame is drawn afresh each time. */
const MAX_PIXELS = 4_000_000;

/**
 * Keep a frame's finished picture (photo, look and stamp) as one bitmap while
 * `on`, so swiping along the slides only copies it. Made again when `changed`
 * changes, and at the new sharpness after a zoom or a resize. The export never
 * uses it: it draws every slide afresh. Only frames on the slide in view or next
 * to it are kept, so a long carousel doesn't fill the memory.
 */
export function useFrameCache(wanted: boolean, box: Box, changed: unknown[]) {
  const { x, w, h } = box;
  const on = useEditorStore(
    (s) => wanted && x < (s.viewSlide + 2) * SLIDE_W && x + w > (s.viewSlide - 1) * SLIDE_W,
  );
  const [node, setNode] = useState<Konva.Group | null>(null);
  const zoom = useEditorStore((s) => s.viewZoom);
  const [resized, setResized] = useState(0);

  useEffect(() => {
    if (!on) return;
    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setResized((n) => n + 1), 200);
    };
    window.addEventListener("resize", later);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", later);
    };
  }, [on]);

  useLayoutEffect(() => {
    const stage = node?.getStage();
    if (!on || !node || !stage) return;
    // After the stage has taken its new scale.
    const frame = requestAnimationFrame(() => {
      const pixelRatio = stage.scaleX() * Konva.pixelRatio;
      if (w * h * pixelRatio ** 2 > MAX_PIXELS) return;
      node.cache({ x: 0, y: 0, width: w, height: h, pixelRatio, hitCanvasPixelRatio: 0.1 });
      node.getLayer()?.batchDraw();
    });
    return () => {
      cancelAnimationFrame(frame);
      node.clearCache();
      node.getLayer()?.batchDraw();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, node, w, h, zoom, resized, ...changed]);

  return useCallback((g: Konva.Group | null) => setNode(g), []);
}
