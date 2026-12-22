import { Rect } from "react-konva";
import type { Box } from "../model/types";
import { SELECT } from "./colors";

/** Solid outline around the selected element (UI layer), edged in white so it shows on any photo. Seams are the dashed ones. */
export function SelectionOutline({ box, scale }: { box: Box; scale: number }) {
  const px = 1 / scale;
  return [
    ["rgba(255,255,255,0.7)", 4] as const,
    [SELECT, 2] as const,
  ].map(([stroke, width]) => (
    <Rect
      key={width}
      x={box.x + box.w / 2}
      y={box.y + box.h / 2}
      offsetX={box.w / 2}
      offsetY={box.h / 2}
      width={box.w}
      height={box.h}
      rotation={box.rotation}
      stroke={stroke}
      strokeWidth={width * px}
      listening={false}
      perfectDrawEnabled={false}
    />
  ));
}
