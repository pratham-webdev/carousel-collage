import { useEffect, useRef } from "react";

/**
 * Close the open menu on Android's Back gesture or Escape, instead of leaving
 * the page. CloseWatcher does both; browsers without it get Escape only.
 */
type Watcher = { onclose: (() => void) | null; destroy: () => void };
type WatcherClass = new () => Watcher;

let open = 0;

/** Something is open that Escape closes, so the key shouldn't do anything else. */
export function hasCloseRequest(): boolean {
  return open > 0;
}

export function useCloseRequest(active: boolean, onClose: () => void): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!active) return;
    open++;
    const CloseWatcher = (window as { CloseWatcher?: WatcherClass }).CloseWatcher;
    let stop: () => void;
    if (CloseWatcher) {
      const watcher = new CloseWatcher();
      watcher.onclose = () => close.current();
      stop = () => watcher.destroy();
    } else {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !e.defaultPrevented) close.current();
      };
      window.addEventListener("keydown", onKey);
      stop = () => window.removeEventListener("keydown", onKey);
    }
    return () => {
      open--;
      stop();
    };
  }, [active]);
}
