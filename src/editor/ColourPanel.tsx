import { useState } from "react";
import { Plus } from "lucide-react";
import { HEX } from "../lib/colour";
import { photoColours } from "../photos/photoColours";
import { useEditorStore } from "../store/editorStore";
import { ColourPicker } from "./ColourPicker";
import { DropUp } from "./DropUp";
import { Swatch } from "./Swatch";

/** The same in every project: seven true greys, then six solid colours with the picker after them. */
const PALETTE: [color: string, name: string][] = [
  ["#000000", "Black"], ["#333333", "Charcoal"], ["#666666", "Dark grey"], ["#999999", "Grey"],
  ["#cccccc", "Light grey"], ["#eeeeee", "Pale grey"], ["#ffffff", "White"],
  ["#e5342b", "Red"], ["#ff8a1f", "Orange"], ["#ffd21f", "Yellow"], ["#1f9d55", "Green"], ["#2563eb", "Blue"], ["#8b3fd9", "Purple"],
];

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

/** The Colour menu: the standard colours, then colours from your photos. + swaps them for a picker with every colour. */
export function ColourPanel({ title = "Colour", current = "#000000", onPick, onClose, picker, showPicker, toSwatches }: {
  title?: string; current?: string; onPick: (color: string) => void; onClose: () => void;
  /** The picker with every colour is showing; the tray keeps track, as its tool steps back from it. */
  picker: boolean; showPicker: () => void; toSwatches: () => void;
}) {
  const fromPhotos = usePhotoColours();
  const now = current.toLowerCase();
  const listed = PALETTE.some(([c]) => c === now) || fromPhotos.includes(now);
  return (
    <DropUp title={title} onClose={onClose}>
      {picker ? (
        <ColourPicker value={HEX.test(current) ? current : "#000000"} onPick={onPick} onCancel={toSwatches} />
      ) : (
        <>
          <div className="swatch-grid" role="radiogroup" aria-label="Standard colours">
            {PALETTE.map(([c, name]) => (
              <Swatch key={c} color={c} name={name} on={c === now} onPick={onPick} />
            ))}
            <button className={`swatch swatch-custom${listed ? "" : " on"}`} aria-label="Pick any colour" title="Pick any colour" onClick={showPicker}>
              <Plus size={18} strokeWidth={2.6} aria-hidden />
            </button>
          </div>
          {fromPhotos.length > 0 && (
            <>
              <div className="dropup-label">From your photos</div>
              <div className="swatch-row" role="radiogroup" aria-label="Colours from your photos">
                {fromPhotos.map((c) => (
                  <Swatch key={c} color={c} on={c === now} onPick={onPick} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </DropUp>
  );
}
