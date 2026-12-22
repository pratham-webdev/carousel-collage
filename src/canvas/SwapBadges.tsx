import { Circle, Group, Path } from "react-konva";
import type { Box } from "../model/types";
import { SELECT } from "./colors";

// Lucide's arrow-right-left, in its 24-unit square.
const ARROWS = ["m16 3 4 4-4 4", "M20 7H4", "m8 21-4-4 4-4", "M4 17h16"];

/** Marks the frames a photo can swap with. Above the middle, where templates put their words. */
export function SwapBadges({ boxes, scale }: { boxes: Box[]; scale: number }) {
  const px = 1 / scale;
  return boxes.map((b, i) => (
    <Group key={i} x={b.x + b.w / 2} y={b.y + b.h / 2} rotation={b.rotation} listening={false}>
      <Group y={-b.h * 0.25} rotation={-b.rotation} scaleX={px} scaleY={px}>
        <Circle radius={22} fill="#ffffff" shadowColor="#000000" shadowBlur={10} shadowOpacity={0.3} />
        {ARROWS.map((d) => (
          <Path key={d} data={d} x={-11} y={-11} scaleX={0.92} scaleY={0.92} stroke={SELECT} strokeWidth={2.1} lineCap="round" lineJoin="round" />
        ))}
      </Group>
    </Group>
  ));
}
