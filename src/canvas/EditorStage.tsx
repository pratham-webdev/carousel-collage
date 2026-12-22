import "./konvaSetup";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Group, Layer, Line, Stage, Transformer } from "react-konva";
import Konva from "konva";
import { SLIDE_W, boxBounds, canvasSize } from "../model/geometry";
import type { Element, PhotoFill, PhotoFit } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { EditorHandlersProvider, type EditorHandlers } from "./editorContext";
import { SceneBackground, SceneElements } from "./SceneContent";
import { SelectionOutline } from "./SelectionOutline";
import { SlideGuides } from "./SlideGuides";
import { snapBox } from "./snapping";
import { withMeasuredHeight } from "./textLayout";
import { tick } from "../ui/haptics";
import { SELECT } from "./colors";
import { VIEW_MARGIN, clampStageX, fitScale, stageY, visibleRange } from "./viewport";

type Props = {
  width: number;
  height: number;
  /** Screen px covered by the floating toolbar above the canvas. */
  insetTop?: number;
  /** Screen px covered by the floating dock below the canvas. */
  insetBottom?: number;
  stageRef: React.RefObject<Konva.Stage | null>;
  /** Tap on a photo frame (open the picker if it's empty). */
  onFrameTap: (frameId: string) => void;
};

const SNAP_PX = 8;
const CROP_PANEL_PX = 300;

/**
 * The editor canvas, using the "large stage" pattern (PLAN.md §5.3 / §7.4):
 * the Konva stage is only as big as the screen, and panning moves the scene.
 *
 * Layers by update frequency:
 *  - background: the canvas fill, rarely redrawn
 *  - content: photos, text, shapes (culled to the visible range), plus the transformer
 *  - ui: slide guides, snap guides and selection, never exported
 */
