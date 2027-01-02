import "./konvaSetup";
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Group, Layer, Stage, Transformer } from "react-konva";
import Konva from "konva";
import { SLIDE_W, boxBounds, canvasSize, clamp, inBox, keepOnCanvas, normalizeAngle } from "../model/geometry";
import type { Box, Element, PhotoFill, PhotoFit } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { EditorHandlersProvider, type EditorHandlers } from "./editorContext";
import { SceneBackground, SceneElements } from "./SceneContent";
import { SelectionOutline } from "./SelectionOutline";
import { TurnGrid } from "./TurnGrid";
import { showTurn, startTurn } from "./turning";
import { SwapBadges } from "./SwapBadges";
import { SlideGuides } from "./SlideGuides";
import { snapBox, snapTargets, type GapMark, type SnapTargets } from "./snapping";
import { togglePicked } from "../model/groups";
import { styleFor, wears } from "../model/copyStyle";
import { isFree, isMovable } from "../model/shapes";
import { boundsBox, takenBy, union } from "../model/arrange";
import { PickedHandles, PickedMarks, keepTogether } from "./PickedItems";
import { withMeasuredHeight } from "./textLayout";
import { cornerHandles } from "./textHandles";
import { tick } from "../ui/haptics";
import { SELECT } from "./colors";
import {
  MAX_ZOOM, VIEW_MARGIN, clampView, fitScale, frameCentre, viewAt, viewCentre, visibleRange, zoomAround, zoomForBox,
  type Frame, type View, nudge, withoutKeyboard, type Screen } from "./viewport";

/** What the tray can ask of the canvas. */
export type StageApi = {
  /** Zoom to the selected element, or into the middle of the screen; when zoomed in, fit the slide again. */
  toggleZoom: () => void;
  /** Bring an element to the middle of the screen, unless all of it shows already. */
  reveal: (id: string) => void;
  /** Bring a slide to the middle of the screen, at the zoom you have. */
  showSlide: (slide: number) => void;
  /** Move the canvas just enough to bring an element out from under the Layers panel, which covers `cover` px at the bottom. */
  showAbove: (id: string, cover: number) => void;
  /** While typing: move the canvas just enough to show this part of the screen (stage px), such as the caret. */
  follow: (r: { left: number; right: number; top: number; bottom: number }) => void;
};

type Props = {
  width: number;
  height: number;
  /** Screen px covered by the floating toolbar above the canvas. */
  insetTop?: number;
  /** Screen px covered by the floating dock below the canvas. */
  insetBottom?: number;
  /** How much of that is the bar that steps aside for the phone keyboard. */
  projectBar?: number;
  stageRef: React.RefObject<Konva.Stage | null>;
  apiRef: React.RefObject<StageApi | null>;
  /** Tap on a photo frame (open the picker if it's empty). */
  onFrameTap: (frameId: string) => void;
  /** Tap while copying a style: this item takes it. */
  onTakeStyle: (id: string) => void;
};

const SNAP_PX = 8;
/** Roughly what an open drop-up menu covers. */
const PANEL_PX = 300;
/** Zoom below this counts as fitted, so a pinch back out ends exactly on the slide. */
const ZOOM_SNAP = 1.05;
/** A second finger this soon after the first means a pinch, even if the first already moved something. */
const PINCH_GRACE_MS = 300;
/** How close to your item a finger counts as on it: at least this far out, and a tiny item counts as this big. Screen px. */
const PINCH_MARGIN_PX = 16;
const PINCH_MIN_PX = 72;
/** How far a finger goes before it drags rather than taps. */
const DRAG_SLOP_PX = 6;
/** How long a finger rests before it selects several, ms. */
const HOLD_MS = 400;
/** The colour of snap lines and gaps. */
const GUIDE = "#e5342b";
/** Stands for everything picked, as what an open menu is for. */
export const PICKED = "picked";

/** A phone's text field is in use, so a shorter screen means its keyboard is open. */
const usesKeyboard = () =>
  window.matchMedia("(pointer: coarse)").matches && !!document.activeElement?.matches("input, textarea");

/**
 * The editor canvas, using the "large stage" pattern (PLAN.md §5.3 / §7.4):
 * the Konva stage is only as big as the screen, and panning moves the scene.
 *
 * Layers by update frequency:
 *  - background: the canvas fill, rarely redrawn
 *  - content: photos, text, shapes (culled to the visible range), plus the transformer
 *  - ui: slide guides, snap guides and selection, never exported
 */
