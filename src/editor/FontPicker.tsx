import { useEffect, useRef, useState } from "react";
import { BUNDLED_FONTS } from "../fonts/bundled";
import { ensureFont, findFamily, useFontReady } from "../fonts/loadFonts";
import type { BundledFamily, FontCategory } from "../fonts/types";
import type { FontRef, TextElement } from "../model/types";
import { applyText } from "./textActions";

const CATEGORIES: { id: FontCategory | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
  { id: "display", label: "Display" },
  { id: "script", label: "Script" },
  { id: "mono", label: "Mono" },
];
const RECENT_KEY = "recent-fonts";
const WEIGHT_NAMES: Record<number, string> = {
  100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium",
  600: "Semibold", 700: "Bold", 800: "Extra bold", 900: "Black",
};

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function pushRecent(family: string) {
  const next = [family, ...readRecent().filter((f) => f !== family)].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

function nearestWeight(weights: number[], want: number) {
  return weights.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), weights[0]);
}

/** Bottom sheet for choosing a font, weight and italic (PLAN.md §5.6). Changes apply at once. */
export function FontPicker({ el, onClose }: { el: TextElement; onClose: () => void }) {
  const [cat, setCat] = useState<FontCategory | "all">("all");
  const [recent] = useState(readRecent);
  const family = findFamily(el.font.family);

  const choose = (f: BundledFamily) => {
    pushRecent(f.family);
    const font: FontRef = {
      family: f.family,
      weight: nearestWeight(f.weights, el.font.weight),
      style: f.italic ? el.font.style : "normal",
    };
    void applyText(el.id, { font });
  };

  const recentFamilies = recent.map((r) => findFamily(r)).filter((f): f is BundledFamily => !!f);
  const list = BUNDLED_FONTS.filter((f) => cat === "all" || f.category === cat);

  return (
    <div className="sheet-backdrop see-through" onClick={onClose}>
      <div className="sheet font-sheet" role="dialog" aria-label="Font" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Font</h2>
          <button className="btn" onClick={onClose}>
            Done
          </button>
        </div>
        <div className="chips" role="tablist">
          {CATEGORIES.map((c) => (
            <button key={c.id} role="tab" aria-selected={cat === c.id} className={`chip${cat === c.id ? " on" : ""}`} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="font-list" role="listbox" aria-label="Fonts">
          {cat === "all" && recentFamilies.length > 0 && (
            <>
              <div className="font-group">Recent</div>
              {recentFamilies.map((f) => (
                <FontRow key={`r-${f.family}`} f={f} on={f.family === el.font.family} onPick={() => choose(f)} />
              ))}
              <div className="font-group">All fonts</div>
            </>
          )}
          {list.map((f) => (
            <FontRow key={f.family} f={f} on={f.family === el.font.family} onPick={() => choose(f)} />
          ))}
        </div>
        {family && (
          <div className="font-style">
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
            </div>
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
      </div>
    </div>
  );
}

/** A font name drawn in its own face. The face loads only when the row scrolls into view. */
function FontRow({ f, on, onPick }: { f: BundledFamily; on: boolean; onPick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const font: FontRef = { family: f.family, weight: nearestWeight(f.weights, 400), style: "normal" };
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true);
        io.disconnect();
      }
    }, { rootMargin: "120px" });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (visible) void ensureFont(font);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  return (
    <button ref={ref} role="option" aria-selected={on} className={`font-row${on ? " on" : ""}`} onClick={onPick}>
      <FontName font={font} />
      <small>{f.category}</small>
    </button>
  );
}

function FontName({ font }: { font: FontRef }) {
  const ready = useFontReadyPassive(font);
  return <span style={{ fontFamily: ready ? `"${font.family}"` : undefined, fontWeight: font.weight }}>{font.family}</span>;
}

// useFontReady also starts loading; rows load only when visible, so this is just the read.
function useFontReadyPassive(font: FontRef) {
  return useFontReady(font, false);
}
