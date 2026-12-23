import { useMemo } from "react";
import { Path, Rect, Shape } from "react-konva";
import type { Box, PhotoFrameElement } from "../model/types";
import type { PhotoLook } from "../photos/looks";
import { dateText, drawLook, drawStamp, dustPath, reelGrainTile, REEL_DUST, REEL_VIGNETTE, stampLayout } from "./overlays";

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

type Props = {
  id: string;
  /** The photo's id. */
  photo: string;
  box: Box;
  shape: PhotoFrameElement["shape"];
  look?: PhotoLook;
  leak?: number;
  /** When to stamp the frame with the date, ms. Left out for no stamp. */
  date?: number;
};

/** What a photo's look and date stamp draw over its frame. */
export function FrameOverlay({ id, photo, box, shape, look, leak, date }: Props) {
  const { w, h } = box;
  return (
    <>
      {look === "film" && <ReelOverlay id={id} w={w} h={h} />}
      {((look && look !== "film") || date !== undefined) && (
        <Shape
          width={w}
          height={h}
          sceneFunc={(context) => {
            const g = context._context;
            if (look && look !== "film") drawLook(g, { look, id, photo, leak, shape, w, h });
            if (date !== undefined) {
              const text = dateText(date);
              drawStamp(g, text, stampLayout(box, shape, look, text));
            }
          }}
          {...quiet}
        />
      )}
    </>
  );
}
