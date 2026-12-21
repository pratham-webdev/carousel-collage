import { useState } from "react";
import { Pipette } from "lucide-react";
import { DropUp } from "./DropUp";
import { beginLiveEdit, endLiveEdit } from "./liveEdit";

/** Neutrals, then each hue light → deep. */
export const PALETTE = [
  "#000000", "#1d1b18", "#4a4743", "#8c8577", "#d8d2c6", "#f4f1ea", "#ffffff",
  "#ffd1dc", "#ff8fab", "#e0457b", "#b0204f", "#ffd6a5", "#ff8a3d", "#d9480f",
  "#fff3b0", "#ffd23f", "#c99a00", "#c7f9cc", "#3ddc97", "#1b7f5a", "#bde0fe",
  "#3d7eff", "#1d3fa8", "#e0c3fc", "#8a5cff", "#4b2a99", "#c9a77c", "#7a5230",
];

const RECENT_KEY = "recent-colours";
const HEX = /^#[0-9a-f]{6}$/i;

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((c) => typeof c === "string" && HEX.test(c)).slice(0, 8) : [];
  } catch {
    return [];
  }
}

function remember(c: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([c, ...readRecent().filter((x) => x !== c)].slice(0, 8)));
  } catch {
    // ignore
  }
}

/** Colour drop-up: recent colours, a palette, and any colour by hex or the system picker. */
export function ColourPanel({ title = "Colour", current, onPick, onClose }: {
  title?: string; current?: string; onPick: (color: string) => void; onClose: () => void;
}) {
  const [recent, setRecent] = useState(readRecent);
  const [hex, setHex] = useState(current && HEX.test(current) ? current : "");
  const pick = (c: string) => {
    onPick(c);
    remember(c);
    setRecent(readRecent());
    setHex(c);
  };
  const swatch = (c: string) => (
    <button
      key={c}
      role="radio"
      aria-checked={current?.toLowerCase() === c.toLowerCase()}
      aria-label={c}
      className={`swatch${current?.toLowerCase() === c.toLowerCase() ? " on" : ""}`}
      style={{ background: c }}
      onClick={() => pick(c)}
    />
  );
  return (
    <DropUp title={title} onClose={onClose}>
      {recent.length > 0 && (
        <>
          <div className="dropup-label">Recent</div>
          <div className="swatch-row" role="radiogroup" aria-label="Recent colours">
            {recent.map(swatch)}
          </div>
        </>
      )}
      <div className="swatch-grid" role="radiogroup" aria-label="Palette">
        {PALETTE.map(swatch)}
      </div>
      <div className="hex-row">
        <span className="hex-preview" style={{ background: HEX.test(hex) ? hex : "transparent" }} />
        <input
          className="hex-input"
          value={hex}
          placeholder="#RRGGBB"
          maxLength={7}
          spellCheck={false}
          autoCapitalize="off"
          aria-label="Hex colour"
          onChange={(e) => {
            const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
            setHex(v);
            if (HEX.test(v)) onPick(v);
          }}
          onBlur={() => HEX.test(hex) && remember(hex)}
        />
        <label className="btn btn-icon picker-btn">
          <Pipette size={18} aria-hidden />
          Pick
          <input
            type="color"
            value={HEX.test(hex) ? hex : "#000000"}
            onFocus={(e) => beginLiveEdit(e.currentTarget)}
            onChange={(e) => {
              setHex(e.target.value);
              onPick(e.target.value);
            }}
            onBlur={(e) => {
              endLiveEdit(e.currentTarget);
              remember(e.target.value);
              setRecent(readRecent());
            }}
          />
        </label>
      </div>
    </DropUp>
  );
}
