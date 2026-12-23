import { Ellipse, Group, Path, Rect } from "react-konva";
import type Konva from "konva";
import type { Border, PhotoFrameElement, Shadow } from "../model/types";

/** The outline of a frame or a shape, in its own box. A "path" is drawn in rpx from the box's top-left corner. */
export type OutlineOf = { shape: PhotoFrameElement["shape"]; w: number; h: number; radius: number; path?: string };

export const clipOutline = ({ shape, w, h, radius, path }: OutlineOf) => (ctx: Konva.Context) => {
  if (shape === "circle") ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (shape === "path" && path) return [new Path2D(path)] as [Path2D];
  else ctx.roundRect(0, 0, w, h, Math.min(radius, w / 2, h / 2));
  return undefined;
};

type Paint = Pick<Konva.ShapeConfig, "fill" | "stroke" | "strokeWidth" | "shadowColor" | "shadowBlur" | "shadowOffsetY">;

/** The outline itself, painted. */
export function OutlinePaint({ outline, ...paint }: { outline: OutlineOf } & Paint) {
  const { shape, w, h, radius, path } = outline;
  const quiet = { ...paint, listening: false, perfectDrawEnabled: false, shadowForStrokeEnabled: false };
  if (shape === "circle") return <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} {...quiet} />;
  if (shape === "path" && path) return <Path data={path} {...quiet} />;
  return <Rect width={w} height={h} cornerRadius={radius} {...quiet} />;
}

export const shadowPaint = (s?: Shadow): Paint => (s ? { shadowColor: s.color, shadowBlur: s.blur, shadowOffsetY: s.offsetY } : {});

/** A border drawn inside the outline, along it. */
export function InsideBorder({ outline, border }: { outline: OutlineOf; border?: Border }) {
  if (!border || border.width <= 0) return null;
  const { shape, w, h, radius } = outline;
  const { width, color } = border;
  // A rectangle's is a smaller rectangle. Other outlines have no smaller twin: half of a double stroke is cut away.
  if (shape === "rect" || shape === "rounded") {
    return (
      <Rect
        x={width / 2} y={width / 2} width={w - width} height={h - width} cornerRadius={Math.max(0, radius - width / 2)}
        stroke={color} strokeWidth={width} listening={false} perfectDrawEnabled={false} shadowForStrokeEnabled={false}
      />
    );
  }
  return (
    <Group clipFunc={clipOutline(outline)} listening={false}>
      <OutlinePaint outline={outline} stroke={color} strokeWidth={width * 2} />
    </Group>
  );
}
