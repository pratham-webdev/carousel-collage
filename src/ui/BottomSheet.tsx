import { useEffect, useRef } from "react";
import { SwipeHandle } from "./SwipeHandle";

/** A short modal panel at the bottom of the screen. Back, Escape, a tap outside and a swipe down close it. */
export function BottomSheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet sheet-low" aria-label={label} closedby="any" onClose={onClose}>
      <SwipeHandle panel={ref} onClose={() => ref.current?.close()} />
      {children}
    </dialog>
  );
}
