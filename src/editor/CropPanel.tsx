import { useEffect } from "react";
import { showTurn } from "../canvas/turning";
import { clampFill, MAX_ZOOM, resetFill } from "../model/photoFit";
import type { PhotoFit } from "../model/types";
import { getPreview } from "../photos/photoCache";
import { isFree, photoArea, showsPhoto } from "../model/shapes";
import { useEditorStore } from "../store/editorStore";
import { DropUp } from "./DropUp";
import { Slider } from "./TextStylePanel";

const RATIOS: { label: string; r: number | "original" }[] = [
  { label: "Original", r: "original" },
  { label: "1:1", r: 1 },
  { label: "4:5", r: 4 / 5 },
  { label: "3:4", r: 3 / 4 },
  { label: "16:9", r: 16 / 9 },
  { label: "9:16", r: 9 / 16 },
];

/**
 * Crop controls (PLAN.md §5.3): drag or pinch the photo inside the window, or
 * use the sliders; pick a shape for the window (freeform photos). The whole
 * photo shows dimmed outside the window while cropping. A frame you can move
 * is cropped in the same way as a photo; a template's own keeps its shape.
 */
export function CropPanel({ id, onDone }: { id: string; onDone: () => void }) {
  const el = useEditorStore((s) => s.doc.elements.find((e) => e.id === id));
  const fill = useEditorStore((s) => s.fills[id]);
  const commitFit = useEditorStore((s) => s.commitFit);
  const commitFill = useEditorStore((s) => s.commitFill);
  const commitBox = useEditorStore((s) => s.commitBox);
  const mode = useEditorStore((s) => s.meta.mode);
  useEffect(() => () => showTurn(null), []);
  if (!el || !showsPhoto(el, fill ? { [id]: fill } : {})) return null;
  const isPhoto = el.kind === "photo";
  // Letters give a text its shape.
  const words = el.kind === "text";
  const boxed = words || isFree(el, mode);
  const blobId = isPhoto ? el.blobId : fill?.blobId;
  if (!blobId) return null;
  const fit: PhotoFit = isPhoto ? el.fit : fill!;
  const image = getPreview(blobId);

  const set = (patch: Partial<PhotoFit>) => {
    let next = { ...fit, ...patch };
    if (image) next = clampFill(next, photoArea(el).w, photoArea(el).h, image.width, image.height);
    if (isPhoto) commitFit(id, { zoom: next.zoom, offsetX: next.offsetX, offsetY: next.offsetY, rotation: next.rotation });
    else commitFill(id, { ...fill, ...next, blobId });
  };

  const setRatio = (r: number | "original") => {
    const ratio = r === "original" ? (image ? image.width / image.height : el.box.w / el.box.h) : r;
    const area = el.box.w * el.box.h;
    const w = Math.round(Math.sqrt(area * ratio));
    const h = Math.round(area / w);
    const cx = el.box.x + el.box.w / 2;
    const cy = el.box.y + el.box.h / 2;
    commitBox(id, { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h });
  };
  const current = el.box.w / el.box.h;
  const originalRatio = image ? image.width / image.height : null;
  const isOn = (r: number | "original") =>
    Math.abs(current - (r === "original" ? (originalRatio ?? -1) : r)) < 0.01;

  return (
    <DropUp title="Crop" onClose={onDone}>
      {boxed && !words && (
        <div className="chips" role="radiogroup" aria-label="Crop shape">
          {RATIOS.map((x) => (
            <button key={x.label} role="radio" aria-checked={isOn(x.r)} className={`chip${isOn(x.r) ? " on" : ""}`} onClick={() => setRatio(x.r)}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      <Slider label="Zoom" value={fit.zoom} min={1} max={MAX_ZOOM} step={0.01} format={(v) => `${v.toFixed(1)}×`} onChange={(v) => set({ zoom: v })} />
      <Slider label="Straighten" value={fit.rotation} min={-45} max={45} step={0.5} format={(v) => `${Math.round(v * 10) / 10}°`} onChange={(v) => set({ rotation: v })}
        fromZero catchZero={1} onSlide={(v) => showTurn(v === null ? null : { box: el.box, angle: v, caught: v === 0 })} />
      {boxed ? (
        <p className="dropup-hint">Drag the photo to move it, pinch to zoom, double-tap to reset</p>
      ) : (
        <div className="hint-row">
          <p className="dropup-hint">Drag to move, pinch to zoom</p>
          <button className="btn" onClick={() => fill && commitFill(id, resetFill(fill))} aria-label="Reset crop">Reset</button>
        </div>
      )}
    </DropUp>
  );
}
