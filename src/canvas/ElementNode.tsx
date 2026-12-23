import { memo, useCallback, useRef } from "react";
import { Ellipse, Group, Line, Path, Rect, Text } from "react-konva";
import type Konva from "konva";
import type { Element, PhotoFill, ShapeElement, TextElement } from "../model/types";
import { useEditorHandlers } from "./editorContext";
import { useFontReady } from "../fonts/loadFonts";
import { fontFamilyStack, konvaFontStyle } from "./fonts";
import { DEFAULT_LINE_HEIGHT } from "./textLayout";
import { PhotoFrameNode } from "./PhotoFrameNode";
import { InsideBorder, shadowPaint, type OutlineOf } from "./Outline";
import { isFree, takesPhoto } from "../model/shapes";

type Props = { el: Element; fill?: PhotoFill };

/**
 * One element. The group sits at the box centre so rotation happens around it.
 * Used by the editor (interactive) and by export (no handlers, not listening).
 */
function ElementNodeImpl({ el, fill }: Props) {
  const handlers = useEditorHandlers();
  const { box } = el;
  const isFrame = el.kind === "photoFrame";
  // A drag that starts on a template's own piece swipes the canvas, and so does one on
  // something you added there, until it is selected.
  const draggable =
    !!handlers && handlers.adjustId !== el.id && isFree(el, handlers.mode) && (handlers.mode === "freeform" || handlers.selectedId === el.id);

  // Konva measures a group from its children and ignores clipping, so a zoomed-in photo
  // would give the transformer a box bigger than the frame. Report the element's box instead.
  const size = useRef({ w: box.w, h: box.h });
  size.current = { w: box.w, h: box.h };
  const groupRef = useCallback((g: Konva.Group | null) => {
    if (!g || (el.kind !== "photo" && el.kind !== "photoFrame")) return;
    const original = g.getClientRect.bind(g);
    g.getClientRect = (config) => {
      if (!config?.skipTransform) return original(config);
      return { x: 0, y: 0, width: size.current.w, height: size.current.h };
    };
  }, [el.kind]);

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

  return (
    <Group
      ref={groupRef}
      id={el.id}
      x={box.x + box.w / 2}
      y={box.y + box.h / 2}
      offsetX={box.w / 2}
      offsetY={box.h / 2}
      rotation={box.rotation}
      listening={!!handlers}
      draggable={draggable}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onPointerClick={(e) => {
        if (!handlers || isFrame || el.kind === "photo") return;
        e.cancelBubble = true;
        // An empty shape you added to a template asks for its photo, like a frame.
        if (el.kind === "shape" && el.added && takesPhoto(el)) handlers.onFrameTap(el.id);
        else handlers.onSelect(el.id);
      }}
      onDblClick={(e) => {
        if (!handlers || el.kind !== "text") return;
        e.cancelBubble = true;
        handlers.onEditText(el.id);
      }}
      onDblTap={(e) => {
        if (!handlers || el.kind !== "text") return;
        e.cancelBubble = true;
        handlers.onEditText(el.id);
      }}
    >
      {renderInner(el, fill)}
    </Group>
  );
}

export const ElementNode = memo(ElementNodeImpl);

function round(v: number) {
  return Math.round(v * 100) / 100;
}

function renderInner(el: Element, fill?: PhotoFill) {
  switch (el.kind) {
    case "photoFrame":
    case "photo":
      return <PhotoFrameNode el={el} fill={fill} />;
    case "text":
      return <TextInner el={el} />;
    case "shape":
      return <ShapeInner el={el} />;
    case "sticker":
      return (
        <Rect
          width={el.box.w}
          height={el.box.h}
          stroke="#8c8577"
          dash={[12, 8]}
          strokeWidth={3}
          perfectDrawEnabled={false}
        />
      );
  }
}

function TextInner({ el }: { el: TextElement }) {
  const ready = useFontReady(el.font);
  const editing = useEditorHandlers()?.editingTextId === el.id;
  return (
    <Text
      // Remount when the real font arrives so Konva re-measures the lines.
      key={ready ? "font" : "fallback"}
      width={el.box.w}
      opacity={editing ? 0 : 1}
      text={el.text}
      fontFamily={fontFamilyStack(el.font)}
      fontStyle={konvaFontStyle(el.font)}
      fontSize={el.size}
      fill={el.color}
      align={el.align}
      lineHeight={el.lineHeight ?? DEFAULT_LINE_HEIGHT}
      letterSpacing={el.letterSpacing ?? 0}
      perfectDrawEnabled={false}
    />
  );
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