export function EditorStage({ width, height, insetTop = 0, insetBottom = 0, projectBar = 0, stageRef, apiRef, onFrameTap, onTakeStyle }: Props) {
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
  const selected = selectedId ? doc.elements.find((el) => el.id === selectedId) : undefined;
  /** What is selected can be moved: anything of your own carousel, and what you added to a template. */
  const free = !!selected && isFree(selected, mode);
  const picked = useEditorStore((s) => s.picked);
  const pick = useEditorStore((s) => s.pick);
  const groupId = useEditorStore((s) => s.groupId);
  const copying = useEditorStore((s) => s.copying);
  const commitBoxes = useEditorStore((s) => s.commitBoxes);
  const pickedEls = useMemo(() => doc.elements.filter((el) => picked.includes(el.id)), [doc.elements, picked]);
  /** Those that go along when you move or resize what is picked. */
  const mates = useMemo(() => pickedEls.filter((el) => isMovable(el, mode)), [pickedEls, mode]);
  // Undo can take away what is picked, and locking lets go of it.
  useEffect(() => {
    const left = pickedEls.filter((el) => !el.locked);
    if (left.length < picked.length || (groupId && left.some((el) => el.group !== groupId))) pick(left.map((el) => el.id));
  }, [pickedEls, picked, pick, groupId]);
  /** What has taken the style being copied, and still has it. */
  const alike = useMemo(() => {
    const from = copying && doc.elements.find((el) => el.id === copying.from);
    return from ? doc.elements.filter((el) => copying.done.includes(el.id) && wears(el, styleFor(from, el, fills, mode))) : [];
  }, [copying, doc.elements, fills, mode]);
  const marksRef = useRef<Konva.Group>(null);
  const [resizing, setResizing] = useState(false);
  /** A box is being drawn around items. */
  const [drawing, setDrawing] = useState(false);

  const { width: canvasW, height: canvasH } = canvasSize(doc);
  // The canvas fits in the band between the floating toolbar and dock.
  // The phone keyboard doesn't refit it: the view stays where you left it.
  const [screen, setScreen] = useState<Screen>({ width, height, keyboard: false });
  const steady = withoutKeyboard(screen, width, height, usesKeyboard());
  if (steady !== screen) setScreen(steady);
  const fullH = steady.height;
  const bandH = Math.max(120, fullH - insetTop - insetBottom);
  const fit = fitScale(width, bandH, canvasW, canvasH);
  const zoom = useEditorStore((s) => s.viewZoom);
  const setViewZoom = useEditorStore((s) => s.setViewZoom);
  const frame = useMemo<Frame>(() => ({ width, height: fullH, insetTop, insetBottom }), [width, fullH, insetTop, insetBottom]);
  const canvas = useMemo(() => ({ width: canvasW, height: canvasH }), [canvasW, canvasH]);

  // While cropping, zoom to the photo in the space above the crop panel. While typing, or with
  // a style panel open, your view stays as it is: it moves only if the element would be covered.
  const panelFocusId = useEditorStore((s) => s.panelFocusId);
  const cropBox = cropId && !editingTextId ? doc.elements.find((e) => e.id === cropId)?.box : undefined;
  const focus = useMemo(() => {
    if (!cropBox) return null;
    const b = boxBounds(cropBox);
    const bw = b.maxX - b.minX;
    const bh = b.maxY - b.minY;
    const avail = Math.max(160, height - insetTop - insetBottom - PANEL_PX);
    const s = Math.min(fit * 3, Math.max(fit * 0.6, Math.min((width * 0.78) / bw, (avail * 0.7) / bh)));
    return { scale: s, x: width / 2 - (b.minX + bw / 2) * s, y: insetTop + avail / 2 - (b.minY + bh / 2) * s };
  }, [cropBox, fit, width, height, insetTop, insetBottom]);
  const heldId = editingTextId ?? panelFocusId;
  const heldBox = useMemo(() => {
    if (cropBox || !heldId) return undefined;
    if (heldId !== PICKED) return doc.elements.find((e) => e.id === heldId)?.box;
    // Items spread along the slides can't all be kept in sight.
    const all = pickedEls.length ? boundsBox(union(pickedEls.map((e) => e.box))) : undefined;
    return all && all.w <= SLIDE_W ? all : undefined;
  }, [cropBox, heldId, doc.elements, pickedEls]);
  /** The element being typed in or styled, and the part of the screen that the keyboard or the panel leaves free. */
  const held = useMemo(() => {
    if (!heldBox) return null;
    const covered = insetBottom + (editingTextId ? 0 : PANEL_PX) - (editingTextId && steady.keyboard ? projectBar : 0);
    const free = Math.max(160, height - insetTop - covered);
    return {
      box: boxBounds(heldBox),
      area: { left: VIEW_MARGIN.side, right: width - VIEW_MARGIN.side, top: insetTop + 12, bottom: insetTop + free - 12 },
    };
  }, [heldBox, editingTextId, width, height, insetTop, insetBottom, projectBar, steady.keyboard]);
  /** The scale on screen: your own zoom, or the view held on one element. A gesture runs ahead of it. */
  const scale = focus?.scale ?? fit * zoom;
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
    const live = stage.scaleX();
    const { x0, x1 } = visibleRange(stage.x(), width, live);
    // Which slide sits in the middle of the screen, for the tray's "Slide 2 of 4".
    const st = useEditorStore.getState();
    const mid = Math.floor((width / 2 - stage.x()) / live / SLIDE_W);
    st.setViewSlide(Math.min(st.doc.slideCount - 1, Math.max(0, mid)));
    for (const node of layer.getChildren()) {
      const b = bounds.get(node.id());
      if (!b) continue;
      const keep = node.isDragging() || node.id() === selectedId || picked.includes(node.id());
      node.visible(keep || overlapsRange(b.minX, b.maxX, x0, x1));
    }
  }, [bounds, width, stageRef, selectedId, picked]);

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
  /** For the effect that places the view: `cull` changes with every selection and edit, which must not move it. */
  const cullRef = useRef(cull);
  cullRef.current = cull;

  // ----- the view: where the canvas sits and how far it is zoomed -----
  const viewNow = useCallback((): View | null => {
    const stage = stageRef.current;
    return stage && { x: stage.x(), y: stage.y(), scale: stage.scaleX() };
  }, [stageRef]);
  /** The canvas point in the middle of the screen while zoomed in, to come back to after a resize or a panel. */
  const centre = useRef({ x: 0, y: 0 });
  /** Move the stage straight away, without a React render. */
  const applyView = useCallback(
    (next: View) => {
      const stage = stageRef.current;
      if (!stage) return;
      const v = clampView(next, frame, canvas);
      stage.scale({ x: v.scale, y: v.scale });
      stage.position({ x: v.x, y: v.y });
      centre.current = viewCentre(v, frame);
      scheduleCull();
      stage.batchDraw();
    },
    [stageRef, frame, canvas, scheduleCull],
  );
  /** Tell React how a gesture ended, so handles, guides and the zoom button match. */
  const settleView = useCallback(() => {
    const v = viewNow();
    if (!v) return;
    const z = v.scale / fit;
    if (z < ZOOM_SNAP) {
      applyView(zoomAround(v, fit, frameCentre(frame)));
      setViewZoom(1);
    } else setViewZoom(z);
  }, [viewNow, applyView, fit, frame, setViewZoom]);

  /** A pinch or a zoom animation is moving the stage: renders must leave the view alone. */
  const moving = useRef(false);
  const glideFrame = useRef(0);
  const glideTo = (target: View) => {
    const from = viewNow();
    if (!from) return;
    cancelAnimationFrame(glideFrame.current);
    const a = viewCentre(from, frame);
    const b = viewCentre(target, frame);
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 240;
    const start = performance.now();
    moving.current = true;
    const step = (now: number) => {
      const t = ms ? clamp((now - start) / ms, 0, 1) : 1;
      const e = 1 - (1 - t) ** 3;
      const s = from.scale * (target.scale / from.scale) ** e;
      applyView(viewAt({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }, s, frame));
      if (t < 1) glideFrame.current = requestAnimationFrame(step);
      else endGlide();
    };
    glideFrame.current = requestAnimationFrame(step);
  };
  /** The canvas making room for the Layers panel. */
  const shift = useRef<Konva.Tween | null>(null);
  const stopShift = useCallback(() => {
    shift.current?.destroy();
    shift.current = null;
  }, []);
  useEffect(() => stopShift, [stopShift]);
  const endGlide = useCallback(() => {
    stopShift();
    cancelAnimationFrame(glideFrame.current);
    if (!moving.current) return;
    moving.current = false;
    settleView();
  }, [settleView, stopShift]);
  useEffect(() => () => cancelAnimationFrame(glideFrame.current), []);

  // The Layers list shows one slide. Only moving the canvas yourself changes which.
  const layersOpen = useEditorStore((s) => s.layersSlide !== null);
  /** Where the fitted canvas was before it made room for the Layers panel. */
  const beforeLayers = useRef<number | null>(null);
  /** You moved or zoomed the canvas yourself: that is the place to keep. */
  const takeOver = useCallback(() => {
    stopShift();
    beforeLayers.current = null;
  }, [stopShift]);
  const repin = useCallback(() => {
    takeOver();
    cull();
    const st = useEditorStore.getState();
    if (st.layersSlide !== null) st.setLayersSlide(st.viewSlide);
  }, [cull, takeOver]);
  useEffect(() => {
    const stage = stageRef.current;
    const x = beforeLayers.current;
    beforeLayers.current = null;
    if (!layersOpen) stopShift();
    if (layersOpen || x === null || !stage || zoom > 1) return;
    applyView({ x, y: stage.y(), scale: stage.scaleX() });
    transformerRef.current?.forceUpdate();
    // Only when the panel closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layersOpen]);

  useImperativeHandle(apiRef, () => ({
    toggleZoom: () => {
      const v = viewNow();
      if (!v || moving.current) return;
      takeOver();
      const b = groupId && pickedEls.length ? boundsBox(union(pickedEls.map((e) => e.box))) : doc.elements.find((e) => e.id === selectedId)?.box;
      const mid = b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : viewCentre(v, frame);
      const next = zoom > 1 ? 1 : b ? zoomForBox(b.w, b.h, fit, frame) : 2;
      if (focus || held) {
        // The view is held on the element: change the scale and let it stay there.
        centre.current = mid;
        setViewZoom(next);
      } else glideTo(clampView(viewAt(zoom > 1 ? viewCentre(v, frame) : mid, fit * next, frame), frame, canvas));
    },
    showAbove: (id, cover) => {
      const stage = stageRef.current;
      const pinned = useEditorStore.getState().layersSlide;
      const box = doc.elements.find((e) => e.id === id)?.box;
      if (!stage || !box || pinned === null || focus || held || moving.current) return;
      const b = boxBounds(box);
      // Only the part on the listed slide, so something that runs across them all can't pan you away.
      const minX = Math.max(b.minX, pinned * SLIDE_W);
      const maxX = Math.min(b.maxX, (pinned + 1) * SLIDE_W);
      const { x, y } = stage.position();
      const k = stage.scaleX();
      const dx = nudge(x + minX * k, x + maxX * k, VIEW_MARGIN.side, width - VIEW_MARGIN.side);
      const dy = nudge(y + b.minY * k, y + b.maxY * k, insetTop + 12, Math.max(insetTop + 60, height - cover - 12));
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      if (zoom <= 1) beforeLayers.current ??= x;
      centre.current = viewCentre({ x: x + dx, y: y + dy, scale: k }, frame);
      // Past where a swipe stops, if need be: the next swipe settles it again.
      stopShift();
      shift.current = new Konva.Tween({
        node: stage,
        x: x + dx,
        y: y + dy,
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.2,
        easing: Konva.Easings.EaseOut,
        onUpdate: scheduleCull,
        onFinish() {
          scheduleCull();
          transformerRef.current?.forceUpdate();
          stopShift();
        },
      });
      shift.current.play();
    },
    follow: (r) => {
      const stage = stageRef.current;
      if (!stage || !held) return;
      const { area } = held;
      const dx = nudge(r.left, r.right, area.left, area.right);
      const dy = nudge(r.top, r.bottom, area.top, area.bottom);
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      stage.position({ x: stage.x() + dx, y: stage.y() + dy });
      scheduleCull();
      stage.batchDraw();
    },
    showSlide: (slide) => {
      const v = viewNow();
      if (!v || focus || held || moving.current) return;
      glideTo(clampView(viewAt({ x: (slide + 0.5) * SLIDE_W, y: viewCentre(v, frame).y }, v.scale, frame), frame, canvas));
    },
    reveal: (id) => {
      const v = viewNow();
      const box = doc.elements.find((e) => e.id === id)?.box;
      if (!v || !box || focus || held || moving.current) return;
      const b = boxBounds(box);
      const { x0, x1 } = visibleRange(v.x, width, v.scale, 0);
      if (b.minX >= x0 && b.maxX <= x1) return;
      glideTo(clampView(viewAt({ x: (b.minX + b.maxX) / 2, y: viewCentre(v, frame).y }, v.scale, frame), frame, canvas));
    },
  }));

  /** The scale the view was last placed at. */
  const placedScale = useRef(0);
  // Keep the view valid when the screen size, scale or slide count changes.
  const savedX = useRef<number | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const cull = cullRef.current;
    if (moving.current) {
      // React may just have put its own, older scale back.
      cull();
      return;
    }
    if (focus) {
      savedX.current ??= stage.x();
      placedScale.current = scale;
      stage.position({ x: focus.x, y: focus.y });
      cull();
      transformerRef.current?.forceUpdate();
      stage.batchDraw();
      return;
    }
    const rescaled = placedScale.current !== scale;
    placedScale.current = scale;
    if (held) {
      savedX.current ??= stage.x();
      const { box: b, area } = held;
      // The Zoom button was used: put the element in the middle of the free space first.
      if (rescaled) {
        stage.position({
          x: (area.left + area.right) / 2 - ((b.minX + b.maxX) / 2) * scale,
          y: (area.top + area.bottom) / 2 - ((b.minY + b.maxY) / 2) * scale,
        });
      }
      const { x, y } = stage.position();
      stage.position({
        x: x + nudge(x + b.minX * scale, x + b.maxX * scale, area.left, area.right),
        y: y + nudge(y + b.minY * scale, y + b.maxY * scale, area.top, area.bottom),
      });
      cull();
      transformerRef.current?.forceUpdate();
      stage.batchDraw();
      return;
    }
    const fresh = positionedDoc.current !== doc.id;
    positionedDoc.current = doc.id;
    const x = fresh ? VIEW_MARGIN.side : (savedX.current ?? stage.x());
    savedX.current = null;
    // Fitted, the place along the slides is kept; zoomed in, the point in the middle.
    const next = zoom > 1 && !fresh ? viewAt(centre.current, scale, frame) : { x, y: 0, scale };
    const v = clampView(next, frame, canvas);
    stage.position({ x: v.x, y: v.y });
    cull();
    transformerRef.current?.forceUpdate();
    stage.batchDraw();
  }, [frame, canvas, scale, zoom, doc.id, stageRef, focus, held]);

  // Re-cull after every document change (elements moved, slides added).
  useEffect(() => {
    cull();
    contentRef.current?.batchDraw();
  }, [cull]);

  const dragBound = useCallback(
    (pos: Konva.Vector2d) => {
      const v = clampView({ ...pos, scale }, frame, canvas);
      return { x: v.x, y: v.y };
    },
    [scale, frame, canvas],
  );

  const wheelEnd = useRef(0);
  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    const v = viewNow();
    if (!v) return;
    e.evt.preventDefault();
    if (focus || held || moving.current) return;
    takeOver();
    const { deltaX, deltaY } = e.evt;
    if (e.evt.ctrlKey || e.evt.metaKey) {
      const at = stageRef.current?.getPointerPosition() ?? frameCentre(frame);
      // A mouse wheel moves in steps of about 100, a trackpad pinch in steps of a few.
      const by = Math.exp(-clamp(deltaY, -50, 50) * 0.006);
      applyView(zoomAround(v, clamp(v.scale * by, fit, fit * MAX_ZOOM), at));
      window.clearTimeout(wheelEnd.current);
      wheelEnd.current = window.setTimeout(settleView, 150);
      return;
    }
    if (zoom > 1) applyView({ ...v, x: v.x - deltaX, y: v.y - deltaY });
    else applyView({ ...v, x: v.x - (Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY) });
    repin();
  };
  useEffect(() => () => window.clearTimeout(wheelEnd.current), []);

  // ----- snapping guides (drawn imperatively during a drag) -----
  const showGuides = useCallback(
    (xs: number[], ys: number[], gaps: GapMark[] = []) => {
      const g = guidesRef.current;
      if (!g) return;
      g.destroyChildren();
      const px = 1 / scale;
      for (const x of xs) {
        g.add(new Konva.Line({ points: [x, -20 * px, x, canvasH + 20 * px], stroke: GUIDE, strokeWidth: px, listening: false }));
      }
      for (const yy of ys) {
        g.add(new Konva.Line({ points: [-20 * px, yy, canvasW + 20 * px, yy], stroke: GUIDE, strokeWidth: px, listening: false }));
      }
      for (const gap of gaps) g.add(gapMark(gap, px));
      g.getLayer()?.batchDraw();
    },
    [scale, canvasW, canvasH],
  );

  /** What to snap to stays as it is for a whole drag. */
  const targets = useRef<{ doc: typeof doc; along: Element[]; to: SnapTargets } | null>(null);
  const snapKey = useRef("");
  const onDragSnap = useCallback(
    (node: Konva.Node, el: Element) => {
      // What is picked with it snaps as one, and comes along.
      const along = mates.some((m) => m.id === el.id) ? mates : [el];
      const from = { x: el.box.x + el.box.w / 2, y: el.box.y + el.box.h / 2 };
      const all = along.length > 1 ? boundsBox(union(along.map((m) => m.box))) : el.box;
      const box = { ...all, x: all.x + node.x() - from.x, y: all.y + node.y() - from.y };
      if (targets.current?.doc !== doc || targets.current.along[0] !== along[0] || targets.current.along.length !== along.length) {
        targets.current = { doc, along, to: snapTargets(doc, along.map((m) => m.id)) };
      }
      const r = snapBox(box, targets.current.to, SNAP_PX / scale);
      if (r.dx || r.dy) node.position({ x: node.x() + r.dx, y: node.y() + r.dy });
      const d = { x: node.x() - from.x, y: node.y() - from.y };
      for (const { id, box: b } of along) {
        if (id !== el.id) contentRef.current?.findOne(`#${id}`)?.position({ x: b.x + b.w / 2 + d.x, y: b.y + b.h / 2 + d.y });
      }
      marksRef.current?.position(d);
      // A tick when a guide first appears, not on every move while snapped.
      const on = [...r.guidesX.map((v) => `x${v}`), ...r.guidesY.map((v) => `y${v}`), ...r.gaps.map((v) => `${v.axis}${Math.round(v.to - v.from)}`)];
      const key = on.join();
      if (key && key !== snapKey.current) tick(6);
      snapKey.current = key;
      showGuides(r.guidesX, r.guidesY, r.gaps);
    },
    [doc, scale, showGuides, mates],
  );

  /** Set while a drag that turned out to be a pinch is taken back. */
  const undoDrag = useRef(false);
  const picking = picked.length > 0;
  const tapItem = useEditorStore((s) => s.tapItem);
  const enterGroup = useEditorStore((s) => s.enterGroup);
  const onSelect = useCallback((id: string) => (copying ? onTakeStyle(id) : tapItem(id)), [copying, onTakeStyle, tapItem]);
  const onDragBegin = useCallback(
    (id: string) => {
      if (!useEditorStore.getState().picked.includes(id)) tapItem(id);
      setDraggingId(id);
    },
    [tapItem],
  );
  /** A box let go off the canvas is brought back, even to where it was: then React leaves the node where it is. */
  const showKept = useCallback((id: string) => {
    const box = useEditorStore.getState().doc.elements.find((e) => e.id === id)?.box;
    if (box) contentRef.current?.findOne(`#${id}`)?.position({ x: box.x + box.w / 2, y: box.y + box.h / 2 });
    transformerRef.current?.forceUpdate();
  }, []);
  const onCommitMove = useCallback(
    (id: string, x: number, y: number) => {
      setDraggingId(null);
      showGuides([], []);
      marksRef.current?.position({ x: 0, y: 0 });
      if (undoDrag.current) return;
      const from = mates.find((m) => m.id === id)?.box;
      if (!from || mates.length < 2) {
        commitBox(id, { x, y });
        showKept(id);
        return;
      }
      const moved = new Map(mates.map((m) => [m.id, { ...m.box, x: round(m.box.x + x - from.x), y: round(m.box.y + y - from.y) }]));
      commitBoxes(keepTogether(moved, useEditorStore.getState().doc));
      for (const m of mates) showKept(m.id);
    },
    [commitBox, commitBoxes, mates, showGuides, showKept],
  );
  const onCommitFill = useCallback((id: string, fill: PhotoFill) => commitFill(id, fill), [commitFill]);
  const onCommitFit = useCallback((id: string, fit: PhotoFit) => commitFit(id, fit), [commitFit]);
  const onEnterCrop = useCallback((id: string) => !copying && !enterGroup(id) && !picking && setCropId(id), [copying, enterGroup, picking, setCropId]);
  const onEditText = useCallback((id: string) => !copying && !enterGroup(id) && !picking && setEditingText(id), [copying, enterGroup, picking, setEditingText]);
  const onEnter = useCallback((id: string) => void enterGroup(id), [enterGroup]);

  // A template's own photo is adjusted while selected. What you can move, only in crop mode.
  const swapId = useEditorStore((s) => s.swapId);
  const adjustId = cropId ?? (!selected || selected.locked || isMovable(selected, mode) || swapId ? null : selectedId);

  const handlers = useMemo<EditorHandlers>(
    () => ({
      selectedId,
      picked,
      grouped: !!groupId,
      still: !!copying,
      adjustId,
      onSelect,
      onEnter,
      onDragBegin,
      onCommitMove,
      onFrameTap,
      onCommitFill,
      onCommitFit,
      onEnterCrop,
      onDragSnap,
      onEditText,
      editingTextId,
      mode,
    }),
    [selectedId, picked, groupId, copying, adjustId, onSelect, onEnter, onDragBegin, onCommitMove, onFrameTap, onCommitFill, onCommitFit, onEnterCrop, onDragSnap, onEditText, editingTextId, mode],
  );

  const transformable = free && !swapId && cropId !== selectedId && editingTextId !== selectedId;

  // Attach the transformer to the selected node, if that can be moved.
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
    if (!tr || !node) return;
    const anchor = tr.getActiveAnchor();
    if (anchor === "rotater") showTurn(turnOf(node, node.rotation() % 90 === 0));
    if (selected?.kind !== "text") return;
    if (anchor !== "middle-left" && anchor !== "middle-right") return;
    const text = node.findOne<Konva.Text>("Text");
    if (!text) return;
    const w = Math.max(40, text.width() * node.scaleX());
    node.scale({ x: 1, y: 1 });
    node.offsetX(w / 2);
    text.width(w);
  };

  const onTransformEnd = () => {
    showTurn(null);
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
        box: keepOnCanvas({ x: round(cx - w / 2), y: round(cy - sized.box.h / 2), w, h: sized.box.h, rotation }, doc),
      });
      showKept(selected.id);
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
    showKept(selected.id);
  };

  const isLine = selected?.kind === "shape" && selected.shape === "line";
  const isText = selected?.kind === "text";

  // A short text box drops the corner handles that would crowd its letters.
  const textCorners =
    selected?.kind === "text" && transformable
      ? cornerHandles(selected.box.h, scale)
      : [];

  // ----- two fingers: resize and rotate what is selected, or zoom and move the canvas -----
  // What is selected decides, wherever the fingers are, so small things stay easy to pinch.
  const pinch = useRef<{
    pointers: Map<number, { x: number; y: number }>;
    /** The two fingers of the pinch; a third is ignored. */
    ids?: [number, number];
    element?: { node: Konva.Node; dist: number; scale: number; turn: ReturnType<typeof startTurn> };
    canvas?: { dist: number; mid: { x: number; y: number }; view: View };
    /** What was selected, and whether the canvas could be pinched, when the first finger landed. */
    first: { at: number; selectedId: string | null; picked: string[]; groupId: string | null; canZoom: boolean; added?: Box; onAdded?: boolean };
  }>({ pointers: new Map(), first: { at: 0, selectedId: null, picked: [], groupId: null, canZoom: false } });
  const transformEndRef = useRef<() => void>(() => {});
  const isLineRef = useRef(false);
  isLineRef.current = isLine;
  /** The canvas swipes, except while the view is held on one element. */
  const pannable = !focus && !held;
  // A selected photo in a template takes the pinch itself (PhotoFrameNode).
  const pinchesItself = !!selectedId && (free || (!swapId && !selected?.locked && !!fills[selectedId]));
  /** The selected item you added to a template: only fingers on it move or resize it. */
  const added = mode === "template" && transformable && selected ? selected : undefined;
  /** What the gesture listeners below need from the latest render. */
  /** The same, and the template's own words: a drag from inside its box moves it. */
  const grab = added ?? (mode === "template" && selected && isMovable(selected, mode) && !swapId && editingTextId !== selectedId ? selected : undefined);
  const now = useRef({ pannable, canZoom: false, fit, applyView, settleView, endGlide, select, doc, repin, added, grab, canPick: false, mode, pick });
  now.current = { pannable, canZoom: pannable && !pinchesItself, fit, applyView, settleView, endGlide, select, doc, repin, added, grab, canPick: pannable && !swapId && !copying, mode, pick };
  /** The fingers of a canvas pinch are still down, or just lifted: ignore the taps they cause. */
  const ignoreTaps = useRef(false);

  useEffect(() => {
    const stage = stageRef.current;
    const el = stage?.container();
    if (!stage || !el) return;
    const p = pinch.current;
    let wakeTimer = 0;
    const node = () => transformerRef.current?.nodes()[0];
    const geometry = () => {
      const [a, b] = (p.ids ?? []).map((id) => p.pointers.get(id)!);
      const box = el.getBoundingClientRect();
      return {
        dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
        angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
        mid: { x: (a.x + b.x) / 2 - box.left, y: (a.y + b.y) / 2 - box.top },
      };
    };
    const wake = () => {
      window.clearTimeout(wakeTimer);
      if (!ignoreTaps.current) return;
      ignoreTaps.current = false;
      stage.listening(true);
      stage.draggable(now.current.pannable);
      stage.batchDraw();
    };
    /** The first finger may have begun to move something before the second landed: put it back. */
    const takeBackDrag = () => {
      undoDrag.current = true;
      for (const n of contentRef.current?.getChildren((c) => c.draggable()) ?? []) {
        const moved = n.isDragging();
        // Switching it off also drops a drag that is waiting for the finger to move.
        n.draggable(false);
        n.draggable(true);
        // What is picked by now has moved along with it: dragging one of a group picks the group.
        const box = (moved || useEditorStore.getState().picked.includes(n.id())) && now.current.doc.elements.find((e) => e.id === n.id())?.box;
        if (box) n.position({ x: box.x + box.w / 2, y: box.y + box.h / 2 });
      }
      undoDrag.current = false;
      const st = useEditorStore.getState();
      if (st.picked !== p.first.picked || st.selectedId !== p.first.selectedId) st.reselect(p.first);
    };
    const canvasPoint = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: (e.clientX - r.left - stage.x()) / stage.scaleX(), y: (e.clientY - r.top - stage.y()) / stage.scaleY() };
    };
    // ----- selecting several: hold, then draw a box; or Shift with a mouse -----
    type Area = {
      pointer: number;
      /** Where it began, on the screen and on the canvas. */
      x: number;
      y: number;
      from: { x: number; y: number };
      /** What was selected before, and what is under the finger. */
      was: { selectedId: string | null; picked: string[]; groupId: string | null };
      base: string[];
      hit?: string;
      held: boolean;
      rect?: Konva.Rect;
    };
    let area: Area | undefined;
    let hold: { pointer: number; x: number; y: number; timer: number } | undefined;
    const dropHold = () => {
      window.clearTimeout(hold?.timer);
      hold = undefined;
    };
    /** The item a tap here would reach; null on a handle. */
    const itemAt = (e: { clientX: number; clientY: number }): string | undefined | null => {
      const r = el.getBoundingClientRect();
      const hit = stage.getIntersection({ x: e.clientX - r.left, y: e.clientY - r.top });
      if (!hit) return undefined;
      if (hit.findAncestors("Transformer").length) return null;
      const ids = new Set(now.current.doc.elements.map((d) => d.id));
      return hit.findAncestors((n: Konva.Node) => ids.has(n.id()))[0]?.id();
    };
    const startArea = (e: PointerEvent, held: boolean) => {
      const st = useEditorStore.getState();
      const hit = itemAt(e);
      if (hit === null) return;
      if (held) {
        // Something already moves, or the finger rests on what it can move.
        if (stage.isDragging() || contentRef.current?.getChildren((n) => n.isDragging()).length) return;
        const at = canvasPoint(e);
        const own = st.doc.elements.find((d) => d.id === st.selectedId)?.box;
        if ((own && inBox(own, at)) || (hit && st.picked.includes(hit))) return;
        takeBackDrag();
      }
      // From here on this finger is ours: Konva hears of it again once it is up.
      stage.stopDrag();
      stage.draggable(false);
      stage.listening(false);
      ignoreTaps.current = true;
      window.clearTimeout(wakeTimer);
      const base = st.picked.length ? st.picked : st.selectedId ? [st.selectedId] : [];
      area = { pointer: e.pointerId, x: e.clientX, y: e.clientY, from: canvasPoint(e), was: { selectedId: st.selectedId, picked: st.picked, groupId: st.groupId }, base, hit, held };
      setDrawing(true);
      if (!held) return;
      tick();
      // Shown at once. Drawing a box takes it back, unless the box takes it.
      if (hit) now.current.pick([...base, hit]);
    };
    const moveArea = (e: PointerEvent) => {
      if (!area || area.pointer !== e.pointerId) return;
      if (!area.rect) {
        if (Math.hypot(e.clientX - area.x, e.clientY - area.y) < DRAG_SLOP_PX) return;
        const px = 1 / stage.scaleX();
        area.rect = new Konva.Rect({ fill: "rgba(61,90,254,0.12)", stroke: SELECT, strokeWidth: 1.5 * px, dash: [6 * px, 5 * px], listening: false });
        guidesRef.current?.add(area.rect);
      }
      const to = canvasPoint(e);
      const { from, base } = area;
      const b = { minX: Math.min(from.x, to.x), maxX: Math.max(from.x, to.x), minY: Math.min(from.y, to.y), maxY: Math.max(from.y, to.y) };
      area.rect.setAttrs({ x: b.minX, y: b.minY, width: b.maxX - b.minX, height: b.maxY - b.minY });
      area.rect.getLayer()?.batchDraw();
      const taken = now.current.doc.elements.filter((d) => isMovable(d, now.current.mode) && takenBy(b, d.box)).map((d) => d.id);
      const next = [...new Set([...base, ...taken])];
      if (next.join() !== useEditorStore.getState().picked.join()) now.current.pick(next);
    };
    /** The finger is up. Or taken away: then everything is as it was. */
    const endArea = (keep: boolean) => {
      if (!area) return;
      const { rect, hit, held, base, was } = area;
      area = undefined;
      setDrawing(false);
      rect?.destroy();
      guidesRef.current?.getLayer()?.batchDraw();
      const { elements } = now.current.doc;
      if (!keep) useEditorStore.getState().reselect(was);
      else if (rect) {
        // A box around nothing new: one item, or a group, stays simply selected.
        const { length } = useEditorStore.getState().picked;
        if (was.groupId ? length === base.length : was.selectedId && length === 1) useEditorStore.getState().reselect(was);
      } else if (!held && hit) now.current.pick(togglePicked(elements, base, hit));
    };
    const armHold = (e: PointerEvent) => {
      dropHold();
      if (!now.current.canPick) return;
      hold = {
        pointer: e.pointerId, x: e.clientX, y: e.clientY,
        timer: window.setTimeout(() => {
          dropHold();
          if (now.current.canPick && p.pointers.size === 1) startArea(e, true);
        }, HOLD_MS),
      };
    };
    // A drag from inside the selected item moves it even when a piece of the
    // template is in front, which would otherwise scroll the canvas.
    let behind: { id: string; pointer: number; x: number; y: number } | undefined;
    const letGo = () => {
      if (!behind) return;
      behind = undefined;
      stage.draggable(now.current.pannable);
    };
    const armBehind = (e: PointerEvent) => {
      const { grab } = now.current;
      if (!grab || e.button !== 0 || !inBox(grab.box, canvasPoint(e))) return;
      const node = contentRef.current?.findOne(`#${grab.id}`);
      const r = el.getBoundingClientRect();
      const hit = stage.getIntersection({ x: e.clientX - r.left, y: e.clientY - r.top });
      // On the item itself, or on a handle, Konva does it.
      if (!node || hit?.findAncestors("Transformer").length || (hit && (node as Konva.Group).isAncestorOf(hit))) return;
      behind = { id: grab.id, pointer: e.pointerId, x: e.clientX, y: e.clientY };
      stage.draggable(false); // before Konva sees this finger
    };
    const moveBehind = (e: PointerEvent) => {
      if (behind?.pointer !== e.pointerId || Math.hypot(e.clientX - behind.x, e.clientY - behind.y) < DRAG_SLOP_PX) return;
      contentRef.current?.findOne(`#${behind.id}`)?.startDrag();
      behind = undefined;
    };
    const onDown = (e: PointerEvent) => {
      now.current.endGlide();
      letGo(); // a second finger is a pinch
      dropHold();
      if (area) {
        endArea(false);
        wake();
      }
      if (e.pointerType !== "touch" && e.shiftKey && e.button === 0 && now.current.canPick) return startArea(e, false);
      if (p.pointers.size === 0 || e.pointerType !== "touch") armBehind(e);
      if (e.pointerType !== "touch") return;
      if (p.pointers.size === 0) {
        wake();
        const { selectedId, picked, groupId } = useEditorStore.getState();
        p.first = { at: e.timeStamp, selectedId, picked, groupId, canZoom: now.current.canZoom, added: now.current.added?.box };
      }
      const { added } = p.first;
      if (added) {
        // With a margin that keeps a tiny item as easy to hit as a button.
        const k = stage.scaleX();
        const margin = (size: number) => Math.max(PINCH_MARGIN_PX, PINCH_MIN_PX / 2 - (size * k) / 2) / k;
        p.first.onAdded ||= inBox(added, canvasPoint(e), margin(added.w), margin(added.h));
      }
      p.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (p.pointers.size === 1) armHold(e);
      if (p.pointers.size !== 2) return;
      p.ids = [...p.pointers.keys()] as [number, number];
      const g = geometry();
      const early = e.timeStamp - p.first.at < PINCH_GRACE_MS;
      const movingItem = !!contentRef.current?.getChildren((n) => n.isDragging()).length;
      const away = !!added && !p.first.onAdded;
      const canvasPinch = (p.first.canZoom || (away && now.current.pannable)) && (early || !movingItem);
      const n = early && p.first.selectedId ? contentRef.current?.findOne(`#${p.first.selectedId}`) : node();
      // Nothing to pinch, or a template photo, which handles its own.
      if (!canvasPinch && (away || !n || !node())) return;
      if (canvasPinch || early) takeBackDrag();
      else n?.stopDrag();
      stage.stopDrag();
      stage.draggable(false);
      // Nothing else on the canvas should react to these fingers until they are all up.
      stage.listening(false);
      ignoreTaps.current = true;
      if (canvasPinch) {
        moving.current = true;
        p.canvas = { dist: g.dist, mid: g.mid, view: { x: stage.x(), y: stage.y(), scale: stage.scaleX() } };
      } else if (n) {
        p.element = { node: n, dist: g.dist, scale: n.scaleX(), turn: startTurn(n.rotation(), g.angle) };
      }
    };
    const onMove = (e: PointerEvent) => {
      moveBehind(e);
      if (hold?.pointer === e.pointerId && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) >= DRAG_SLOP_PX) dropHold();
      moveArea(e);
      if (!p.pointers.has(e.pointerId)) return;
      p.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!p.ids?.includes(e.pointerId) || (!p.canvas && !p.element)) return;
      e.preventDefault();
      const g = geometry();
      if (p.canvas) {
        const { fit, applyView } = now.current;
        const s = clamp((p.canvas.view.scale * g.dist) / p.canvas.dist, fit, fit * MAX_ZOOM);
        applyView(zoomAround(p.canvas.view, s, p.canvas.mid, g.mid));
        return;
      }
      if (!p.element) return;
      const n = p.element.node;
      const k = Math.max(0.05, (p.element.scale * g.dist) / p.element.dist);
      // Lines only get longer or shorter; everything else scales evenly.
      n.scale({ x: k, y: isLineRef.current ? 1 : k });
      const turn = p.element.turn(g.angle);
      n.rotation(turn.rotation);
      if (turn.turning) showTurn(turnOf(n, turn.caught));
      transformerRef.current?.forceUpdate();
      n.getLayer()?.batchDraw();
    };
    const onUp = (e: PointerEvent) => {
      if (behind?.pointer === e.pointerId) letGo();
      if (hold?.pointer === e.pointerId) dropHold();
      if (area?.pointer === e.pointerId) {
        endArea(e.type === "pointerup");
        if (e.pointerType !== "touch") wakeTimer = window.setTimeout(wake, 60);
      }
      if (!p.pointers.delete(e.pointerId)) return;
      if (p.ids?.includes(e.pointerId)) {
        p.ids = undefined;
        if (p.canvas) {
          p.canvas = undefined;
          moving.current = false;
          now.current.settleView();
          now.current.repin();
        } else if (p.element) {
          p.element = undefined;
          showTurn(null);
          transformEndRef.current();
        }
      }
      // After the canvas has seen this finger lift, so it doesn't count as a tap.
      if (p.pointers.size === 0 && ignoreTaps.current) wakeTimer = window.setTimeout(wake, 60);
    };
    // A phone may answer a long press with a menu of its own.
    const onMenu = (e: Event) => {
      if (p.pointers.size > 0) e.preventDefault();
    };
    el.addEventListener("contextmenu", onMenu);
    el.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.clearTimeout(wakeTimer);
      dropHold();
      showTurn(null);
      el.removeEventListener("contextmenu", onMenu);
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
        if (e.target !== e.target.getStage()) return;
        const v = viewNow();
        if (v) centre.current = viewCentre(v, frame);
        scheduleCull();
      }}
      onDragEnd={(e) => {
        if (e.target === e.target.getStage()) repin();
      }}
      onWheel={handleWheel}
      onPointerClick={(e) => {
        // Konva reports a tap on a handle as one on nothing.
        if (e.target === e.target.getStage() && !ignoreTaps.current && !Konva.isTransforming() && !copying) select(null);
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
              ? [...textCorners, "middle-left", "middle-right"]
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
        {mates.length > 1 && (
          <PickedHandles els={mates} layerRef={contentRef} visible={(!layersOpen || !!groupId) && !draggingId && !drawing} anchorStyleFunc={touchAnchor} onResizing={setResizing} />
        )}
      </Layer>
      <Layer listening={false}>
        <SlideGuides slideCount={doc.slideCount} height={canvasH} scale={scale} />
        <Group ref={guidesRef} />
        {/* The text field being typed in draws its own, as it grows. */}
        {selected && !transformable && draggingId !== selected.id && editingTextId !== selected.id && (
          <SelectionOutline box={selected.box} scale={scale} />
        )}
        <Group ref={marksRef}>
          {/* A group has the box with the handles, which is away while it moves. */}
          {groupId
            ? draggingId && pickedEls.length > 0 && <SelectionOutline box={boundsBox(union(pickedEls.map((e) => e.box)))} scale={scale} />
            : !resizing && <PickedMarks boxes={pickedEls.map((e) => e.box)} scale={scale} ticks={layersOpen || drawing || mates.length < 2} />}
          <PickedMarks boxes={alike.map((e) => e.box)} scale={scale} ticks />
        </Group>
        {swapId && <SwapBadges boxes={doc.elements.filter((e) => e.kind === "photoFrame" && !e.locked && e.id !== swapId).map((e) => e.box)} scale={scale} />}
        <TurnGrid stageRef={stageRef} frame={frame} />
      </Layer>
    </Stage>
  );
}

