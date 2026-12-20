import { memo } from "react";
import { Circle, Group, Line, Rect, Ellipse, Text } from "react-konva";
import type Konva from "konva";
import type { Element, PhotoFrameElement, PhotoElement, ShapeElement, TextElement } from "../model/types";
import { fontFamilyStack, konvaFontStyle } from "./fonts";

const PLACEHOLDER_FILL = "#d8d2c6";
const PLACEHOLDER_INK = "#8c8577";

type Props = {
  el: Element;
  onSelect: (id: string) => void;
  onDragBegin: (id: string) => void;
  onCommitMove: (id: string, x: number, y: number) => void;
};

/**
 * One element. The group sits at the box centre so rotation happens around it.
 * While dragging, Konva moves the node directly (no React renders); the store
 * is updated once on drag end, which is one undo step.
 */
function ElementNodeImpl({ el, onSelect, onDragBegin, onCommitMove }: Props) {
  const { box } = el;
  const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    const node = e.target;
    onCommitMove(el.id, round(node.x() - box.w / 2), round(node.y() - box.h / 2));
  };
  const handleDragStart = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    onDragBegin(el.id);
  };
  const handleDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
  };

  return (
    <Group
      id={el.id}
      x={box.x + box.w / 2}
      y={box.y + box.h / 2}
      offsetX={box.w / 2}
      offsetY={box.h / 2}
      rotation={box.rotation}
      draggable
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onPointerClick={(e) => {
        e.cancelBubble = true;
        onSelect(el.id);
      }}
    >
      {renderInner(el)}
    </Group>
  );
}

export const ElementNode = memo(ElementNodeImpl);

function round(v: number) {
  return Math.round(v * 100) / 100;
}

function renderInner(el: Element) {
  switch (el.kind) {
    case "photoFrame":
      return <FramePlaceholder el={el} label="+ Photo" />;
    case "photo":
      return <FramePlaceholder el={el} label="Photo" />;
    case "text":
      return <TextInner el={el} />;
    case "shape":
      return <ShapeInner el={el} />;
    case "sticker":
      return (
        <Rect
          width={el.box.w}
          height={el.box.h}
          stroke={PLACEHOLDER_INK}
          dash={[12, 8]}
          strokeWidth={3}
          perfectDrawEnabled={false}
        />
      );
  }
}

type FrameLike = PhotoFrameElement | PhotoElement;

function frameShape(el: FrameLike) {
  return el.kind === "photoFrame" ? el.shape : "rect";
}

function frameRadius(el: FrameLike) {
  return el.kind === "photoFrame" && el.shape === "rounded" ? (el.cornerRadius ?? 24) : 0;
}

/** Path for the frame outline, used both for clipping and for the shadow. */
function traceFrame(ctx: Konva.Context, el: FrameLike): Path2D | undefined {
  const { w, h } = el.box;
  const shape = frameShape(el);
  if (shape === "circle") {
    ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (shape === "path" && el.kind === "photoFrame" && el.svgPath) {
    return new Path2D(el.svgPath);
  } else {
    const r = Math.min(frameRadius(el), w / 2, h / 2);
    ctx.roundRect(0, 0, w, h, r);
  }
  return undefined;
}

function FramePlaceholder({ el, label }: { el: FrameLike; label: string }) {
  const { w, h } = el.box;
  const shape = frameShape(el);
  const radius = frameRadius(el);
  const border = el.border;
  const shadow = el.shadow;
  const labelSize = Math.max(24, Math.min(w, h) * 0.08);

  return (
    <>
      {/* Shadow is drawn behind the clipped group, because clipping would cut it off (PLAN.md §6.4). */}
      {shadow && (
        shape === "circle" ? (
          <Ellipse
            x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2}
            fill={PLACEHOLDER_FILL}
            shadowColor={shadow.color} shadowBlur={shadow.blur} shadowOffsetY={shadow.offsetY}
            listening={false} perfectDrawEnabled={false}
          />
        ) : (
          <Rect
            width={w} height={h} cornerRadius={radius}
            fill={PLACEHOLDER_FILL}
            shadowColor={shadow.color} shadowBlur={shadow.blur} shadowOffsetY={shadow.offsetY}
            listening={false} perfectDrawEnabled={false}
          />
        )
      )}
      <Group
        clipFunc={(ctx) => {
          const path = traceFrame(ctx, el);
          return path ? [path] : undefined;
        }}
      >
        {/* Hit area + placeholder fill. Photos replace this in M2. */}
        <Rect width={w} height={h} fill={PLACEHOLDER_FILL} perfectDrawEnabled={false} />
        <Text
          width={w}
          height={h}
          align="center"
          verticalAlign="middle"
          text={label}
          fontSize={labelSize}
          fontFamily="system-ui, sans-serif"
          fill={PLACEHOLDER_INK}
          listening={false}
          perfectDrawEnabled={false}
        />
      </Group>
      {/* Border sits inside the frame edge, above the clip. */}
      {border && border.width > 0 && (
        shape === "circle" ? (
          <Circle
            x={w / 2} y={h / 2} radius={(Math.min(w, h) - border.width) / 2}
            stroke={border.color} strokeWidth={border.width}
            listening={false} perfectDrawEnabled={false} shadowForStrokeEnabled={false}
          />
        ) : (
          <Rect
            x={border.width / 2} y={border.width / 2}
            width={w - border.width} height={h - border.width}
            cornerRadius={Math.max(0, radius - border.width / 2)}
            stroke={border.color} strokeWidth={border.width}
            listening={false} perfectDrawEnabled={false} shadowForStrokeEnabled={false}
          />
        )
      )}
    </>
  );
}

function TextInner({ el }: { el: TextElement }) {
  return (
    <Text
      width={el.box.w}
      height={el.box.h}
      text={el.text}
      fontFamily={fontFamilyStack(el.font)}
      fontStyle={konvaFontStyle(el.font)}
      fontSize={el.size}
      fill={el.color}
      align={el.align}
      lineHeight={el.lineHeight ?? 1.15}
      letterSpacing={el.letterSpacing ?? 0}
      perfectDrawEnabled={false}
    />
  );
}

function ShapeInner({ el }: { el: ShapeElement }) {
  const { w, h } = el.box;
  const stroke = el.stroke;
  const common = {
    fill: el.fill,
    stroke: stroke?.color,
    strokeWidth: stroke?.width ?? 0,
    perfectDrawEnabled: false,
    shadowForStrokeEnabled: false,
  };
  switch (el.shape) {
    case "rect":
      return <Rect width={w} height={h} {...common} />;
    case "ellipse":
      return <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} {...common} />;
    case "line":
      return (
        <>
          {/* Invisible, wider hit area so thin lines are easy to grab. */}
          <Rect y={h / 2 - 20} width={w} height={40} fill="transparent" />
          <Line points={[0, h / 2, w, h / 2]} {...common} listening={false} />
        </>
      );
  }
}
