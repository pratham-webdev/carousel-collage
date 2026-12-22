import { useLayoutEffect, useRef } from "react";
import { useCloseRequest } from "../ui/useCloseRequest";
import { endLiveEdit } from "./liveEdit";

const CLOSE_PX = 70;

/**
 * A menu that grows up out of the tray (PLAN.md §5.3), joined to the dock tab
 * that opened it. It has no title bar or close button: the lit tab names it,
 * tapping the tab again closes it, and so do swiping the handle down, Back and Escape.
 */
export function DropUp({ title, onClose, children, fixed = false }: {
  /** Accessible name; not shown. */
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** The body doesn't scroll as a whole: a child list scrolls instead. */
  fixed?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y0: number; dy: number } | null>(null);

  useCloseRequest(true, onClose);

  // A control removed while in use gets no blur event, which would leave undo paused.
  useLayoutEffect(() => () => endLiveEdit(), []);

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { id: e.pointerId, y0: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panelRef.current?.style.setProperty("transition", "none");
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    panelRef.current?.style.setProperty("transform", `translateY(${d.dy}px)`);
    panelRef.current?.style.setProperty("opacity", String(1 - Math.min(0.5, d.dy / 300)));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const panel = panelRef.current;
    if (d.dy > CLOSE_PX) {
      onClose();
      return;
    }
    if (panel) {
      panel.style.setProperty("transition", "transform 0.25s var(--ease-spring), opacity 0.2s");
      panel.style.removeProperty("transform");
      panel.style.removeProperty("opacity");
    }
  };

  return (
    <div className="dropup" role="dialog" aria-label={title} ref={panelRef}>
      <div
        className="dropup-grab"
        aria-hidden
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <div className={`dropup-body${fixed ? " dropup-fixed" : ""}`}>{children}</div>
    </div>
  );
}
