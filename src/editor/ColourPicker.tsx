import { useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { hexToHsv, hsvToHex, parseHex, type Hsv } from "../lib/colour";
import { beginLiveEdit, cancelLiveEdit, endLiveEdit } from "./liveEdit";
import { readRecent, rememberColour } from "./recentColours";
import { Swatch } from "./Swatch";

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Any colour, picked inside the menu so the canvas stays in view and follows
 * along (the browser's own picker covers it on a phone). Undo gets one step
 * per visit. The bar's Done, or closing the menu, keeps the colour; only Cancel
 * puts the old one back.
 */
export function ColourPicker({ value, onPick, onBack }: {
  /** The colour now, as `#rrggbb`. */
  value: string;
  onPick: (color: string) => void;
  /** Back to the swatches. */
  onBack: () => void;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [typed, setTyped] = useState<string | null>(null);
  const [recent] = useState(readRecent);
  const session = useRef({}).current;
  /** The last colour picked in this visit, for the recent ones. */
  const picked = useRef<string | null>(null);

  // Undo, redo or anything else changed the colour: the controls follow. Kept as
  // it is when it already matches, because greys have no hue to read back.
  const own = hsvToHex(hsv);
  const shown = own === value.toLowerCase() ? hsv : hexToHsv(value);

  useLayoutEffect(
    () => () => {
      endLiveEdit(session);
      if (picked.current) rememberColour(picked.current);
    },
    [session],
  );

  const pick = (next: Hsv) => {
    const c = hsvToHex(next);
    setHsv(next);
    if (c === value.toLowerCase()) return;
    beginLiveEdit(session);
    picked.current = c;
    onPick(c);
  };

  const fromPointer = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTyped(null);
    pick({ h: shown.h, s: clamp((e.clientX - r.left) / r.width), v: clamp(1 - (e.clientY - r.top) / r.height) });
  };

  const area = {
    "--hue": hsvToHex({ h: shown.h, s: 1, v: 1 }),
    "--x": `${shown.s * 100}%`,
    "--y": `${(1 - shown.v) * 100}%`,
    "--c": value,
  } as React.CSSProperties;

  return (
    <>
      <div
        className="shade"
        style={area}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && fromPointer(e)}
      >
        {/* The same two values for the keyboard and screen readers. */}
        <input
          type="range" min={0} max={100} aria-label="Saturation" value={Math.round(shown.s * 100)}
          onChange={(e) => pick({ ...shown, s: Number(e.target.value) / 100 })}
        />
        <input
          type="range" min={0} max={100} aria-label="Brightness" value={Math.round(shown.v * 100)}
          onChange={(e) => pick({ ...shown, v: Number(e.target.value) / 100 })}
        />
      </div>
      <input
        className="hue" type="range" min={0} max={359} aria-label="Hue" value={Math.round(shown.h)}
        onChange={(e) => {
          setTyped(null);
          pick({ ...shown, h: Number(e.target.value) });
        }}
      />
      <div className="picker-row">
        <button className="btn picker-back" aria-label="Back to swatches" title="Back to swatches" onClick={onBack}>
          <ChevronLeft size={20} aria-hidden />
        </button>
        <input
          className="hex" aria-label="Colour code" spellCheck={false} autoComplete="off" autoCapitalize="off" maxLength={7}
          value={typed ?? value}
          onChange={(e) => {
            setTyped(e.target.value);
            // Three letters may be the start of six, so they wait until the field is left.
            const c = e.target.value.replace("#", "").length === 6 ? parseHex(e.target.value) : null;
            if (c) pick(hexToHsv(c));
          }}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          onBlur={() => {
            const c = typed === null ? null : parseHex(typed);
            if (c) pick(hexToHsv(c));
            setTyped(null);
          }}
        />
        <button
          className="btn"
          onClick={() => {
            picked.current = null;
            cancelLiveEdit(session);
            onBack();
          }}
        >
          Cancel
        </button>
      </div>
      {recent.length > 0 && (
        <div className="swatch-row" role="radiogroup" aria-label="Recent colours">
          {recent.map((c) => (
            <Swatch key={c} color={c} on={c === value.toLowerCase()} onPick={() => pick(hexToHsv(c))} />
          ))}
        </div>
      )}
    </>
  );
}
