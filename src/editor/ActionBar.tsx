import { useState } from "react";
import { newFill, newFit } from "../model/photoFit";
import { newTextElement } from "../canvas/textLayout";
import type { Background, Element, ShapeElement, TextElement } from "../model/types";
import { emptyFrameIds, uid, useEditorStore } from "../store/editorStore";
import { FontPicker } from "./FontPicker";
import { scaleText } from "./textActions";

export const SWATCHES = [
  "#000000", "#ffffff", "#f4f1ea", "#1d1b18", "#e0457b",
  "#ff8a3d", "#ffd23f", "#3ddc97", "#3d7eff", "#8a5cff",
];

export const BACKGROUNDS: { label: string; bg: Background }[] = [
  { label: "Black", bg: { type: "solid", color: "#000000" } },
  { label: "White", bg: { type: "solid", color: "#ffffff" } },
  { label: "Cream", bg: { type: "solid", color: "#f4f1ea" } },
  { label: "Charcoal", bg: { type: "solid", color: "#1d1b1f" } },
  {
    label: "Dusk",
    bg: { type: "gradient", angle: 0, stops: [{ offset: 0, color: "#2b1d4a" }, { offset: 1, color: "#e0457b" }] },
  },
  {
    label: "Sand",
    bg: { type: "gradient", angle: 0, stops: [{ offset: 0, color: "#f4e3c8" }, { offset: 1, color: "#c9a77c" }] },
  },
];

type Props = {
  /** Open the photo picker; frameId targets a template frame. */
  openPicker: (frameId: string | null) => void;
  /** Centre of the visible part of the canvas, rpx. */
  visibleCentre: () => { x: number; y: number };
};

/** The bottom bar: actions for whatever is selected (PLAN.md §5.3). */
export function ActionBar({ openPicker, visibleCentre }: Props) {
  const mode = useEditorStore((s) => s.meta.mode);
  const doc = useEditorStore((s) => s.doc);
  const selectedId = useEditorStore((s) => s.selectedId);
  const cropId = useEditorStore((s) => s.cropId);
  const selected = selectedId ? doc.elements.find((e) => e.id === selectedId) : undefined;
  const [menu, setMenu] = useState<"shape" | "background" | null>(null);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const addElements = useEditorStore((s) => s.addElements);
  const setEditingText = useEditorStore((s) => s.setEditingText);

  if (editingTextId && selected?.id === editingTextId) return <TypingBar />;

  if (mode === "template") {
    if (selected?.kind === "text") {
      return (
        <footer className="actionbar">
          <div className="ab-scroll">
            <TextTools el={selected} />
          </div>
        </footer>
      );
    }
    return <TemplateBar openPicker={openPicker} />;
  }

  if (cropId && selected?.id === cropId) return <CropBar id={cropId} />;

  if (!selected) {
    return (
      <footer className="actionbar">
        {menu === "shape" && <ShapeMenu onDone={() => setMenu(null)} visibleCentre={visibleCentre} />}
        {menu === "background" && <BackgroundMenu onDone={() => setMenu(null)} />}
        <div className="ab-scroll">
          <button className="ab-btn ab-primary" onClick={() => openPicker(null)}>
            Add photos
          </button>
          <button
            className="ab-btn"
            onClick={() => {
              const el = newTextElement(visibleCentre(), doc.background);
              addElements([el]);
              setEditingText(el.id);
            }}
          >
            Text
          </button>
          <button className={`ab-btn${menu === "shape" ? " ab-on" : ""}`} onClick={() => setMenu(menu === "shape" ? null : "shape")}>
            Shape
          </button>
          <button
            className={`ab-btn${menu === "background" ? " ab-on" : ""}`}
            onClick={() => setMenu(menu === "background" ? null : "background")}
          >
            Background
          </button>
          <span className="ab-hint">Tap something to edit it · double-tap a photo to crop, or text to type</span>
        </div>
      </footer>
    );
  }

  return (
    <footer className="actionbar">
      <div className="ab-scroll">
        {selected.kind === "photo" && <PhotoTools el={selected} />}
        {selected.kind === "shape" && <ShapeTools el={selected} />}
        {selected.kind === "text" && <TextTools el={selected} />}
        <LayerTools id={selected.id} />
      </div>
    </footer>
  );
}

