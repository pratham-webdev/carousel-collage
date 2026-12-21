import { useState, type ComponentType } from "react";
import {
  AArrowDown, AArrowUp, BringToFront, CaseSensitive, Check, Circle, Copy, Crop, ImageMinus, ImagePlus,
  Lock, LockOpen, Minus, PaintBucket, Palette, PenLine, Replace, RotateCcw, SendToBack, Shapes, Square,
  SquareDashed, SquareRoundCorner, Sun, TextAlignCenter, TextAlignEnd, TextAlignStart, Trash2, Type,
  type LucideProps,
} from "lucide-react";
import { newTextElement } from "../canvas/textLayout";
import { newFill, newFit } from "../model/photoFit";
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

type Icon = ComponentType<LucideProps>;

/** One thumb-sized tool: icon over a short label (PLAN.md §5.3, phone first). */
function Tool({
  icon: I, label, onClick, on, primary, danger, disabled, ariaLabel, style,
}: {
  icon: Icon; label: string; onClick: () => void; on?: boolean; primary?: boolean; danger?: boolean;
  disabled?: boolean; ariaLabel?: string; style?: React.CSSProperties;
}) {
  return (
    <button
      className={`tool${on ? " tool-on" : ""}${primary ? " tool-primary" : ""}${danger ? " tool-danger" : ""}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      aria-label={ariaLabel ?? label}
      title={ariaLabel ?? label}
    >
      <I size={22} strokeWidth={1.9} aria-hidden />
      <span style={style}>{label}</span>
    </button>
  );
}

function Bar({ children, menu, className = "" }: { children: React.ReactNode; menu?: React.ReactNode; className?: string }) {
  return (
    <footer className={`actionbar ${className}`}>
      {menu}
      <div className="ab-scroll">{children}</div>
    </footer>
  );
}

type Menu = "shape" | "background" | "colour" | null;

/** The bottom bar: tools for whatever is selected. */
export function ActionBar({ openPicker, visibleCentre }: Props) {
  const mode = useEditorStore((s) => s.meta.mode);
  const doc = useEditorStore((s) => s.doc);
  const selectedId = useEditorStore((s) => s.selectedId);
  const cropId = useEditorStore((s) => s.cropId);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const addElements = useEditorStore((s) => s.addElements);
  const setEditingText = useEditorStore((s) => s.setEditingText);
  const selected = selectedId ? doc.elements.find((e) => e.id === selectedId) : undefined;
  const [menu, setMenuState] = useState<{ menu: Menu; for: string | null }>({ menu: null, for: null });
  // A menu belongs to the selection it was opened for.
  const open = menu.for === (selectedId ?? null) ? menu.menu : null;
  const setMenu = (m: Menu) => setMenuState({ menu: open === m ? null : m, for: selectedId ?? null });
  const closeMenu = () => setMenuState({ menu: null, for: null });

  if (editingTextId && selected?.id === editingTextId) return <TypingBar />;
  if (cropId && selected?.id === cropId) return <CropBar id={cropId} />;

  if (mode === "template") {
    if (selected?.kind === "text") {
      return (
        <Bar menu={open === "colour" && <ColourMenu current={selected.color} id={selected.id} kind="text" />}>
          <TextTools el={selected} colourOpen={open === "colour"} onColour={() => setMenu("colour")} />
        </Bar>
      );
    }
    return <TemplateBar openPicker={openPicker} />;
  }

  if (!selected) {
    return (
      <Bar
        menu={
          (open === "shape" && <ShapeMenu onDone={closeMenu} visibleCentre={visibleCentre} />) ||
          (open === "background" && <BackgroundMenu onDone={closeMenu} />)
        }
      >
        <Tool icon={ImagePlus} label="Photos" primary onClick={() => openPicker(null)} ariaLabel="Add photos" />
        <Tool
          icon={Type}
          label="Text"
          onClick={() => {
            const el = newTextElement(visibleCentre(), doc.background);
            addElements([el]);
            setEditingText(el.id);
          }}
          ariaLabel="Add text"
        />
        <Tool icon={Shapes} label="Shape" on={open === "shape"} onClick={() => setMenu("shape")} ariaLabel="Add shape" />
        <Tool icon={PaintBucket} label="Background" on={open === "background"} onClick={() => setMenu("background")} />
      </Bar>
    );
  }

  const colourMenu =
    open === "colour" &&
    (selected.kind === "text" ? (
      <ColourMenu current={selected.color} id={selected.id} kind="text" />
    ) : selected.kind === "shape" ? (
      <ColourMenu current={selected.shape === "line" ? selected.stroke?.color : selected.fill} id={selected.id} kind={selected.shape === "line" ? "line" : "fill"} />
    ) : null);

  return (
    <Bar menu={colourMenu}>
      {selected.kind === "photo" && <PhotoTools el={selected} />}
      {selected.kind === "shape" && (
        <>
          <Tool icon={Palette} label="Colour" on={open === "colour"} onClick={() => setMenu("colour")} />
          {selected.shape !== "line" && <RatioLock />}
        </>
      )}
      {selected.kind === "text" && <TextTools el={selected} colourOpen={open === "colour"} onColour={() => setMenu("colour")} />}
      <LayerTools id={selected.id} />
    </Bar>
  );
}

function RatioLock() {
  const locked = useEditorStore((s) => s.aspectLocked);
  const setLocked = useEditorStore((s) => s.setAspectLocked);
  return (
    <Tool
      icon={locked ? Lock : LockOpen}
      label={locked ? "Ratio" : "Free"}
      on={!locked}
      onClick={() => setLocked(!locked)}
      ariaLabel={locked ? "Aspect ratio locked. Tap to resize freely" : "Free resize. Tap to lock the aspect ratio"}
    />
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
      <Bar>
        <Tool icon={Replace} label="Replace" onClick={() => openPicker(selectedId)} ariaLabel="Replace photo" />
        <Tool icon={RotateCcw} label="Reset" onClick={() => commitFill(selectedId, newFill(selectedFill.blobId))} ariaLabel="Reset crop" />
        <Tool
          icon={ImageMinus}
          label="Remove"
          danger
          onClick={() => {
            commitFill(selectedId, null);
            select(null);
          }}
          ariaLabel="Remove photo"
        />
        <span className="ab-hint">Drag · pinch · double-tap resets</span>
      </Bar>
    );
  }
  return (
    <Bar>
      <Tool icon={ImagePlus} label="Photos" primary onClick={() => openPicker(null)} disabled={emptyCount === 0} ariaLabel="Add photos" />
      <span className="ab-hint">{emptyCount > 0 ? `${emptyCount} empty frame${emptyCount === 1 ? "" : "s"} · tap one to fill it` : "Tap a photo to adjust it · double-tap text to edit"}</span>
    </Bar>
  );
}

function TypingBar() {
  return (
    <Bar>
      <span className="ab-hint">Typing · Enter for a new line</span>
      {/* The textarea commits on blur, which this tap causes. */}
      <button
        className="tool tool-primary"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
      >
        <Check size={22} aria-hidden />
        <span>Done</span>
      </button>
    </Bar>
  );
}

const ALIGNS: TextElement["align"][] = ["left", "center", "right"];
const ALIGN_ICON = { left: TextAlignStart, center: TextAlignCenter, right: TextAlignEnd } as const;
const ALIGN_LABEL = { left: "Left", center: "Centre", right: "Right" } as const;

function TextTools({ el, colourOpen, onColour }: { el: TextElement; colourOpen: boolean; onColour: () => void }) {
  const update = useEditorStore((s) => s.updateElement);
  const setEditingText = useEditorStore((s) => s.setEditingText);
  const [fonts, setFonts] = useState(false);
  const nextAlign = ALIGNS[(ALIGNS.indexOf(el.align) + 1) % ALIGNS.length];
  return (
    <>
      <Tool icon={PenLine} label="Edit" primary onClick={() => setEditingText(el.id)} ariaLabel="Edit text" />
      <Tool icon={CaseSensitive} label={el.font.family} onClick={() => setFonts(true)} ariaLabel={`Font: ${el.font.family}`} style={{ fontFamily: `"${el.font.family}", system-ui` }} />
      <Tool icon={AArrowDown} label="Smaller" onClick={() => scaleText(el, 1 / 1.15)} ariaLabel="Smaller text" />
      <Tool icon={AArrowUp} label="Bigger" onClick={() => scaleText(el, 1.15)} ariaLabel="Bigger text" />
      <Tool icon={ALIGN_ICON[el.align]} label={ALIGN_LABEL[el.align]} onClick={() => update(el.id, { align: nextAlign })} ariaLabel={`Align ${el.align}. Tap for ${nextAlign}`} />
      <Tool icon={Palette} label="Colour" on={colourOpen} onClick={onColour} />
      {fonts && <FontPicker el={el} onClose={() => setFonts(false)} />}
    </>
  );
}

function CropBar({ id }: { id: string }) {
  const commitFit = useEditorStore((s) => s.commitFit);
  const setCropId = useEditorStore((s) => s.setCropId);
  return (
    <Bar className="ab-crop">
      <span className="ab-hint">Cropping · drag, pinch or scroll</span>
      <Tool icon={RotateCcw} label="Reset" onClick={() => commitFit(id, newFit())} ariaLabel="Reset crop" />
      <Tool icon={Check} label="Done" primary onClick={() => setCropId(null)} ariaLabel="Done cropping" />
    </Bar>
  );
}

const BORDERS: { label: string; border?: { width: number; color: string } }[] = [
  { label: "Off" },
  { label: "White", border: { width: 24, color: "#ffffff" } },
  { label: "Black", border: { width: 24, color: "#000000" } },
];

function PhotoTools({ el }: { el: Extract<Element, { kind: "photo" }> }) {
  const update = useEditorStore((s) => s.updateElement);
  const setCropId = useEditorStore((s) => s.setCropId);
  const borderIndex = Math.max(0, el.border ? BORDERS.findIndex((b) => b.border?.color === el.border?.color) : 0);
  const nextBorder = BORDERS[(borderIndex + 1) % BORDERS.length];
  return (
    <>
      <Tool icon={Crop} label="Crop" primary onClick={() => setCropId(el.id)} ariaLabel="Crop photo" />
      <RatioLock />
      <Tool
        icon={el.border ? Square : SquareDashed}
        label={`Border: ${BORDERS[borderIndex].label}`}
        on={!!el.border}
        onClick={() => update(el.id, { border: nextBorder.border })}
        ariaLabel={`Border ${BORDERS[borderIndex].label.toLowerCase()}. Tap for ${nextBorder.label.toLowerCase()}`}
      />
      <Tool
        icon={Sun}
        label="Shadow"
        on={!!el.shadow}
        onClick={() => update(el.id, { shadow: el.shadow ? undefined : { blur: 28, offsetY: 12, color: "rgba(0,0,0,0.35)" } })}
      />
      <Tool
        icon={SquareRoundCorner}
        label="Rounded"
        on={!!el.cornerRadius}
        onClick={() => update(el.id, { cornerRadius: el.cornerRadius ? undefined : 32 })}
      />
    </>
  );
}

function ColourMenu({ current, id, kind }: { current?: string; id: string; kind: "text" | "fill" | "line" }) {
  const update = useEditorStore((s) => s.updateElement);
  const stroke = useEditorStore((s) => {
    const el = s.doc.elements.find((e) => e.id === id);
    return el?.kind === "shape" ? el.stroke : undefined;
  });
  const pick = (color: string) =>
    update(id, kind === "text" ? { color } : kind === "line" ? { stroke: { width: stroke?.width ?? 6, color } } : { fill: color });
  return (
    <div className="ab-menu" role="menu" aria-label="Colour">
      <ColorSwatches current={current} onPick={pick} />
    </div>
  );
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
        <input
          type="color"
          value={current && /^#[0-9a-f]{6}$/i.test(current) ? current : "#000000"}
          onChange={(e) => onPick(e.target.value)}
        />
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
      <span className="tool-sep" aria-hidden />
      <Tool icon={BringToFront} label="Forward" onClick={() => moveLayer(id, "up")} ariaLabel="Bring forward" />
      <Tool icon={SendToBack} label="Back" onClick={() => moveLayer(id, "down")} ariaLabel="Send backward" />
      <Tool icon={Copy} label="Copy" onClick={() => duplicate(id)} ariaLabel="Duplicate" />
      <Tool icon={Trash2} label="Delete" danger onClick={() => remove(id)} />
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
      <Tool icon={Square} label="Rectangle" onClick={() => make("rect")} />
      <Tool icon={Circle} label="Ellipse" onClick={() => make("ellipse")} />
      <Tool icon={Minus} label="Line" onClick={() => make("line")} />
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
