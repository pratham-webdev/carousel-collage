import { Fragment } from "react";
import { Line, Rect, Text } from "react-konva";
import { SLIDE_W } from "../model/geometry";

type Props = { slideCount: number; height: number; scale: number };

/** Slide boundaries and numbers. Drawn on the UI layer, never exported. */
export function SlideGuides({ slideCount, height, scale }: Props) {
  const px = 1 / scale; // one screen pixel, in rpx
  const labelSize = 12 * px;
  return (
    <>
      <Rect
        width={slideCount * SLIDE_W}
        height={height}
        stroke="rgba(0,0,0,0.35)"
        strokeWidth={px}
        listening={false}
        perfectDrawEnabled={false}
      />
      {Array.from({ length: slideCount }, (_, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <Line
              points={[i * SLIDE_W, -10 * px, i * SLIDE_W, height + 10 * px]}
              stroke="#e0457b"
              strokeWidth={1.5 * px}
              dash={[6 * px, 5 * px]}
              listening={false}
              perfectDrawEnabled={false}
            />
          )}
          <Text
            x={i * SLIDE_W}
            y={-22 * px}
            width={SLIDE_W}
            align="center"
            text={`${i + 1}`}
            fontSize={labelSize}
            fontFamily="system-ui, sans-serif"
            fill="#a7a7b3"
            listening={false}
            perfectDrawEnabled={false}
          />
        </Fragment>
      ))}
    </>
  );
}
