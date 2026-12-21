import "./konvaSetup";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Layer, Stage } from "react-konva";
import type Konva from "konva";
import { boxBounds, canvasSize, overlapsRange } from "../model/geometry";
import { useEditorStore } from "../store/editorStore";
import type { PhotoFill } from "../model/types";
import { EditorHandlersProvider, type EditorHandlers } from "./editorContext";
import { SceneBackground, SceneElements } from "./SceneContent";
import { SelectionOutline } from "./SelectionOutline";
import { SlideGuides } from "./SlideGuides";
import { VIEW_MARGIN, clampStageX, fitScale, stageY, visibleRange } from "./viewport";

type Props = {
  width: number;
  height: number;
  stageRef: React.RefObject<Konva.Stage | null>;
  /** Tap on a photo frame (open the picker if it's empty). */
  onFrameTap: (frameId: string) => void;
};

/**
 * The editor canvas, using the "large stage" pattern (PLAN.md §5.3 / §7.4):
 * the Konva stage is only as big as the screen, and panning moves the scene.
 *
 * Layers by update frequency:
 *  - background: the canvas fill, rarely redrawn
 *  - content: photos, text, shapes (culled to the visible range)
 *  - ui: slide guides and selection, never exported
 */
export function EditorStage({ width, height, stageRef, onFrameTap }: Props) {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const mode = useEditorStore((s) => s.meta.mode);
  const commitFill = useEditorStore((s) => s.commitFill);
  const selectedId = useEditorStore((s) => s.selectedId);
  const select = useEditorStore((s) => s.select);
  const commitBox = useEditorStore((s) => s.commitBox);
  const contentRef = useRef<Konva.Layer>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const { width: canvasW, height: canvasH } = canvasSize(doc);
  const scale = fitScale(width, height, canvasW, canvasH);
  const canvasScreenW = canvasW * scale;
  const y = stageY(height, canvasH * scale);
  // The first positioning of a document starts at the left margin.
  const positionedDoc = useRef<string | null>(null);

  // Element bounds for culling, recomputed only when the document changes.
  const bounds = useMemo(() => {
    const m = new Map<string, { minX: number; maxX: number }>();
    for (const el of doc.elements) m.set(el.id, boxBounds(el.box));
    return m;
  }, [doc.elements]);

  /** Hide content nodes outside the visible range. Runs imperatively, no React render. */
  const cull = useCallback(() => {
    const stage = stageRef.current;
    const layer = contentRef.current;
    if (!stage || !layer) return;
    const { x0, x1 } = visibleRange(stage.x(), width, scale);
    for (const node of layer.getChildren()) {
      const b = bounds.get(node.id());
      if (!b) continue;
      const dragging = node.isDragging();
      node.visible(dragging || overlapsRange(b.minX, b.maxX, x0, x1));
    }
  }, [bounds, scale, width, stageRef]);

  const cullFrame = useRef(0);
  const scheduleCull = useCallback(() => {
    if (cullFrame.current) return;
    cullFrame.current = requestAnimationFrame(() => {
      cullFrame.current = 0;
      cull();
      contentRef.current?.batchDraw();
    });
  }, [cull]);

  useEffect(() => () => cancelAnimationFrame(cullFrame.current), []);

  // Keep the stage position valid when the screen size, scale or slide count changes.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const fresh = positionedDoc.current !== doc.id;
    positionedDoc.current = doc.id;
    const x = fresh ? VIEW_MARGIN.side : stage.x();
    stage.position({ x: clampStageX(x, width, canvasScreenW), y });
    cull();
    stage.batchDraw();
  }, [width, canvasScreenW, y, doc.id, cull, stageRef]);

  // Re-cull after every document change (elements moved, slides added).
  useEffect(() => {
    cull();
    contentRef.current?.batchDraw();
  }, [cull]);

  const dragBound = useCallback(
    (pos: Konva.Vector2d) => ({ x: clampStageX(pos.x, width, canvasScreenW), y }),
    [width, canvasScreenW, y],
  );

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    const stage = stageRef.current;
    if (!stage) return;
    e.evt.preventDefault();
    const delta = Math.abs(e.evt.deltaX) > Math.abs(e.evt.deltaY) ? e.evt.deltaX : e.evt.deltaY;
    stage.x(clampStageX(stage.x() - delta, width, canvasScreenW));
    cull();
    stage.batchDraw();
  };

  const onSelect = useCallback((id: string) => select(id), [select]);
  const onDragBegin = useCallback(
    (id: string) => {
      select(id);
      setDraggingId(id);
    },
    [select],
  );
  const onCommitMove = useCallback(
    (id: string, x: number, y: number) => {
      setDraggingId(null);
      commitBox(id, { x, y });
    },
    [commitBox],
  );

  const onCommitFill = useCallback((id: string, fill: PhotoFill) => commitFill(id, fill), [commitFill]);

  const handlers = useMemo<EditorHandlers>(
    () => ({
      selectedId,
      onSelect,
      onDragBegin,
      onCommitMove,
      onFrameTap,
      onCommitFill,
      framesMovable: mode === "freeform",
    }),
    [selectedId, onSelect, onDragBegin, onCommitMove, onFrameTap, onCommitFill, mode],
  );

  const selected = selectedId ? doc.elements.find((el) => el.id === selectedId) : undefined;

  return (
    <Stage
      ref={stageRef}
      width={width}
      height={height}
      scaleX={scale}
      scaleY={scale}
      draggable
      dragBoundFunc={dragBound}
      onDragMove={(e) => {
        if (e.target === e.target.getStage()) scheduleCull();
      }}
      onWheel={handleWheel}
      onPointerClick={(e) => {
        if (e.target === e.target.getStage()) select(null);
      }}
      style={{ touchAction: "none" }}
    >
      <Layer listening={false}>
        <SceneBackground doc={doc} />
      </Layer>
      <Layer ref={contentRef}>
        <EditorHandlersProvider value={handlers}>
          <SceneElements doc={doc} fills={fills} />
        </EditorHandlersProvider>
      </Layer>
      <Layer listening={false}>
        <SlideGuides slideCount={doc.slideCount} height={canvasH} scale={scale} />
        {selected && draggingId !== selected.id && <SelectionOutline box={selected.box} scale={scale} />}
      </Layer>
    </Stage>
  );
}
