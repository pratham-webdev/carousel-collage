import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Italic } from "lucide-react";
import { BUNDLED_FONTS } from "../fonts/bundled";
import { NAME_WIDTHS } from "../fonts/nameWidths";
import { ensureFont, findFamily, useFontReady } from "../fonts/loadFonts";
import type { BundledFamily, FontCategory } from "../fonts/types";
import type { FontRef, TextElement } from "../model/types";
import { DropUp } from "./DropUp";
import { orderFonts, twoRows } from "./fontRows";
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
  100: "Thin", 200: "XLight", 300: "Light", 400: "Regular", 500: "Medium",
  600: "Semi", 700: "Bold", 800: "XBold", 900: "Black",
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

/** The Font menu in the tray: kinds, two rows of names that swipe as one, then weight and italic by the thumb (PLAN.md §5.6). Changes apply at once. */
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

  // The chosen weight starts in view, even when the row has to scroll.
  const weightsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    weightsRef.current?.querySelector<HTMLElement>(".on")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [el.font.family]);

  // The chosen font starts in view.
  const rowsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = rowsRef.current;
    const on = box?.querySelector<HTMLElement>(".on");
    if (box && on && on.offsetLeft + on.offsetWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, []);

  // The padding around a name counts too: about two ems of it, with the gap.
  const rows = twoRows(orderFonts(BUNDLED_FONTS, cat, recent), (f) => NAME_WIDTHS[f.family] + 2);

  return (
    <DropUp title="Font" onClose={onClose}>
      <div className="chips" role="tablist" aria-label="Font kinds">
        {CATEGORIES.map((c) => (
          <button key={c.id} role="tab" aria-selected={cat === c.id} className={`chip${cat === c.id ? " on" : ""}`} onClick={() => {
              setCat(c.id);
              rowsRef.current!.scrollLeft = 0; // a new kind starts at its beginning
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="font-rows" role="listbox" aria-label="Fonts" ref={rowsRef}>
        {rows.map((row, i) => (
          <div key={i} role="presentation">
            {row.map((f) => (
              <FontTile
                key={f.family}
                f={f}
                on={f.family === el.font.family}
                recent={cat === "all" && recent.includes(f.family)}
                onPick={() => choose(f)}
              />
            ))}
          </div>
        ))}
      </div>
      {family && (
        <div className="font-style">
          <div className="seg seg-scroll" role="radiogroup" aria-label="Weight" ref={weightsRef}>
            {family.weights.map((w) => (
              <button
                key={w}
                role="radio"
                aria-checked={el.font.weight === w}
                className={el.font.weight === w ? "on" : ""}
                style={{ fontFamily: `"${el.font.family}", system-ui`, fontWeight: w }}
                onClick={() => void applyText(el.id, { font: { ...el.font, weight: w } })}
              >
                {WEIGHT_NAMES[w] ?? w}
              </button>
            ))}
          </div>
          {family.italic && (
            <button
              className={`italic-toggle${el.font.style === "italic" ? " on" : ""}`}
              aria-pressed={el.font.style === "italic"}
              aria-label="Italic"
              style={{ fontFamily: `"${el.font.family}", system-ui` }}
              onClick={() => void applyText(el.id, { font: { ...el.font, style: el.font.style === "italic" ? "normal" : "italic" } })}
            >
              <Italic size={18} aria-hidden />
            </button>
          )}
        </div>
      )}
    </DropUp>
  );
}

/**
 * A font's name in its own face. The tile has that face's width before the face
 * arrives, so nothing moves under the finger; the file loads as the tile nears view.
 */
function FontTile({ f, on, recent, onPick }: { f: BundledFamily; on: boolean; recent: boolean; onPick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const font: FontRef = { family: f.family, weight: nearestWeight(f.weights, 400), style: "normal" };
  const ready = useFontReady(font, false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        void ensureFont(font);
        io.disconnect();
      },
      // The rows clip their own sideways scroll, so the margin has to be theirs.
      { root: node.closest(".font-rows"), rootMargin: "0px 160px" },
    );
    io.observe(node);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <button
      ref={ref}
      role="option"
      aria-selected={on}
      aria-description={recent ? "Used recently" : undefined}
      className={`font-row${on ? " on" : ""}`}
      style={{ "--name": `${NAME_WIDTHS[f.family]}em`, fontFamily: ready ? `"${f.family}"` : undefined, fontWeight: font.weight } as React.CSSProperties}
      onClick={onPick}
    >
      {f.family}
    </button>
  );
}
