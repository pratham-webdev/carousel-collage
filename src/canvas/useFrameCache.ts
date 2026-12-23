import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import Konva from "konva";
import { SLIDE_W } from "../model/geometry";
import type { Box } from "../model/types";
import { useEditorStore } from "../store/editorStore";

/** The most pixels one kept bitmap may have: a bigger frame is drawn afresh each time. */
const MAX_PIXELS = 4_000_000;

/** How long after the canvas last moved it counts as at rest, ms. */
const REST = 150;

/** True while the stage is being panned, swiped or zoomed. */
function useStageMoving(node: Konva.Group | null, on: boolean) {
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const stage = node?.getStage();
    if (!on || !stage) return;
    let timer = 0;
    const name = `.moving${node!._id}`;
    stage.on(["xChange", "yChange", "scaleXChange"].map((e) => e + name).join(" "), () => {
      setMoving(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMoving(false), REST);
    });
    return () => {
      window.clearTimeout(timer);
      stage.off(name);
      setMoving(false);
    };
  }, [on, node]);
  return moving;
}

/**
 * Keep a frame's finished picture (photo, look and stamp) as one bitmap while
 * `on`, so swiping along the slides only copies it. Made again when `changed`
 * changes, and at the new sharpness once the stage has a new scale. The export never
 * uses it: it draws every slide afresh. Only frames on the slide in view or next
 * to it are kept, so a long carousel doesn't fill the memory.
 *
 * A kept bitmap is resampled, so it is not the same pixel for pixel. With
 * `movingOnly` it is used only while the canvas moves, and at rest the frame is
 * drawn exactly.
 */
export function useFrameCache(wanted: boolean, box: Box, changed: unknown[], movingOnly = false) {
  const { x, w, h } = box;
  const on = useEditorStore(
    (s) => wanted && x < (s.viewSlide + 2) * SLIDE_W && x + w > (s.viewSlide - 1) * SLIDE_W,
  );
  const [node, setNode] = useState<Konva.Group | null>(null);
  const [rescaled, setRescaled] = useState(0);
  const moving = useStageMoving(node, on && movingOnly);
  const keep = on && (!movingOnly || moving);

  // The stage's real scale moves with the zoom, the window and crop mode. Made
  // again once it has been still for a moment, not on every frame of a pinch.
  useEffect(() => {
    const stage = node?.getStage();
    if (!keep || !stage) return;
    let timer = 0;
    const event = `scaleXChange.frame${node!._id}`;
    stage.on(event, () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRescaled((n) => n + 1), 200);
    });
    return () => {
      window.clearTimeout(timer);
      stage.off(event);
    };
  }, [keep, node]);

  useLayoutEffect(() => {
    const stage = node?.getStage();
    if (!keep || !node || !stage) return;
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
  }, [keep, node, w, h, rescaled, ...changed]);

  return useCallback((g: Konva.Group | null) => setNode(g), []);
}
