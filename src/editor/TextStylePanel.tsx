import { useRef, useState } from "react";
import { TextAlignCenter, TextAlignEnd, TextAlignStart } from "lucide-react";
import { DEFAULT_LINE_HEIGHT, widenToKeepLines } from "../canvas/textLayout";
import type { TextElement } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { DropUp } from "./DropUp";
import { liveRangeProps } from "./liveEdit";
import { maxTextWidth } from "./textActions";

/**
 * The Style menu: size, line height, letter spacing and alignment. Font and
 * weight live in the Font menu. Sliders redraw live; each drag is one undo step.
 */
export function TextStylePanel({ el, onClose }: { el: TextElement; onClose: () => void }) {
  const update = useEditorStore((s) => s.updateElement);
  const lineHeight = el.lineHeight ?? DEFAULT_LINE_HEIGHT;
  // Letter spacing is stored in rpx; the slider works in em so it suits any size.
  const spacingEm = (el.letterSpacing ?? 0) / el.size;

  /** Live change that keeps the top edge and re-measures height. */
  const setLive = (patch: Partial<TextElement>) => {
    const cur = useEditorStore.getState().doc.elements.find((e) => e.id === el.id);
    if (!cur || cur.kind !== "text") return;
    const sized = widenToKeepLines(cur, { ...cur, ...patch }, maxTextWidth());
    update(el.id, { ...patch, box: sized.box });
  };

  /**
   * Size about the centre. The box keeps its width; it only widens when the
   * bigger text would otherwise wrap onto more lines. Letter spacing scales along.
   */
  const setSize = (size: number) => {
    const cur = useEditorStore.getState().doc.elements.find((e) => e.id === el.id);
    if (!cur || cur.kind !== "text" || size === cur.size) return;
    const k = size / cur.size;
    const cy = cur.box.y + cur.box.h / 2;
    const letterSpacing = cur.letterSpacing ? Math.round(cur.letterSpacing * k * 10) / 10 : cur.letterSpacing;
    const sized = widenToKeepLines(cur, { ...cur, size, letterSpacing }, maxTextWidth());
    update(el.id, {
      size,
      letterSpacing,
      box: { ...sized.box, y: Math.round(cy - sized.box.h / 2) },
    });
  };

  return (
    <DropUp title="Text style" onClose={onClose}>
      <Slider
        label="Size"
        value={el.size}
        min={16}
        max={400}
        step={1}
        typedRange={[4, 1200]}
        format={(v) => `${Math.round(v)}`}
        onChange={(v) => setSize(Math.round(v))}
      />
      <Slider
        label="Line height"
        value={lineHeight}
        min={0.7}
        max={2.4}
        step={0.05}
        typedRange={[0.5, 5]}
        format={(v) => v.toFixed(2)}
        onChange={(v) => setLive({ lineHeight: Math.round(v * 100) / 100 })}
      />
      <Slider
        label="Spacing"
        value={spacingEm}
        min={-0.1}
        max={0.6}
        step={0.01}
        fromZero
        typedRange={[-0.3, 3]}
        format={(v) => v.toFixed(2)}
        onChange={(v) => setLive({ letterSpacing: Math.round(v * el.size * 10) / 10 })}
      />

      <div className="seg seg-3" role="radiogroup" aria-label="Alignment">
        {(
          [
            ["left", TextAlignStart, "Left"],
            ["center", TextAlignCenter, "Centre"],
            ["right", TextAlignEnd, "Right"],
          ] as const
        ).map(([a, Icon, label]) => (
          <button key={a} role="radio" aria-checked={el.align === a} aria-label={`Align ${label.toLowerCase()}`} className={el.align === a ? "on" : ""} onClick={() => update(el.id, { align: a })}>
            <span className="seg-inline">
              <Icon size={18} aria-hidden />
              {label}
            </span>
          </button>
        ))}
      </div>
    </DropUp>
  );
}

/**
 * A slider with a number field beside it. Drag for quick changes; tap the
 * number to type an exact value, which may go past the slider's range up to
 * `typedRange`. A typed value is one undo step.
 */
export function Slider({ label, value, min, max, step, format, onChange, typedRange, fromZero = false, catchZero = 0, onSlide }: {
  label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
  /** Limits for typed values; defaults to the slider's own range. */
  typedRange?: [number, number];
  /** Zero is the resting value: the track fills from there, with a tick to mark it. */
  fromZero?: boolean;
  /** Dragging within this distance of zero stops at zero. Arrow keys and typing don't. */
  catchZero?: number;
  /** The value while a finger drags the slider, then null. */
  onSlide?: (v: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const byKeys = useRef(false);
  const range = liveRangeProps();
  // While not being typed in, the field follows drags and undo.
  const shown = format(value);
  const untouched = String(parseFloat(shown));

  const commit = () => {
    if (draft === null) return;
    // Left as it was: the field shows a rounded number, so saving it would change the value.
    if (draft === untouched) return setDraft(null);
    const n = parseFloat(draft.replace(",", "."));
    setDraft(null);
    if (!Number.isFinite(n)) return;
    const [lo, hi] = typedRange ?? [min, max];
    const v = Math.min(hi, Math.max(lo, n));
    if (Math.abs(v - value) > 1e-9) onChange(v);
  };

  // The thumb's centre travels between half a thumb (14px) from each end.
  const at = (v: number) => {
    const f = (Math.min(max, Math.max(min, v)) - min) / (max - min);
    return `calc(14px + ${f} * (100% - 28px))`;
  };
  const [from, to] = fromZero ? [at(Math.min(0, value)), at(Math.max(0, value))] : ["0px", at(value)];
  return (
    <div className={`slider${fromZero ? " slider-zero" : ""}`} style={{ "--from": from, "--to": to, "--zero": at(0) } as React.CSSProperties}>
      <label className="slider-label" htmlFor={`slider-${label}`}>
        {label}
      </label>
      <input
        id={`slider-${label}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => {
          // Chrome sends a last "change" after release with the same value: not a new edit.
          const raw = Number(e.target.value);
          const v = !byKeys.current && Math.abs(raw) <= catchZero ? 0 : raw;
          if (Math.abs(v - value) < step / 2) return;
          onChange(v);
          if (!byKeys.current) onSlide?.(v);
        }}
        {...range}
        onPointerDown={(e) => {
          byKeys.current = false;
          range.onPointerDown(e);
        }}
        onKeyDown={(e) => {
          byKeys.current = true;
          range.onKeyDown(e);
        }}
        onPointerUp={(e) => {
          range.onPointerUp(e);
          onSlide?.(null);
        }}
        onPointerCancel={(e) => {
          range.onPointerCancel(e);
          onSlide?.(null);
        }}
        onBlur={(e) => {
          range.onBlur(e);
          onSlide?.(null);
        }}
      />
      <input
        className="slider-value"
        type="text"
        inputMode="decimal"
        enterKeyHint="done"
        aria-label={`${label} value`}
        value={draft ?? shown}
        onFocus={(e) => {
          setDraft(untouched);
          requestAnimationFrame(() => e.target.select());
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
          if (e.key === "Escape") {
            e.preventDefault(); // leaves the field, not the menu
            setDraft(null);
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
        }}
      />
    </div>
  );
}
