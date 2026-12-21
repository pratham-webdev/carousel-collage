import { useState } from "react";
import { Plus } from "lucide-react";
import { DropUp } from "./DropUp";
import { photoColours } from "../photos/photoColours";
import { useEditorStore } from "../store/editorStore";
import { beginLiveEdit, endLiveEdit } from "./liveEdit";

/** Two rows by the thumb: neutrals, then one strong shade per hue. Anything else: the picker at the end. */
export const PALETTE = [
  "#000000", "#ffffff", "#f4f1ea", "#1d1b18", "#8c8577", "#e0457b", "#b0204f",
  "#ff8a3d", "#ffd23f", "#3ddc97", "#1b7f5a", "#3d7eff", "#8a5cff",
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

/** Colours taken from the photos in this project, for text and shapes that match them. */
function usePhotoColours() {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const [ids] = useState(() => [
    ...Object.values(fills).map((f) => f.blobId),
    ...doc.elements.flatMap((e) => (e.kind === "photo" ? [e.blobId] : [])),
  ]);
  return useState(() => photoColours(ids))[0];
}

/** The Colour menu: two rows of colours and a picker for any other, then colours from your photos, then recent ones. */
export function ColourPanel({ title = "Colour", current, onPick, onClose }: {
  title?: string; current?: string; onPick: (color: string) => void; onClose: () => void;
}) {
  const [recent, setRecent] = useState(readRecent);
  const fromPhotos = usePhotoColours();
  const pick = (c: string) => {
    onPick(c);
    remember(c);
    setRecent(readRecent());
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
      <div className="swatch-grid" role="radiogroup" aria-label="Palette">
        {PALETTE.map(swatch)}
        <label className="swatch swatch-custom" aria-label="Pick any colour" title="Pick any colour">
          <Plus size={18} strokeWidth={2.6} aria-hidden />
          <input
            type="color"
            value={current && HEX.test(current) ? current : "#000000"}
            onFocus={(e) => beginLiveEdit(e.currentTarget)}
            onChange={(e) => onPick(e.target.value)}
            onBlur={(e) => {
              endLiveEdit(e.currentTarget);
              remember(e.target.value);
              setRecent(readRecent());
            }}
          />
        </label>
      </div>
      {fromPhotos.length > 0 && (
        <>
          <div className="dropup-label">From your photos</div>
          <div className="swatch-row" role="radiogroup" aria-label="Colours from your photos">
            {fromPhotos.map(swatch)}
          </div>
        </>
      )}
      {recent.length > 0 && (
        <>
          <div className="dropup-label">Recent</div>
          <div className="swatch-row" role="radiogroup" aria-label="Recent colours">
            {recent.map(swatch)}
          </div>
        </>
      )}
    </DropUp>
  );
}
