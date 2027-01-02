import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, Group, Image as KImage, Path, Rect, Text } from "react-konva";
import type Konva from "konva";
import { clampFill, fillPlacement, resetFill } from "../model/photoFit";
import { isFree, MARK, photoArea } from "../model/shapes";
import type { FontRef, PhotoFill, PhotoHolder, TextElement } from "../model/types";
import { useFontReady } from "../fonts/loadFonts";
import { wallClock } from "../photos/exifDate";
import { isPhotoLook, lookId } from "../photos/looks";
import { useEditorHandlers } from "./editorContext";
import { Letters } from "./Letters";
import { FrameOverlay } from "./FilmOverlay";
import { clipOutline, InsideBorder, OutlinePaint, shadowPaint, type OutlineOf } from "./Outline";
import { useFrameCache } from "./useFrameCache";
import { usePhotoImage, usePictureStyle } from "./PhotoSource";
import { showTurn, startTurn } from "./turning";

const PLACEHOLDER_FILL = "#d8d2c6";
const PLACEHOLDER_INK = "#8c8577";
const GREY_FILL = "#a3a7b0";
const PLAIN_FONT: FontRef = { family: "Inter", weight: 400, style: "normal" };
const TAP_SLOP_PX = 8;
const DOUBLE_TAP_MS = 320;

type Props = { el: PhotoHolder; fill?: PhotoFill };

/**
 * A photo frame: the photo clipped to the frame shape, with shadow behind and
 * border on top (PLAN.md §6.4). Or a photo in the letters of a text, which are
 * cut out of it last, over its look.
 *
 * Gestures (while the frame is being adjusted: a template's own frame when
 * selected, anything that can be moved only in crop mode):
 * drag to pan, pinch to zoom, two-finger rotate (held level until meant, see turning.ts), wheel to zoom, double-tap to reset.
 * Konva nodes are updated directly during a gesture; the store gets one commit
 * at the end (one undo step).
 */
