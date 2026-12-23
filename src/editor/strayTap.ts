import { useEffect } from "react";

/**
 * The bars move when the bottom bar hides or returns, so the second of a quick
 * double tap can land on a button that has only just slid under the finger.
 */
export type TrayTap = { t: number; x: number; y: number; barHidden: boolean };

const DOUBLE_MS = 400;
const SLOP_PX = 48;

export function isStrayTap(last: TrayTap | null, tap: TrayTap): boolean {
  return !!last && tap.barHidden !== last.barHidden && tap.t - last.t < DOUBLE_MS && Math.hypot(tap.x - last.x, tap.y - last.y) < SLOP_PX;
}

/** Swallows a stray second tap on the tray, before React hears of it. */
export function useStrayTapGuard() {
  useEffect(() => {
    let last: TrayTap | null = null;
    const onClick = (e: MouseEvent) => {
      // Keyboard and screen reader clicks have no detail, and can't miss.
      if (!e.detail || !(e.target as Element).closest?.(".actionbar")) return;
      // Hidden for a menu, or for the keyboard while typing.
      const barHidden = !document.querySelector(".actionbar .project-bar")?.getClientRects().length;
      const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY, barHidden };
      if (isStrayTap(last, tap)) {
        e.preventDefault();
        e.stopPropagation();
      } else last = tap;
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
}
