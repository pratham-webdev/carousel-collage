import { useMemo } from "react";
import { Path, Rect, Shape } from "react-konva";
import type { Box, PhotoFrameElement } from "../model/types";
import { isMenuLook, type PhotoLook } from "../photos/looks";
import { dateText, drawLook, drawStamp, dustPath, reelGrainTile, REEL_DUST, REEL_VIGNETTE, insideShape, stampLayout, type Inside } from "./overlays";

const quiet = { listening: false, perfectDrawEnabled: false } as const;

/** The part of Reel that belongs to the frame, not the photo: soft corners, grain and dust. */
function ReelOverlay({ id, w, h }: { id: string; w: number; h: number }) {
  const dust = useMemo(() => dustPath(id, w, h), [id, w, h]);
  const centre = { x: w / 2, y: h / 2 };
  return (
    <>
      <Rect
        width={w} height={h}
        fillRadialGradientStartPoint={centre} fillRadialGradientEndPoint={centre}
        fillRadialGradientStartRadius={0} fillRadialGradientEndRadius={Math.hypot(w, h) / 2}
        fillRadialGradientColorStops={[...REEL_VIGNETTE]}
        {...quiet}
      />
      <Rect width={w} height={h} fillPatternImage={reelGrainTile() as unknown as HTMLImageElement} fillPatternRepeat="repeat" {...quiet} />
      <Path data={dust} stroke={REEL_DUST} strokeWidth={1.8} lineCap="round" {...quiet} />
    </>
  );
}

/** Asks a canvas of its own, so the drawing's transform doesn't come into it. */
function insidePath(d: string): Inside {
  const outline = new Path2D(d);
  const g = document.createElement("canvas").getContext("2d")!;
  return (x, y) => g.isPointInPath(outline, x, y);
}

type Props = {
  id: string;
  /** The photo's id. */
  photo: string;
  box: Box;
  shape: PhotoFrameElement["shape"];
  /** Corner radius and drawn outline, to keep the stamp inside them. */
  radius: number;
  path?: string;
  look?: PhotoLook;
  leak?: number;
  /** When to stamp the frame with the date, ms. Left out for no stamp. */
  date?: number;
  /** Width of the frame's border: the stamp keeps inside it. */
  border?: number;
};

const insideFrame = (shape: Props["shape"], w: number, h: number, radius: number, path?: string) =>
  shape === "path" && path ? insidePath(path) : insideShape(shape, w, h, radius);

/** Whether a frame has room for a date stamp with digits that can be read. */
export function stampFits({ box, shape, radius, path, look, date, border }: Pick<Props, "box" | "shape" | "radius" | "path" | "look" | "border"> & { date: number }) {
  return !!stampLayout(box, shape, look, dateText(date), insideFrame(shape, box.w, box.h, radius, path), border);
}

/** What a photo's look and date stamp draw over its frame. */
export function FrameOverlay({ id, photo, box, shape, radius, path, look, leak, date, border }: Props) {
  const { w, h } = box;
  const inside = useMemo(() => insideFrame(shape, w, h, radius, path), [shape, path, w, h, radius]);
  return (
    <>
      {look === "film" && <ReelOverlay id={id} w={w} h={h} />}
      {((look && look !== "film") || date !== undefined) && (
        <Shape
          width={w}
          height={h}
          sceneFunc={(context) => {
            const g = context._context;
            const stamp = () => {
              if (date === undefined) return;
              const text = dateText(date);
              const place = stampLayout(box, shape, look, text, inside, border);
              if (place) drawStamp(g, text, place);
            };
            // Current looks put the stamp under their grain; older ones keep it on top.
            const under = isMenuLook(look);
            if (look && look !== "film") drawLook(g, { look, id, photo, leak, shape, w, h, stamp: under ? stamp : undefined });
            if (!under) stamp();
          }}
          {...quiet}
        />
      )}
    </>
  );
}
