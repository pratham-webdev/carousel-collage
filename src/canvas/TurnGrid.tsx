import { useSyncExternalStore } from "react";
import { Group, Line, Rect, Text } from "react-konva";
import type Konva from "konva";
import { boxBounds, clamp } from "../model/geometry";
import { SELECT } from "./colors";
import { currentTurn, onTurnChange } from "./turning";
import type { Frame } from "./viewport";

const PILL = { w: 72, h: 32 };
/** The grid never gets smaller than this, so it also helps with a line or a small item. */
const MIN_PX = 96;

/** A grid of thirds and the angle, only while something is being turned (UI layer). */
export function TurnGrid({ stageRef, frame }: { stageRef: React.RefObject<Konva.Stage | null>; frame: Frame }) {
  const turn = useSyncExternalStore(onTurnChange, currentTurn);
  const stage = stageRef.current;
  if (!turn || !stage) return null;
  const { box, angle, caught } = turn;
  // Read from the stage: a pinch can run ahead of React.
  const px = 1 / stage.scaleX();
  const w = Math.max(box.w, MIN_PX * px);
  const h = Math.max(box.h, MIN_PX * px);
  const lines = [1 / 3, 2 / 3].flatMap((k) => [
    [0, h * k, w, h * k],
    [w * k, 0, w * k, h],
  ]);
  const line = { listening: false, perfectDrawEnabled: false };

  // The angle sits inside the top of what is turning, or above it when it is small, and always on screen.
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const b = boxBounds({ ...box, x: cx - w / 2, y: cy - h / 2, w, h });
  const top = stage.y() + b.minY / px;
  const roomInside = (b.maxY - b.minY) / px > 200;
  const x = clamp(stage.x() + cx / px, PILL.w / 2 + 8, frame.width - PILL.w / 2 - 8);
  const y = clamp(roomInside ? top + 12 : top - PILL.h - 12, frame.insetTop + 8, frame.height - frame.insetBottom - PILL.h - 8);
  return (
    <>
      <Group x={cx} y={cy} offsetX={w / 2} offsetY={h / 2} rotation={box.rotation} listening={false}>
        {/* Dark under light, so the lines show on any photo. */}
        {lines.map((points, i) => (
          <Line key={`under${i}`} points={points} stroke="rgba(0,0,0,0.35)" strokeWidth={(caught ? 4 : 3) * px} {...line} />
        ))}
        {lines.map((points, i) => (
          <Line key={i} points={points} stroke={caught ? SELECT : "rgba(255,255,255,0.9)"} strokeWidth={(caught ? 2 : 1) * px} {...line} />
        ))}
      </Group>
      <Group name="turn-angle" x={(x - stage.x()) * px} y={(y - stage.y()) * px} scaleX={px} scaleY={px} offsetX={PILL.w / 2} listening={false}>
        <Rect width={PILL.w} height={PILL.h} cornerRadius={PILL.h / 2} fill={caught ? SELECT : "rgba(20,22,28,0.88)"} {...line} />
        <Text
          width={PILL.w} height={PILL.h} align="center" verticalAlign="middle"
          text={caught && angle === 0 ? "Level" : `${angle}°`}
          fontSize={15} fontStyle="600" fontFamily="'Hanken Grotesk', system-ui, sans-serif" fill="#ffffff" {...line}
        />
      </Group>
    </>
  );
}