function TemplateBar({ openPicker }: { openPicker: (frameId: string | null) => void }) {
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const selectedId = useEditorStore((s) => s.selectedId);
  const commitFill = useEditorStore((s) => s.commitFill);
  const select = useEditorStore((s) => s.select);
  const selectedFill = selectedId ? fills[selectedId] : undefined;
  const emptyCount = emptyFrameIds({ doc, fills }).length;

  if (selectedId && selectedFill) {
    return (
      <footer className="actionbar">
        <span className="ab-hint">Drag to move · pinch to zoom · double-tap to reset</span>
        <button className="ab-btn" onClick={() => openPicker(selectedId)}>
          Replace
        </button>
        <button className="ab-btn" onClick={() => commitFill(selectedId, newFill(selectedFill.blobId))}>
          Reset
        </button>
        <button
          className="ab-btn ab-danger"
          onClick={() => {
            commitFill(selectedId, null);
            select(null);
          }}
        >
          Remove
        </button>
      </footer>
    );
  }
  return (
    <footer className="actionbar">
      <span className="ab-hint">
        {emptyCount > 0 ? `Tap a frame to add a photo · ${emptyCount} empty` : "Tap a photo to adjust it"}
      </span>
      <button className="ab-btn ab-primary" onClick={() => openPicker(null)} disabled={emptyCount === 0}>
        Add photos
      </button>
    </footer>
  );
}

function TypingBar() {
  return (
    <footer className="actionbar">
      <span className="ab-hint">Typing · Enter for a new line</span>
      {/* The textarea commits on blur, which this tap causes. */}
      <button className="ab-btn ab-primary" onPointerDown={(e) => e.preventDefault()} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
        Done
      </button>
    </footer>
  );
}

const ALIGNS: TextElement["align"][] = ["left", "center", "right"];
const ALIGN_ICON = { left: "⯇ Left", center: "☰ Centre", right: "Right ⯈" } as const;

function TextTools({ el }: { el: TextElement }) {
  const update = useEditorStore((s) => s.updateElement);
  const setEditingText = useEditorStore((s) => s.setEditingText);
  const [fonts, setFonts] = useState(false);
  const nextAlign = ALIGNS[(ALIGNS.indexOf(el.align) + 1) % ALIGNS.length];
  return (
    <>
      <button className="ab-btn ab-primary" onClick={() => setEditingText(el.id)}>
        Edit
      </button>
      <button className="ab-btn ab-font" onClick={() => setFonts(true)} style={{ fontFamily: `"${el.font.family}", system-ui` }}>
        {el.font.family}
      </button>
      <button className="ab-btn" onClick={() => scaleText(el, 1 / 1.15)} aria-label="Smaller text">
        A−
      </button>
      <button className="ab-btn" onClick={() => scaleText(el, 1.15)} aria-label="Bigger text">
        A+
      </button>
      <button className="ab-btn" onClick={() => update(el.id, { align: nextAlign })} aria-label={`Align ${el.align}. Tap for ${nextAlign}`}>
        {ALIGN_ICON[el.align]}
      </button>
      <ColorSwatches current={el.color} onPick={(color) => update(el.id, { color })} />
      {fonts && <FontPicker el={el} onClose={() => setFonts(false)} />}
    </>
  );
}

function CropBar({ id }: { id: string }) {
  const commitFit = useEditorStore((s) => s.commitFit);
  const setCropId = useEditorStore((s) => s.setCropId);
  return (
    <footer className="actionbar ab-crop">
      <span className="ab-hint">Cropping: drag, pinch or scroll · double-tap resets</span>
      <button className="ab-btn" onClick={() => commitFit(id, newFit())}>
        Reset
      </button>
      <button className="ab-btn ab-primary" onClick={() => setCropId(null)}>
        Done
      </button>
    </footer>
  );
}

const BORDERS: { label: string; border?: { width: number; color: string } }[] = [
  { label: "Border: off" },
  { label: "Border: white", border: { width: 24, color: "#ffffff" } },
  { label: "Border: black", border: { width: 24, color: "#000000" } },
];

function PhotoTools({ el }: { el: Extract<Element, { kind: "photo" }> }) {
  const update = useEditorStore((s) => s.updateElement);
  const setCropId = useEditorStore((s) => s.setCropId);
  const borderIndex = el.border ? BORDERS.findIndex((b) => b.border?.color === el.border?.color) : 0;
  const nextBorder = BORDERS[(Math.max(0, borderIndex) + 1) % BORDERS.length];
  return (
    <>
      <button className="ab-btn ab-primary" onClick={() => setCropId(el.id)}>
        Crop
      </button>
      <button className="ab-btn" onClick={() => update(el.id, { border: nextBorder.border })} title={`Tap for ${nextBorder.label.toLowerCase()}`} aria-label={`${BORDERS[Math.max(0, borderIndex)].label}. Tap for ${nextBorder.label.toLowerCase()}`}>
        {BORDERS[Math.max(0, borderIndex)].label}
      </button>
      <button
        className={`ab-btn${el.shadow ? " ab-on" : ""}`}
        onClick={() => update(el.id, { shadow: el.shadow ? undefined : { blur: 28, offsetY: 12, color: "rgba(0,0,0,0.35)" } })}
      >
        Shadow
      </button>
      <button
        className={`ab-btn${el.cornerRadius ? " ab-on" : ""}`}
        onClick={() => update(el.id, { cornerRadius: el.cornerRadius ? undefined : 32 })}
      >
        Rounded
      </button>
    </>
  );
}

