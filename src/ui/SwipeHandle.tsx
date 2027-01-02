import { useRef } from "react";

/** Let go this far down and the panel closes. */
const CLOSE_PX = 36;
/** A quick flick closes it sooner: this far, at this speed in px a millisecond. */
const FLICK_PX = 10;
const FLICK_SPEED = 0.2;
/** The speed is that of the last moments before the finger lifts. */
const FLICK_MS = 100;

/** The bar at the top of a panel: swipe it down to close the panel. */
export function SwipeHandle({ panel, onClose }: { panel: React.RefObject<HTMLElement | null>; onClose: () => void }) {
  const drag = useRef<{ id: number; y0: number; dy: number; trail: { t: number; y: number }[] } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { id: e.pointerId, y0: e.clientY, dy: 0, trail: [{ t: e.timeStamp, y: e.clientY }] };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panel.current?.style.setProperty("transition", "none");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    d.trail = [...d.trail.filter((p) => e.timeStamp - p.t < FLICK_MS), { t: e.timeStamp, y: e.clientY }];
    panel.current?.style.setProperty("transform", `translateY(${d.dy}px)`);
    panel.current?.style.setProperty("opacity", String(1 - Math.min(0.5, d.dy / 300)));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const recent = d.trail.filter((p) => e.timeStamp - p.t < FLICK_MS);
    const from = recent[0];
    const speed = from && e.type === "pointerup" ? (e.clientY - from.y) / Math.max(1, e.timeStamp - from.t) : 0;
    // Pulled down and then back up again is a change of mind, however far it went.
    if ((d.dy > CLOSE_PX && speed > -FLICK_SPEED) || (d.dy > FLICK_PX && speed > FLICK_SPEED)) {
      onClose();
      return;
    }
    const style = panel.current?.style;
    style?.setProperty("transition", "transform 0.25s var(--ease-spring), opacity 0.2s");
    style?.removeProperty("transform");
    style?.removeProperty("opacity");
  };

  return (
    <div
      className="dropup-grab"
      aria-hidden
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
