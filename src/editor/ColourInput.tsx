import { useLayoutEffect, useRef } from "react";
import { beginLiveEdit, endLiveEdit } from "./liveEdit";

/** The browser's colour picker. The canvas follows it live, and undo gets one step per visit. */
export function ColourInput({ value, onPick, onDone }: {
  value: string;
  onPick: (color: string) => void;
  /** The picker was left, with the last colour. */
  onDone?: (color: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  // Removed while in use, it gets no blur event, which would leave undo paused.
  useLayoutEffect(() => {
    const input = ref.current;
    return () => endLiveEdit(input);
  }, []);
  return (
    <input
      ref={ref}
      type="color"
      value={value}
      onFocus={(e) => beginLiveEdit(e.currentTarget)}
      onChange={(e) => {
        beginLiveEdit(e.currentTarget); // some browsers don't focus it
        onPick(e.target.value);
      }}
      onBlur={(e) => {
        endLiveEdit(e.currentTarget);
        onDone?.(e.target.value);
      }}
    />
  );
}
