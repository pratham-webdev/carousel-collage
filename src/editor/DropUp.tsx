import { useRef } from "react";
import { X } from "lucide-react";

const CLOSE_PX = 70;

/**
 * A panel that rises from the dock, above the thumb (phone first).
 * Drag the handle or the title row down to close it.
 */
export function DropUp({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y0: number; dy: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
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
  const handlers = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };

  return (
    <div className="dropup" role="dialog" aria-label={title} ref={panelRef}>
      <div className="dropup-grab" aria-hidden {...handlers} />
      <div className="dropup-head" {...handlers}>
        <h3>{title}</h3>
        <button className="tb-btn" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
          <X size={20} aria-hidden />
        </button>
      </div>
      <div className="dropup-body">{children}</div>
    </div>
  );
}