function ShapeTools({ el }: { el: ShapeElement }) {
  const update = useEditorStore((s) => s.updateElement);
  const isLine = el.shape === "line";
  const current = isLine ? el.stroke?.color : el.fill;
  const setColor = (color: string) =>
    update(el.id, isLine ? { stroke: { width: el.stroke?.width ?? 6, color } } : { fill: color });
  return <ColorSwatches current={current} onPick={setColor} />;
}

function ColorSwatches({ current, onPick }: { current?: string; onPick: (color: string) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Colour">
      {SWATCHES.map((c) => (
        <button
          key={c}
          role="radio"
          aria-checked={current === c}
          aria-label={c}
          className={`swatch${current === c ? " on" : ""}`}
          style={{ background: c }}
          onClick={() => onPick(c)}
        />
      ))}
      <label className="swatch swatch-custom" title="Custom colour">
        <input type="color" value={current && /^#[0-9a-f]{6}$/i.test(current) ? current : "#000000"} onChange={(e) => onPick(e.target.value)} />
      </label>
    </div>
  );
}

function LayerTools({ id }: { id: string }) {
  const moveLayer = useEditorStore((s) => s.moveLayer);
  const duplicate = useEditorStore((s) => s.duplicateElement);
  const remove = useEditorStore((s) => s.removeElement);
  return (
    <>
      <button className="ab-btn" onClick={() => moveLayer(id, "up")} title="Bring forward">
        Forward
      </button>
      <button className="ab-btn" onClick={() => moveLayer(id, "down")} title="Send backward">
        Back
      </button>
      <button className="ab-btn" onClick={() => duplicate(id)}>
        Duplicate
      </button>
      <button className="ab-btn ab-danger" onClick={() => remove(id)}>
        Delete
      </button>
    </>
  );
}

function ShapeMenu({ onDone, visibleCentre }: { onDone: () => void; visibleCentre: () => { x: number; y: number } }) {
  const add = useEditorStore((s) => s.addElements);
  const make = (shape: ShapeElement["shape"]) => {
    const c = visibleCentre();
    const w = shape === "line" ? 600 : 360;
    const h = shape === "line" ? 12 : 360;
    const el: ShapeElement = {
      kind: "shape",
      id: uid(),
      shape,
      box: { x: c.x - w / 2, y: c.y - h / 2, w, h, rotation: 0 },
      ...(shape === "line" ? { stroke: { width: 6, color: "#ffffff" } } : { fill: "#e0457b" }),
    };
    add([el]);
    onDone();
  };
  return (
    <div className="ab-menu" role="menu">
      <button className="ab-btn" role="menuitem" onClick={() => make("rect")}>
        ▭ Rectangle
      </button>
      <button className="ab-btn" role="menuitem" onClick={() => make("ellipse")}>
        ◯ Ellipse
      </button>
      <button className="ab-btn" role="menuitem" onClick={() => make("line")}>
        ― Line
      </button>
    </div>
  );
}

function BackgroundMenu({ onDone }: { onDone: () => void }) {
  const bg = useEditorStore((s) => s.doc.background);
  const setBackground = useEditorStore((s) => s.setBackground);
  const currentColor = bg.type === "solid" ? bg.color : "#000000";
  return (
    <div className="ab-menu" role="menu">
      {BACKGROUNDS.map((b) => (
        <button
          key={b.label}
          className="bg-chip"
          role="menuitem"
          style={{ background: cssBackground(b.bg) }}
          onClick={() => {
            setBackground(b.bg);
            onDone();
          }}
        >
          <span>{b.label}</span>
        </button>
      ))}
      <label className="bg-chip bg-custom">
        <span>Custom</span>
        <input type="color" value={currentColor} onChange={(e) => setBackground({ type: "solid", color: e.target.value })} />
      </label>
    </div>
  );
}

export function cssBackground(bg: Background): string {
  if (bg.type === "solid") return bg.color;
  if (bg.type === "gradient") {
    return `linear-gradient(${bg.angle + 90}deg, ${bg.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(", ")})`;
  }
  return "#888";
}
