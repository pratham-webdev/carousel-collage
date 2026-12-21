import { Rect } from "react-konva";
import type { Box } from "../model/types";
import { SELECT } from "./colors";

/** Dashed outline around the selected element (UI layer). Handles arrive in M4. */
export function SelectionOutline({ box, scale }: { box: Box; scale: number }) {
  const px = 1 / scale;
  return (
    <Rect
      x={box.x + box.w / 2}
      y={box.y + box.h / 2}
      offsetX={box.w / 2}
      offsetY={box.h / 2}
      width={box.w}
      height={box.h}
      rotation={box.rotation}
      stroke={SELECT}
      strokeWidth={2 * px}
      dash={[6 * px, 4 * px]}
      listening={false}
      perfectDrawEnabled={false}
    />
  );
}