export function EditorStage({ width, height, insetTop = 0, insetBottom = 0, stageRef, onFrameTap }: Props) {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const mode = useEditorStore((s) => s.meta.mode);
  const selectedId = useEditorStore((s) => s.selectedId);
  const cropId = useEditorStore((s) => s.cropId);
  const select = useEditorStore((s) => s.select);
  const setCropId = useEditorStore((s) => s.setCropId);
  const commitBox = useEditorStore((s) => s.commitBox);
  const commitFill = useEditorStore((s) => s.commitFill);
  const commitFit = useEditorStore((s) => s.commitFit);
  const updateElement = useEditorStore((s) => s.updateElement);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const setEditingText = useEditorStore((s) => s.setEditingText);
  const aspectLocked = useEditorStore((s) => s.aspectLocked);
  const contentRef = useRef<Konva.Layer>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const guidesRef = useRef<Konva.Group>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const freeform = mode === "freeform";

  const { width: canvasW, height: canvasH } = canvasSize(doc);
  // The canvas fits in the band between the floating toolbar and dock.
  const bandH = Math.max(120, height - insetTop - insetBottom);
  const fit = fitScale(width, bandH, canvasW, canvasH);
  const canvasScreenW = canvasW * fit;
  const y = insetTop + stageY(bandH, canvasH * fit);

  // While typing, zoom to the text so it stays big and visible above the phone keyboard.
  // While cropping, zoom to the photo in the space above the crop panel.
  const panelFocusId = useEditorStore((s) => s.panelFocusId);
  const focusId = editingTextId ?? (freeform ? cropId : null) ?? panelFocusId;
  const focusBox = focusId ? doc.elements.find((e) => e.id === focusId)?.box : undefined;
  /** Something is open over the bottom of the canvas (crop or a style panel), not the keyboard. */
  const cropping = !editingTextId && !!focusBox;
  const panelOnly = cropping && !(freeform && cropId);
  const focus = useMemo(() => {
    if (!focusBox) return null;
    const b = boxBounds(focusBox);
    const bw = b.maxX - b.minX;
    const bh = b.maxY - b.minY;
    if (cropping) {
      // The drop-up covers roughly the bottom 300 px of the canvas area. Cropping zooms
      // to the photo; style panels only pan, so size changes still look like size changes.
      const avail = Math.max(160, height - insetTop - insetBottom - CROP_PANEL_PX);
      const s = panelOnly
        ? fit
        : Math.min(fit * 3, Math.max(fit * 0.6, Math.min((width * 0.78) / bw, (avail * 0.7) / bh)));
      return { scale: s, x: width / 2 - (b.minX + bw / 2) * s, y: insetTop + avail / 2 - (b.minY + bh / 2) * s };
    }
    const s = Math.min(fit * 3, Math.max(fit, Math.min((width - 32) / bw, (height * 0.6) / bh)));
    const top = Math.max(insetTop, Math.min(height * 0.3, height - bh * s - 12));
    return { scale: s, x: width / 2 - (b.minX + bw / 2) * s, y: top - b.minY * s };
  }, [focusBox, cropping, panelOnly, fit, width, height, insetTop, insetBottom]);
  /** The scale on screen: the fitted view, or the zoomed-in typing view. */
  const scale = focus?.scale ?? fit;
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
    // Which slide sits in the middle of the screen, for the tray's "Slide 2 of 4".
    const st = useEditorStore.getState();
    const mid = Math.floor((width / 2 - stage.x()) / scale / SLIDE_W);
    st.setViewSlide(Math.min(st.doc.slideCount - 1, Math.max(0, mid)));
    for (const node of layer.getChildren()) {
      const b = bounds.get(node.id());
      if (!b) continue;
      const keep = node.isDragging() || node.id() === selectedId;
      node.visible(keep || overlapsRange(b.minX, b.maxX, x0, x1));
    }
  }, [bounds, scale, width, stageRef, selectedId]);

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
  const savedX = useRef<number | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (focus) {
      savedX.current ??= stage.x();
      stage.position({ x: focus.x, y: focus.y });
      cull();
      transformerRef.current?.forceUpdate();
      stage.batchDraw();
      return;
    }
    if (savedX.current !== null) {
      stage.x(savedX.current);
      savedX.current = null;
    }
    const fresh = positionedDoc.current !== doc.id;
    positionedDoc.current = doc.id;
    const x = fresh ? VIEW_MARGIN.side : stage.x();
    stage.position({ x: clampStageX(x, width, canvasScreenW), y });
    cull();
    transformerRef.current?.forceUpdate();
    stage.batchDraw();
  }, [width, canvasScreenW, y, doc.id, cull, stageRef, focus]);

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

  // ----- snapping guides (drawn imperatively during a drag) -----
  const showGuides = useCallback(
    (xs: number[], ys: number[]) => {
      const g = guidesRef.current;
      if (!g) return;
      g.destroyChildren();
      const px = 1 / scale;
      for (const x of xs) {
        g.add(new Konva.Line({ points: [x, -20 * px, x, canvasH + 20 * px], stroke: "#ff6b5e", strokeWidth: px, listening: false }));
      }
      for (const yy of ys) {
        g.add(new Konva.Line({ points: [-20 * px, yy, canvasW + 20 * px, yy], stroke: "#ff6b5e", strokeWidth: px, listening: false }));
      }
      g.getLayer()?.batchDraw();
    },
    [scale, canvasW, canvasH],
  );

  const snapKey = useRef("|");
  const onDragSnap = useCallback(
    (node: Konva.Node, el: Element) => {
      if (!freeform) return;
      const box = { ...el.box, x: node.x() - el.box.w / 2, y: node.y() - el.box.h / 2 };
      const r = snapBox(box, doc, el.id, SNAP_PX / scale);
      if (r.dx || r.dy) node.position({ x: node.x() + r.dx, y: node.y() + r.dy });
      // A tick when a guide first appears, not on every move while snapped.
      const key = `${r.guidesX.join()}|${r.guidesY.join()}`;
      if (key !== "|" && key !== snapKey.current) tick(6);
      snapKey.current = key;
      showGuides(r.guidesX, r.guidesY);
    },
    [freeform, doc, scale, showGuides],
  );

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
      showGuides([], []);
      commitBox(id, { x, y });
    },
    [commitBox, showGuides],
  );
  const onCommitFill = useCallback((id: string, fill: PhotoFill) => commitFill(id, fill), [commitFill]);
  const onCommitFit = useCallback((id: string, fit: PhotoFit) => commitFit(id, fit), [commitFit]);
  const onEnterCrop = useCallback((id: string) => setCropId(id), [setCropId]);
  const onEditText = useCallback((id: string) => setEditingText(id), [setEditingText]);

  // Template mode: a selected photo frame is adjusted directly. Freeform: only in crop mode.
  const adjustId = freeform ? cropId : selectedId;

  const handlers = useMemo<EditorHandlers>(
    () => ({
      selectedId,
      adjustId,
      onSelect,
      onDragBegin,
      onCommitMove,
      onFrameTap,
      onCommitFill,
      onCommitFit,
      onEnterCrop,
      onDragSnap,
      onEditText,
      editingTextId,
      movable: freeform,
    }),
    [selectedId, adjustId, onSelect, onDragBegin, onCommitMove, onFrameTap, onCommitFill, onCommitFit, onEnterCrop, onDragSnap, onEditText, editingTextId, freeform],
  );

  const selected = selectedId ? doc.elements.find((el) => el.id === selectedId) : undefined;
  const transformable = freeform && !!selected && cropId !== selected.id && editingTextId !== selected.id;

  // Attach the transformer to the selected node (freeform only).
  useEffect(() => {
    const tr = transformerRef.current;
    const layer = contentRef.current;
    if (!tr || !layer) return;
    const node = transformable && selected ? layer.findOne(`#${selected.id}`) : undefined;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [transformable, selected]);

  /** Side handles on text change the wrap width live instead of stretching the letters. */
  const onTransform = () => {
    const tr = transformerRef.current;
    const node = tr?.nodes()[0] as Konva.Group | undefined;
    if (!tr || !node || selected?.kind !== "text") return;
    const anchor = tr.getActiveAnchor();
    if (anchor !== "middle-left" && anchor !== "middle-right") return;
    const text = node.findOne<Konva.Text>("Text");
    if (!text) return;
    const w = Math.max(40, text.width() * node.scaleX());
    node.scale({ x: 1, y: 1 });
    node.offsetX(w / 2);
    text.width(w);
  };

  const onTransformEnd = () => {
    const tr = transformerRef.current;
    const node = tr?.nodes()[0];
    if (!node || !selected) return;
    if (selected.kind === "text") {
      const text = (node as Konva.Group).findOne<Konva.Text>("Text");
      const k = node.scaleX(); // 1 after a side resize, uniform after a corner one
      const w = round((text?.width() ?? selected.box.w) * k);
      const oldH = node.offsetY() * 2 * k;
      const rotation = round(normalizeAngle(node.rotation()));
      node.scale({ x: 1, y: 1 });
      const sized = withMeasuredHeight({ ...selected, size: round(selected.size * k), box: { ...selected.box, w } });
      // Keep the top edge where it is: move the centre along the rotated vertical axis.
      const dh = (sized.box.h - oldH) / 2;
      const rad = (rotation * Math.PI) / 180;
      const cx = node.x() - Math.sin(rad) * dh;
      const cy = node.y() + Math.cos(rad) * dh;
      updateElement(selected.id, {
        size: sized.size,
        box: { x: round(cx - w / 2), y: round(cy - sized.box.h / 2), w, h: sized.box.h, rotation },
      });
      return;
    }
    const w = Math.max(10, selected.box.w * node.scaleX());
    const h = Math.max(selected.kind === "shape" && selected.shape === "line" ? selected.box.h : 10, selected.box.h * node.scaleY());
    // Bake the scale into the box; the React render then redraws at scale 1.
    node.scale({ x: 1, y: 1 });
    commitBox(selected.id, {
      x: round(node.x() - w / 2),
      y: round(node.y() - h / 2),
      w: round(w),
      h: round(h),
      rotation: round(normalizeAngle(node.rotation())),
    });
  };

  const isLine = selected?.kind === "shape" && selected.shape === "line";
  const isText = selected?.kind === "text";

  // ----- two-finger pinch on the selected element: resize (keeping its ratio) and rotate -----
  const pinch = useRef<{
    pointers: Map<number, { x: number; y: number }>;
    start?: { dist: number; angle: number; scale: number; rotation: number };
  }>({ pointers: new Map() });
  const transformEndRef = useRef<() => void>(() => {});
  const isLineRef = useRef(false);
  isLineRef.current = isLine;
  /** The canvas swipes, except while the view is held on one element. */
  const pannable = !focus;
  const pannableRef = useRef(pannable);
  pannableRef.current = pannable;

  useEffect(() => {
    const stage = stageRef.current;
    const el = stage?.container();
    if (!stage || !el) return;
    const p = pinch.current;
    const node = () => transformerRef.current?.nodes()[0];
    const geometry = () => {
      const [a, b] = [...p.pointers.values()];
      return { dist: Math.hypot(b.x - a.x, b.y - a.y), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      p.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const n = node();
      if (p.pointers.size === 2 && n) {
        // The first finger may have started dragging the element or the stage: stop both.
        n.stopDrag();
        stage.stopDrag();
        stage.draggable(false);
        const g = geometry();
        p.start = { ...g, scale: n.scaleX(), rotation: n.rotation() };
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!p.pointers.has(e.pointerId)) return;
      p.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const n = node();
      if (!p.start || p.pointers.size !== 2 || !n) return;
      e.preventDefault();
      const g = geometry();
      const k = Math.max(0.05, (p.start.scale * g.dist) / Math.max(1, p.start.dist));
      // Lines only get longer or shorter; everything else scales evenly.
      n.scale({ x: k, y: isLineRef.current ? 1 : k });
      n.rotation(p.start.rotation + g.angle - p.start.angle);
      transformerRef.current?.forceUpdate();
      n.getLayer()?.batchDraw();
    };
    const onUp = (e: PointerEvent) => {
      if (!p.pointers.delete(e.pointerId)) return;
      if (p.start && p.pointers.size < 2) {
        p.start = undefined;
        stage.draggable(pannableRef.current);
        transformEndRef.current();
      }
    };
    el.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [stageRef]);

  transformEndRef.current = () => {
    if (transformable) onTransformEnd();
  };

  return (
    <Stage
      ref={stageRef}
      width={width}
      height={height}
      scaleX={scale}
      scaleY={scale}
      draggable={pannable}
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
        <Transformer
          ref={transformerRef}
          visible={transformable}
          keepRatio={isText || aspectLocked}
          enabledAnchors={
            isLine
              ? ["middle-left", "middle-right"]
              : isText
              ? ["top-left", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-right"]
              : aspectLocked
              ? ["top-left", "top-right", "bottom-left", "bottom-right"]
              : ["top-left", "top-center", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-center", "bottom-right"]
          }
          anchorStyleFunc={touchAnchor}
          anchorSize={18}
          anchorCornerRadius={8}
          anchorStroke={SELECT}
          anchorFill="#ffffff"
          borderStroke={SELECT}
          borderStrokeWidth={1.5}
          rotateAnchorOffset={40}
          rotationSnaps={[0, 90, 180, 270]}
          rotationSnapTolerance={4}
          ignoreStroke
          flipEnabled={false}
          boundBoxFunc={(oldBox, newBox) => (Math.abs(newBox.width) < 12 || Math.abs(newBox.height) < 4 ? oldBox : newBox)}
          onTransform={onTransform}
          onTransformEnd={onTransformEnd}
        />
      </Layer>
      <Layer listening={false}>
        <SlideGuides slideCount={doc.slideCount} height={canvasH} scale={scale} />
        <Group ref={guidesRef} />
        {selected && !transformable && draggingId !== selected.id && (
          <SelectionOutline box={selected.box} scale={scale} />
        )}
        {cropId && selected?.id === cropId && <CropHint box={selected.box} scale={scale} />}
      </Layer>
    </Stage>
  );
}

function CropHint({ box, scale }: { box: Element["box"]; scale: number }) {
  const px = 1 / scale;
  return (
    <Line
      points={[box.x, box.y, box.x + box.w, box.y, box.x + box.w, box.y + box.h, box.x, box.y + box.h]}
      closed
      stroke={SELECT}
      strokeWidth={2 * px}
      dash={[8 * px, 5 * px]}
      x={box.x + box.w / 2}
      y={box.y + box.h / 2}
      offsetX={box.x + box.w / 2}
      offsetY={box.y + box.h / 2}
      rotation={box.rotation}
      listening={false}
    />
  );
}

/** Bigger, invisible touch targets around the transformer handles. */
function touchAnchor(anchor: Konva.Rect) {
  const hit = anchor.name().includes("rotater") ? 48 : 44;
  anchor.hitFunc((ctx, shape) => {
    const w = shape.width();
    const h = shape.height();
    ctx.beginPath();
    ctx.rect((w - hit) / 2, (h - hit) / 2, hit, hit);
    ctx.fillStrokeShape(shape);
  });
}

function overlapsRange(minX: number, maxX: number, x0: number, x1: number) {
  return maxX >= x0 && minX <= x1;
}

function round(v: number) {
  return Math.round(v * 100) / 100;
}

function normalizeAngle(a: number) {
  const r = ((a % 360) + 360) % 360;
  return r > 180 ? r - 360 : r;
}
