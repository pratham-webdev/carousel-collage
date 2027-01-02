import { memo, useCallback, useRef } from "react";
import { Ellipse, Group, Line, Path, Rect } from "react-konva";
import type Konva from "konva";
import type { Element, PhotoFill, ShapeElement } from "../model/types";
import { useEditorHandlers } from "./editorContext";
import { Letters } from "./Letters";
import { usePictureStyle } from "./PhotoSource";
import { PhotoFrameNode } from "./PhotoFrameNode";
import { InsideBorder, shadowPaint, type OutlineOf } from "./Outline";
import { isMovable } from "../model/shapes";

type Props = { el: Element; fill?: PhotoFill };

/**
 * One element. The group sits at the box centre so rotation happens around it.
 * Used by the editor (interactive) and by export (no handlers, not listening).
 */
function ElementNodeImpl({ el, fill }: Props) {
  const handlers = useEditorHandlers();
  const { box } = el;
  // While you type, and where the photo will be left out, a text is in its own colour.
  const leftOut = usePictureStyle().faint?.has(el.id);
  const editing = el.kind === "text" && handlers?.editingTextId === el.id;
  const inLetters = el.kind === "text" && !!fill && !editing && !leftOut;
  const isFrame = el.kind === "photoFrame";
  // A drag that starts on a template's own piece swipes the canvas, and so does one on
  // something you can move there, until it is selected.
  // While you select several, only what is picked moves.
  const loose = handlers?.picked.includes(el.id) || (handlers?.picked.length && !handlers.grouped) ? handlers.picked.includes(el.id) : handlers?.mode === "freeform" || handlers?.selectedId === el.id;
  const draggable = !!handlers && loose && !handlers.still && handlers.adjustId !== el.id && isMovable(el, handlers.mode);

  // Konva measures a group from its children and ignores clipping, so a zoomed-in photo
  // would give the transformer a box bigger than the frame. Report the element's box instead.
  const size = useRef({ w: box.w, h: box.h });
  size.current = { w: box.w, h: box.h };
  const groupRef = useCallback((g: Konva.Group | null) => {
    if (!g || (el.kind !== "photo" && el.kind !== "photoFrame" && !inLetters)) return;
    const original = g.getClientRect.bind(g);
    g.getClientRect = (config) => {
      if (!config?.skipTransform) return original(config);
      // A side handle changes the words' width before the box's.
      const words = g.findOne<Konva.Text>("Text");
      if (inLetters && words) return { x: 0, y: 0, width: words.width(), height: words.height() };
      return { x: 0, y: 0, width: size.current.w, height: size.current.h };
    };
  }, [el.kind, inLetters]);

  const handleDragStart = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    handlers?.onDragBegin(el.id);
  };
  const handleDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    handlers?.onDragSnap(e.target, el);
  };
  const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    const node = e.target;
    handlers?.onCommitMove(el.id, round(node.x() - box.w / 2), round(node.y() - box.h / 2));
  };

  const handleDouble = (e: Konva.KonvaEventObject<Event>) => {
    if (!handlers) return;
    e.cancelBubble = true;
    if (el.kind === "text") handlers.onEditText(el.id);
    else handlers.onEnter(el.id);
  };

  return (
    <Group
      ref={groupRef}
      id={el.id}
      x={box.x + box.w / 2}
      y={box.y + box.h / 2}
      offsetX={box.w / 2}
      offsetY={box.h / 2}
      rotation={box.rotation}
      opacity={el.opacity ?? 1}
      isolated={el.opacity !== undefined && hasParts(el, !!fill)}
      listening={!!handlers && !el.locked}
      draggable={draggable}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onPointerClick={(e) => {
        if (!handlers || isFrame || el.kind === "photo") return;
        e.cancelBubble = true;
        handlers.onSelect(el.id);
      }}
      onDblClick={handleDouble}
      onDblTap={handleDouble}
    >
      {el.kind === "photoFrame" || el.kind === "photo" || inLetters ? <PhotoFrameNode el={el} fill={fill} />
        : el.kind === "text" ? <Letters el={el} hidden={editing} />
        : el.kind === "shape" ? <ShapeInner el={el} />
        : <Rect width={box.w} height={box.h} stroke="#8c8577" dash={[12, 8]} strokeWidth={3} perfectDrawEnabled={false} />}
    </Group>
  );
}

export const ElementNode = memo(ElementNodeImpl);

/** Drawn in several parts, which would show through each other when faded one by one. */
function hasParts(el: Element, filled: boolean): boolean {
  if (el.kind === "text") return filled;
  if (el.kind === "shape") return !!(el.stroke && el.shape !== "line") || !!el.shadow;
  return el.kind !== "sticker" && !!(el.border || el.shadow || el.look || el.stamp);
}

function round(v: number) {
  return Math.round(v * 100) / 100;
}

function ShapeInner({ el }: { el: ShapeElement }) {
  const { w, h } = el.box;
  const stroke = el.stroke;
  if (el.shape === "line") {
    return (
      <>
        {/* Invisible, wider hit area so thin lines are easy to grab. */}
        <Rect y={h / 2 - 20} width={w} height={40} fill="transparent" />
        <Line
          points={[0, h / 2, w, h / 2]} fill={el.fill} stroke={stroke?.color} strokeWidth={stroke?.width ?? 0}
          perfectDrawEnabled={false} shadowForStrokeEnabled={false} listening={false}
        />
      </>
    );
  }
  const common = { fill: el.fill, ...shadowPaint(el.shadow), perfectDrawEnabled: false };
  const outline: OutlineOf = {
    shape: el.shape === "ellipse" ? "circle" : el.shape, w, h, radius: el.cornerRadius ?? 0, path: el.svgPath,
  };
  return (
    <>
      {el.shape === "rect" && <Rect width={w} height={h} cornerRadius={el.cornerRadius ?? 0} {...common} />}
      {el.shape === "ellipse" && <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} {...common} />}
      {el.shape === "path" && <Path data={el.svgPath ?? ""} {...common} />}
      <InsideBorder outline={outline} border={stroke} />
    </>
  );
}