export function PhotoFrameNode({ el, fill: fillProp }: Props) {
  const handlers = useEditorHandlers();
  const fill = useMemo(
    () => (el.kind !== "photo" ? fillProp : { blobId: el.blobId, takenAt: el.takenAt, ...el.fit }),
    [el, fillProp],
  );
  const look = isPhotoLook(el.look) ? el.look : undefined;
  const looked = usePhotoImage(look && fill ? lookId(fill.blobId, look) : undefined);
  // The plain photo stands in while its look is being made, and is let go of after.
  const plain = usePhotoImage(looked ? undefined : fill?.blobId);
  const image = looked ?? plain;
  // A stamp with no known date (a sample photo) shows today's.
  const [today] = useState(() => wallClock(Date.now()));
  const imageRef = useRef<Konva.Image>(null);
  // The whole photo, dimmed, outside the crop window: shows what is being cut.
  const ghostRef = useRef<Konva.Image>(null);
  const [gesturing, setGesturing] = useState(false);
  const { w, h, pad } = photoArea(el);
  const area = pad ? { ...el.box, w, h } : el.box;
  const words = el.kind === "text" ? el : undefined;
  const framed = el.kind === "text" ? undefined : el;
  const shape = el.kind === "photoFrame" ? el.shape : "rect";
  const radius =
    el.kind === "photoFrame" ? (el.shape === "rounded" ? (el.cornerRadius ?? 24) : 0) : (framed?.cornerRadius ?? 0);
  const outline: OutlineOf = { shape, w, h, radius, path: el.kind === "photoFrame" ? el.svgPath : undefined };
  const active = !!handlers && handlers.adjustId === el.id && !!fill && !!image;
  const exportMode = !handlers;
  /** Cropped in crop mode, with the whole photo in view: all but a template's own frame. */
  const boxed = !!handlers && (!!words || isFree(el, handlers.mode));
  const style = usePictureStyle();

  const commit = (f: PhotoFill) => {
    if (!handlers) return;
    if (el.kind !== "photo") handlers.onCommitFill(el.id, f);
    else handlers.onCommitFit(el.id, { zoom: f.zoom, offsetX: f.offsetX, offsetY: f.offsetY, rotation: f.rotation });
  };

  // Live fill during a gesture; reset whenever the committed fill changes.
  const live = useRef<PhotoFill | undefined>(fill);
  useEffect(() => {
    live.current = fill;
  }, [fill]);

  const apply = (f: PhotoFill) => {
    const node = imageRef.current;
    if (!node || !image) return;
    const p = fillPlacement(f, w, h, image.width, image.height);
    for (const n of [node, ghostRef.current]) {
      if (!n) continue;
      n.position({ x: p.x, y: p.y });
      n.scale({ x: p.scale, y: p.scale });
      n.rotation(p.rotation);
    }
    node.getLayer()?.batchDraw();
  };

  // A side handle wraps the words anew before the box changes: the photo goes along.
  const paperRef = useRef<Konva.Rect>(null);
  const [lettersNode, lettersRef] = useState<Konva.Text | null>(null);
  useEffect(() => {
    if (!lettersNode || !image || !fill) return;
    lettersNode.on("widthChange.photo", () => {
      const [lw, lh] = [lettersNode.width() + 2 * pad, lettersNode.height() + 2 * pad];
      paperRef.current?.size({ width: lw, height: lh });
      const p = fillPlacement(clampFill(fill, lw, lh, image.width, image.height), lw, lh, image.width, image.height);
      imageRef.current?.position({ x: p.x, y: p.y }).scale({ x: p.scale, y: p.scale });
    });
    return () => {
      lettersNode.off("widthChange.photo");
    };
  }, [lettersNode, image, fill, pad]);

  const clamp = (f: PhotoFill) => (image ? clampFill(f, w, h, image.width, image.height) : f);

  // ----- pointer gestures -----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const base = useRef<{ fill: PhotoFill; pts: { x: number; y: number }[]; turn?: ReturnType<typeof startTurn> } | null>(null);
  const moved = useRef(false);
  const downAt = useRef(0);
  const lastTap = useRef(0);

  const rebase = () => {
    // The grid is only for two fingers; one lifting ends the turn.
    showTurn(null);
    if (!live.current) return;
    const pts = [...pointers.current.values()];
    const turn = pts.length >= 2 ? startTurn(live.current.rotation, fingerAngle(pts)) : undefined;
    base.current = { fill: live.current, pts, turn };
  };

  /** Screen delta → frame-local delta in rpx (undo stage scale and frame rotation). */
  const toLocal = (dx: number, dy: number) => {
    const scale = imageRef.current?.getStage()?.scaleX() ?? 1;
    const t = (-el.box.rotation * Math.PI) / 180;
    return {
      x: (dx * Math.cos(t) - dy * Math.sin(t)) / scale,
      y: (dx * Math.sin(t) + dy * Math.cos(t)) / scale,
    };
  };

  useEffect(() => {
    if (!active) return;
    const onMove = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId) || !base.current) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = [...pointers.current.values()];
      const b = base.current;
      let next: PhotoFill;
      if (now.length >= 2 && b.pts.length >= 2 && b.turn) {
        const [a0, a1] = b.pts;
        const [n0, n1] = now;
        const d0 = Math.hypot(a1.x - a0.x, a1.y - a0.y) || 1;
        const d1 = Math.hypot(n1.x - n0.x, n1.y - n0.y);
        const turn = b.turn(fingerAngle(now));
        if (turn.turning) showTurn({ box: el.box, angle: Math.round(turn.rotation), caught: turn.caught });
        const mid = toLocal((n0.x + n1.x - a0.x - a1.x) / 2, (n0.y + n1.y - a0.y - a1.y) / 2);
        next = {
          ...b.fill,
          zoom: b.fill.zoom * (d1 / d0),
          rotation: turn.rotation,
          offsetX: b.fill.offsetX + mid.x / w,
          offsetY: b.fill.offsetY + mid.y / h,
        };
      } else {
        const d = toLocal(now[0].x - b.pts[0].x, now[0].y - b.pts[0].y);
        next = { ...b.fill, offsetX: b.fill.offsetX + d.x / w, offsetY: b.fill.offsetY + d.y / h };
      }
      const first = b.pts[0];
      if (Math.hypot(now[0].x - first.x, now[0].y - first.y) > TAP_SLOP_PX || now.length > 1) moved.current = true;
      live.current = clamp(next);
      apply(live.current);
    };
    const onUp = (e: PointerEvent) => {
      if (!pointers.current.delete(e.pointerId)) return;
      if (pointers.current.size > 0) {
        rebase();
        return;
      }
      base.current = null;
      showTurn(null);
      setGesturing(false);
      if (!moved.current && Date.now() - downAt.current < 500) {
        const now = Date.now();
        if (now - lastTap.current < DOUBLE_TAP_MS && fill) {
          lastTap.current = 0;
          const reset = resetFill(fill);
          live.current = reset;
          apply(reset);
          commit(reset);
        } else {
          lastTap.current = now;
        }
        return;
      }
      if (live.current) commit(live.current);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      // Also runs on each step of the Straighten slider, whose grid has to stay.
      if (pointers.current.size > 0) showTurn(null);
      pointers.current.clear();
      base.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, fill, image, w, h, el.box.rotation]);

  const fontReady = useFontReady(words?.font ?? PLAIN_FONT);
  // Blend modes and glow are slow to draw again on every step of a swipe.
  const date = framed?.stamp && fill ? (fill.takenAt ?? today) : undefined;
  const cached = useFrameCache(
    !exportMode && !active && !!looked === !!look && !!image && (!!look || date !== undefined || !!words),
    area, [image, fill, look, el.leak, date, radius, shape, el.box.rotation, framed?.border?.width, ...lettersKey(words, fontReady)],
    // Fine grain is exact at rest: its quick copy is only for swiping. So are letters.
    !!words || (look !== "flash" && look !== "sunburn" && look !== "movie"),
  );

  const onPointerDown = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (!active) return;
    e.cancelBubble = true;
    if (pointers.current.size === 0) {
      moved.current = false;
      downAt.current = Date.now();
      setGesturing(true);
    }
    pointers.current.set(e.evt.pointerId, { x: e.evt.clientX, y: e.evt.clientY });
    rebase();
  };
  // Stop the stage from starting a pan (it listens to mousedown/touchstart).
  const stopStageDrag = (e: Konva.KonvaEventObject<Event>) => {
    if (active) e.cancelBubble = true;
  };

  // ----- wheel zoom (desktop), committed after the wheel goes quiet -----
  const wheelTimer = useRef(0);
  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    if (!active || !live.current) return;
    // Ctrl + scroll zooms the canvas, except while cropping, when the view is held on the photo.
    if ((e.evt.ctrlKey || e.evt.metaKey) && !boxed) return;
    e.cancelBubble = true;
    e.evt.preventDefault();
    live.current = clamp({ ...live.current, zoom: live.current.zoom * Math.exp(-e.evt.deltaY * 0.0015) });
    apply(live.current);
    window.clearTimeout(wheelTimer.current);
    wheelTimer.current = window.setTimeout(() => {
      if (live.current) commit(live.current);
    }, 250);
  };
  useEffect(() => () => window.clearTimeout(wheelTimer.current), []);

  const onClick = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (!handlers || active) return;
    e.cancelBubble = true;
    // A tap on a frame fills it, takes a swap or selects it, whether or not it can be moved.
    if (el.kind === "photoFrame") handlers.onFrameTap(el.id);
    else handlers.onSelect(el.id);
  };
  const onDoubleTap = (e: Konva.KonvaEventObject<Event>) => {
    // Words are edited by a double tap, but not while their photo is cropped.
    if (words) {
      if (active) e.cancelBubble = true;
      return;
    }
    if (!handlers || active || !fill || !isFree(el, handlers.mode)) return;
    e.cancelBubble = true;
    handlers.onEnterCrop(el.id);
  };

  // Clamp at render time too: after a box is resized its saved fit may no longer cover it.
  const placement = fill && image ? fillPlacement(clamp(fill), w, h, image.width, image.height) : null;
  const labelSize = Math.max(24, Math.min(w, h) * 0.08);
  // Freeform crop mode shows it all the time; a template frame while a finger is down.
  const showGhost = active && !!placement && (gesturing || boxed);

  return (
    <Group
      x={-pad}
      y={-pad}
      onPointerDown={onPointerDown}
      onMouseDown={stopStageDrag}
      onTouchStart={stopStageDrag}
      onWheel={onWheel}
      onPointerClick={onClick}
      onDblClick={onDoubleTap}
      onDblTap={onDoubleTap}
    >
      {framed?.shadow && <OutlinePaint outline={outline} fill={PLACEHOLDER_FILL} {...shadowPaint(framed.shadow)} />}
      {showGhost && placement && image && (
        <KImage
          ref={ghostRef}
          image={image as CanvasImageSource}
          x={placement.x}
          y={placement.y}
          offsetX={image.width / 2}
          offsetY={image.height / 2}
          scaleX={placement.scale}
          scaleY={placement.scale}
          rotation={placement.rotation}
          opacity={0.32}
          listening={false}
          perfectDrawEnabled={false}
        />
      )}
      <Group
        ref={cached}
        // Words are tapped by their own box, not by the room around it.
        listening={!words || active}
        // Letters cut what is drawn so far: on their own sheet, or the slide would be cut too.
        {...(words ? { isolated: true } : { clipFunc: clipOutline(outline) })}
      >
        {/* Hit area and placeholder. */}
        <Rect ref={paperRef} width={w} height={h} fill={words ? words.color : style.grey ? GREY_FILL : PLACEHOLDER_FILL} perfectDrawEnabled={false} />
        {/* Faint: a photo that is left out of a template. */}
        <MaybeFaint faint={!!style.faint?.has(el.id)}>
          {placement && image ? (
            <KImage
              ref={imageRef}
              image={image as CanvasImageSource}
              x={placement.x}
              y={placement.y}
              offsetX={image.width / 2}
              offsetY={image.height / 2}
              scaleX={placement.scale}
              scaleY={placement.scale}
              rotation={placement.rotation}
              listening={false}
              perfectDrawEnabled={false}
            />
          ) : style.grey ? (
            !style.unmarked?.has(el.id) && <EmptyMark w={w} h={h} />
          ) : (
            !exportMode && !words && (
              <Text
                width={w} height={h} align="center" verticalAlign="middle"
                text={fill ? "Loading…" : "+ Photo"}
                fontSize={labelSize} fontFamily="system-ui, sans-serif" fill={PLACEHOLDER_INK}
                listening={false} perfectDrawEnabled={false}
              />
            )
          )}
          {image && fill && (
            <FrameOverlay
              id={el.id} photo={fill.blobId} box={area} shape={shape} radius={radius}
              path={el.kind === "photoFrame" ? el.svgPath : undefined} leak={el.leak}
              // A look that isn't there yet, or couldn't be made, draws nothing of its own.
              look={looked ? look : undefined}
              date={date}
              border={framed?.border?.width}
            />
          )}
        </MaybeFaint>
        {words && (
          <Group x={pad} y={pad} isolated globalCompositeOperation="destination-in">
            <Letters el={words} nodeRef={lettersRef} />
          </Group>
        )}
      </Group>
      {words && !active && <Rect x={pad} y={pad} width={w - 2 * pad} height={h - 2 * pad} fill="transparent" perfectDrawEnabled={false} />}
      <InsideBorder outline={outline} border={framed?.border} />
    </Group>
  );
}

/** All that changes how words look. */
const lettersKey = (el: TextElement | undefined, ready: boolean) => [
  ready, el?.text, el?.font.family, el?.font.weight, el?.font.style, el?.size, el?.align, el?.lineHeight, el?.letterSpacing,
];

const MaybeFaint = ({ faint, children }: { faint: boolean; children: React.ReactNode }) =>
  faint ? <Group opacity={0.35}>{children}</Group> : <>{children}</>;

/** A picture mark in the middle of an empty frame: the icon of the Photos tool. */
function EmptyMark({ w, h }: { w: number; h: number }) {
  const size = Math.min(w, h) * MARK;
  const ink = { stroke: "#ffffff", strokeWidth: 1.8, lineCap: "round", lineJoin: "round", listening: false, perfectDrawEnabled: false } as const;
  return (
    <Group x={(w - size) / 2} y={(h - size) / 2} scaleX={size / 24} scaleY={size / 24}>
      <Rect x={3} y={3} width={18} height={18} cornerRadius={2} {...ink} />
      <Circle x={9} y={9} radius={2} {...ink} />
      <Path data="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" {...ink} />
    </Group>
  );
}

const fingerAngle = ([a, b]: { x: number; y: number }[]) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
