import { useLayoutEffect, useRef } from "react";
import { SwipeHandle } from "../ui/SwipeHandle";
import { useCloseRequest } from "../ui/useCloseRequest";
import { endLiveEdit } from "./liveEdit";

/**
 * A menu that grows up out of the tray (PLAN.md §5.3). It has no title bar or
 * close button: the button that opened it stays marked and names it. Tapping that
 * again closes it, and so do swiping the handle down, Back and Escape.
 */
export function DropUp({ title, onClose, children, fixed = false, className, style }: {
  /** Accessible name; not shown. */
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** The body doesn't scroll as a whole: a child list scrolls instead. */
  fixed?: boolean;
  /** For a panel that isn't a child of the tray, and has to be placed above it. */
  className?: string;
  style?: React.CSSProperties;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useCloseRequest(true, onClose);

  // A control removed while in use gets no blur event, which would leave undo paused.
  useLayoutEffect(() => () => endLiveEdit(), []);

  return (
    <div className={className ? `dropup ${className}` : "dropup"} style={style} role="dialog" aria-label={title} ref={panelRef}>
      <SwipeHandle panel={panelRef} onClose={onClose} />
      <div className={`dropup-body${fixed ? " dropup-fixed" : ""}`}>{children}</div>
    </div>
  );
}
