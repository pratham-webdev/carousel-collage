import { useState } from "react";
import { ChevronRight, TextAlignCenter, TextAlignEnd, TextAlignStart } from "lucide-react";
import { withMeasuredHeight } from "../canvas/textLayout";
import { DEFAULT_LINE_HEIGHT } from "../canvas/textLayout";
import { findFamily } from "../fonts/loadFonts";
import type { TextElement } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { DropUp } from "./DropUp";
import { FontPicker } from "./FontPicker";
import { liveRangeProps } from "./liveEdit";
import { applyText } from "./textActions";

const WEIGHT_NAMES: Record<number, string> = {
  100: "Thin", 200: "XLight", 300: "Light", 400: "Regular", 500: "Medium",
  600: "Semi", 700: "Bold", 800: "XBold", 900: "Black",
};

/**
 * Text settings drop-up: font, weight, italic, size, line height, letter
 * spacing and alignment. Sliders redraw live; each drag is one undo step.
 */
export function TextStylePanel({ el, onClose }: { el: TextElement; onClose: () => void }) {
  const update = useEditorStore((s) => s.updateElement);
  const [fonts, setFonts] = useState(false);
  const family = findFamily(el.font.family);
  const lineHeight = el.lineHeight ?? DEFAULT_LINE_HEIGHT;
  // Letter spacing is stored in rpx; the slider works in em so it suits any size.
  const spacingEm = (el.letterSpacing ?? 0) / el.size;

  /** Live change that keeps the top edge and re-measures height. */
  const setLive = (patch: Partial<TextElement>) => {
    const cur = useEditorStore.getState().doc.elements.find((e) => e.id === el.id);
    if (!cur || cur.kind !== "text") return;
    const sized = withMeasuredHeight({ ...cur, ...patch });
    update(el.id, { ...patch, box: sized.box });
  };

  /** Size about the centre, with the wrap width scaling along (like Bigger/Smaller). */
  const setSize = (size: number) => {
    const cur = useEditorStore.getState().doc.elements.find((e) => e.id === el.id);
    if (!cur || cur.kind !== "text") return;
    const k = size / cur.size;
    const w = Math.round(cur.box.w * k);
    const cx = cur.box.x + cur.box.w / 2;
    const cy = cur.box.y + cur.box.h / 2;
    const sized = withMeasuredHeight({
      ...cur, size, letterSpacing: cur.letterSpacing ? cur.letterSpacing * k : cur.letterSpacing, box: { ...cur.box, w },
    });
    update(el.id, {
      size,
      letterSpacing: sized.letterSpacing,
      box: { ...sized.box, x: Math.round(cx - w / 2), y: Math.round(cy - sized.box.h / 2) },
    });
  };

  return (
    <DropUp title="Text style" onClose={onClose}>
      <button className="font-current" onClick={() => setFonts(true)}>
        <span style={{ fontFamily: `"${el.font.family}", system-ui`, fontWeight: el.font.weight, fontStyle: el.font.style }}>
          {el.font.family}
        </span>
        <ChevronRight size={20} aria-hidden />
      </button>

      {family && (
        <div className="chips" role="radiogroup" aria-label="Weight">
          {family.weights.map((w) => (
            <button
              key={w}
              role="radio"
              aria-checked={el.font.weight === w}
              className={`chip${el.font.weight === w ? " on" : ""}`}
              style={{ fontWeight: w }}
              onClick={() => void applyText(el.id, { font: { ...el.font, weight: w } })}
            >
              {WEIGHT_NAMES[w] ?? w}
            </button>
          ))}
          {family.italic && (
            <button
              className={`chip${el.font.style === "italic" ? " on" : ""}`}
              aria-pressed={el.font.style === "italic"}
              style={{ fontStyle: "italic" }}
              onClick={() => void applyText(el.id, { font: { ...el.font, style: el.font.style === "italic" ? "normal" : "italic" } })}
            >
              Italic
            </button>
          )}
        </div>
      )}

      <Slider label="Size" value={el.size} min={16} max={400} step={1} format={(v) => `${Math.round(v)}`} onChange={setSize} />
      <Slider
        label="Line height"
        value={lineHeight}
        min={0.7}
        max={2.4}
        step={0.05}
        format={(v) => v.toFixed(2)}
        onChange={(v) => setLive({ lineHeight: Math.round(v * 100) / 100 })}
      />
      <Slider
        label="Letter spacing"
        value={spacingEm}
        min={-0.1}
        max={0.6}
        step={0.01}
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
            <Icon size={20} aria-hidden />
          </button>
        ))}
      </div>
      {fonts && <FontPicker el={el} onClose={() => setFonts(false)} />}
    </DropUp>
  );
}

export function Slider({ label, value, min, max, step, format, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <label className="slider">
      <span className="slider-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          // Chrome sends a last "change" after release with the same value: not a new edit.
          const v = Number(e.target.value);
          if (Math.abs(v - value) >= step / 2) onChange(v);
        }}
        {...liveRangeProps()}
      />
      <output className="slider-value">{format(value)}</output>
    </label>
  );
}
