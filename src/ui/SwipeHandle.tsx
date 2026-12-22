import { useRef } from "react";

const CLOSE_PX = 70;

/** The bar at the top of a panel: swipe it down to close the panel. */
export function SwipeHandle({ panel, onClose }: { panel: React.RefObject<HTMLElement | null>; onClose: () => void }) {
  const drag = useRef<{ id: number; y0: number; dy: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { id: e.pointerId, y0: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panel.current?.style.setProperty("transition", "none");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    panel.current?.style.setProperty("transform", `translateY(${d.dy}px)`);
    panel.current?.style.setProperty("opacity", String(1 - Math.min(0.5, d.dy / 300)));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.dy > CLOSE_PX) {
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
