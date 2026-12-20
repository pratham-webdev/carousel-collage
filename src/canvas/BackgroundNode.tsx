import { Rect } from "react-konva";
import type { Background } from "../model/types";

type Props = { background: Background; width: number; height: number };

export function BackgroundNode({ background, width, height }: Props) {
  if (background.type === "solid") {
    return <Rect width={width} height={height} fill={background.color} listening={false} perfectDrawEnabled={false} />;
  }
  if (background.type === "gradient") {
    const t = (background.angle * Math.PI) / 180;
    const dx = (Math.cos(t) * width) / 2;
    const dy = (Math.sin(t) * height) / 2;
    return (
      <Rect
        width={width}
        height={height}
        fillLinearGradientStartPoint={{ x: width / 2 - dx, y: height / 2 - dy }}
        fillLinearGradientEndPoint={{ x: width / 2 + dx, y: height / 2 + dy }}
        fillLinearGradientColorStops={background.stops.flatMap((s) => [s.offset, s.color])}
        listening={false}
        perfectDrawEnabled={false}
      />
    );
  }
  // Image backgrounds arrive with the photo pipeline (M2).
  return <Rect width={width} height={height} fill="#cccccc" listening={false} perfectDrawEnabled={false} />;
}