/** A space that equals another: a line across it, with its width. */
function gapMark({ axis, from, to, at }: GapMark, px: number) {
  const g = new Konva.Group({ listening: false });
  const across = axis === "x";
  const line = (a: number, b: number, off: number, end: number) =>
    g.add(new Konva.Line({ points: across ? [a, at + off, b, at + end] : [at + off, a, at + end, b], stroke: GUIDE, strokeWidth: 1.5 * px }));
  line(from, to, 0, 0);
  for (const side of [from, to]) line(side, side, -5 * px, 5 * px);
  const text = new Konva.Text({ text: String(Math.round(to - from)), fontSize: 11, fontStyle: "600", fontFamily: "Hanken Grotesk, system-ui, sans-serif", fill: "#ffffff" });
  const [w, h] = [Math.max(20, text.width() + 12), 18];
  text.position({ x: (w - text.width()) / 2, y: (h - text.height()) / 2 + 0.5 });
  const mid = (from + to) / 2;
  const pill = new Konva.Group({ x: across ? mid : at, y: across ? at : mid, offsetX: w / 2, offsetY: h / 2, scaleX: px, scaleY: px });
  pill.add(new Konva.Rect({ width: w, height: h, cornerRadius: h / 2, fill: GUIDE }), text);
  return g.add(pill);
}

/** A whole item being turned: the grid stays straight and the item turns against it. */
function turnOf(node: Konva.Node, caught: boolean) {
  const w = node.offsetX() * 2 * node.scaleX();
  const h = node.offsetY() * 2 * node.scaleY();
  const box = { x: node.x() - w / 2, y: node.y() - h / 2, w, h, rotation: 0 };
  return { box, angle: Math.round(normalizeAngle(node.rotation())), caught };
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
