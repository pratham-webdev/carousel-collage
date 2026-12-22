import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";
import { tick } from "../ui/haptics";

export type Icon = ComponentType<LucideProps>;

/**
 * One thumb-sized tool: icon over a short label (PLAN.md §5.3, phone first).
 * `open` marks the tool whose menu is showing: it becomes a tab joined to it.
 * `on` marks a setting that is switched on.
 */
export function Tool({
  icon: I, label, onClick, on, open, primary, danger, disabled, ariaLabel, style,
}: {
  icon: Icon; label: string; onClick: () => void; on?: boolean; open?: boolean; primary?: boolean; danger?: boolean;
  disabled?: boolean; ariaLabel?: string; style?: React.CSSProperties;
}) {
  const cls = ["tool", on && "tool-on", open && "tool-open", primary && "tool-primary", danger && "tool-danger"].filter(Boolean).join(" ");
  return (
    <button
      className={cls}
      onClick={() => {
        tick();
        onClick();
      }}
      disabled={disabled}
      aria-pressed={open ?? on}
      aria-expanded={open}
      aria-label={ariaLabel ?? label}
      title={ariaLabel ?? label}
    >
      <I size={22} strokeWidth={open || on ? 2.2 : 1.9} aria-hidden />
      <span style={style}>{label}</span>
    </button>
  );
}
