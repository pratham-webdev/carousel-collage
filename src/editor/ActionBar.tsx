import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import {
  AlignStartHorizontal, ArrowRightLeft, BringToFront, CaseSensitive, Check, Copy, Crop, Ellipsis, Film, GalleryHorizontal, Group, Image as ImageIcon, ImageMinus, ImagePlus,
  Layers, ListChecks, Lock, LockOpen, Paintbrush, PaintBucket, Palette, PenLine, Proportions, Redo2, Replace, RotateCcw, Scaling, SendToBack, Settings, Shapes, Share, Square,
  Shrink, SlidersHorizontal, SquareDashed, SquareRoundCorner, Sun, Trash2, Type, Undo2, Ungroup, ZoomIn,
} from "lucide-react";
import { PICKED } from "../canvas/EditorStage";
import { newTextElement } from "../canvas/textLayout";
import { nextPast, wholeGroup } from "../model/groups";
import { newFit, resetFill } from "../model/photoFit";
import { archPath, emptyFrameIds, isFree, isMovable, takesPhoto } from "../model/shapes";
import type { Background, Border, Element, PhotoElement, PhotoFrameElement, PhotoHolder, ShapeElement, TextElement } from "../model/types";
import { uid, useEditorStore } from "../store/editorStore";
import { AlignMenu } from "./AlignMenu";
import { ColourPanel } from "./ColourPanel";
import { ColourPicker } from "./ColourPicker";
import { ColourRow, useYourColours } from "./YourColours";
import { CropPanel } from "./CropPanel";
import { DropUp } from "./DropUp";
import { FontPicker } from "./FontPicker";
import { LayersPanel } from "./LayersPanel";
import { LookPanel } from "./LookPanel";
import { redo, undo } from "./liveEdit";
import { useCloseRequest } from "../ui/useCloseRequest";
import { Slider, TextStylePanel } from "./TextStylePanel";
import { Tool, type Icon } from "./Tool";
import { ArchGlyph, LineGlyph, OvalGlyph, RectGlyph, RoundedGlyph } from "./shapeIcons";
import { useStrayTapGuard } from "./strayTap";
import { CLOSED, followSelection, pressTool, type Menu } from "./menuState";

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
  /** Zoom in on the selection, or fit the slide again. */
  onZoom: () => void;
  /** Bring an element out from under the Layers panel, which covers `cover` px at the bottom. */
  onShow: (id: string, cover: number) => void;
  /** Say something for a moment. */
  onNotice: (text: string) => void;
  /** Open the export sheet; null until the project has loaded. */
  onExport: (() => void) | null;
  /** The bottom bar's menus, given what closes them. */
  slidesMenu: (close: () => void) => React.ReactNode;
  settingsMenu: (close: () => void) => React.ReactNode;
};

/** What the bars around the tools need, whichever tools are showing. `menu` is the bottom bar's open menu. */
type BarsContext = Pick<Props, "onZoom" | "onExport" | "onNotice"> & MenuState & {
  projectMenu: React.ReactNode;
  /** The Layers button. `byKeyboard` moves the focus into the panel. */
  toggleLayers: (byKeyboard: boolean) => void;
  /** Whether a menu had the bottom bar hidden at the last draw. */
  barGone: React.RefObject<boolean>;
};
const Bars = createContext<BarsContext>({
  onZoom: () => {}, onExport: null, onNotice: () => {}, projectMenu: null, open: null, picker: false, showPicker: () => {}, setMenu: () => {},
  closeMenu: () => {}, toggleLayers: () => {}, barGone: { current: false },
});

/**
 * The tray at the bottom of the editor, in thumb reach. Any open menu, then three
 * bars with one job each: undo, zoom and Done; the tools for what is selected; and
 * the project's own Slides, Settings and Export, which never change.
 */
function Bar({ children, menu, onDone }: {
  children: React.ReactNode;
  menu?: React.ReactNode;
  /** Shows Done with nothing selected, for a menu that has no other way to finish. */
  onDone?: () => void;
}) {
  const { onZoom, open, projectMenu, toggleLayers, barGone } = useContext(Bars);
  const layers = useEditorStore((s) => s.layersSlide !== null);
  const zoom = useEditorStore((s) => s.viewZoom);
  // A group is one thing to you, so there is nothing to count.
  const count = useEditorStore((s) => (s.groupId ? 0 : s.picked.length));
  const copying = useEditorStore((s) => s.copying !== null);
  const setCopying = useEditorStore((s) => s.setCopying);
  const selected = useEditorStore((s) => s.selectedId !== null || s.picked.length > 0) || copying;
  const select = useEditorStore((s) => s.select);
  const typing = useEditorStore((s) => s.editingTextId !== null);
  const cropping = useEditorStore((s) => s.cropId !== null);
  const setCropId = useEditorStore((s) => s.setCropId);
  const swapping = useEditorStore((s) => s.swapId !== null);
  const zoomed = zoom > 1;
  // A template's own pieces can't be reordered, so there is no list until you add or move something.
  const listable = useEditorStore((s) => s.meta.mode === "freeform" || s.doc.elements.some((e) => e.added));
  const setLayersSlide = useEditorStore((s) => s.setLayersSlide);
  useEffect(() => {
    if (!listable && layers) setLayersSlide(null);
  }, [listable, layers, setLayersSlide]);
  const canUndo = useStore(useEditorStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useEditorStore.temporal, (s) => s.futureStates.length > 0);
  /** Done ends whatever you are in the middle of. Swapping has Cancel instead. */
  const finish = () => {
    if (onDone) onDone();
    else if (typing) (document.activeElement as HTMLElement | null)?.blur(); // the textarea commits on blur
    else if (cropping) setCropId(null);
    else if (copying) setCopying(null);
    else select(null);
  };
  // A tool's menu takes the bottom bar's room. Slides and Settings open from that bar.
  const toolMenu = !typing && !swapping && (cropping || (!!open && !projectMenu));
  const footer = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (toolMenu && !barGone.current) slideDown(footer.current!);
    barGone.current = toolMenu;
  });
  return (
    <footer ref={footer} className={`tray actionbar${typing ? " typing" : ""}${toolMenu ? " tool-menu" : ""}`}>
      {typing || cropping || swapping ? menu : projectMenu || menu}
      <div className="tray-row">
        <button className="tb-btn" onClick={() => undo()} disabled={!canUndo} aria-label="Undo" title="Undo">
          <Undo2 size={20} aria-hidden />
        </button>
        <button className="tb-btn" onClick={() => redo()} disabled={!canRedo} aria-label="Redo" title="Redo">
          <Redo2 size={20} aria-hidden />
        </button>
        {/* Typing and cropping set the view themselves. Several items leave the room to their count. */}
        {!typing && !cropping && !count &&
          (zoomed ? (
            <button className="tray-zoom zoom-btn" onClick={onZoom} aria-label={`Fit the slide (${Math.round(zoom * 100)}%)`} title="Fit the slide">
              <Shrink size={17} aria-hidden />
              <span>Fit {Math.round(zoom * 100)}%</span>
            </button>
          ) : (
            <button className="tb-btn zoom-btn" onClick={onZoom} aria-label="Zoom in" title="Zoom in">
              <ZoomIn size={20} aria-hidden />
            </button>
          ))}
        {listable && !typing && !cropping && !swapping && !copying && (
          <button
            className={`tb-btn layers-btn${layers ? " tb-on" : ""}`}
            onClick={(e) => toggleLayers(e.detail === 0)}
            aria-label="Layers"
            aria-expanded={layers}
            title="Layers"
          >
            <Layers size={20} aria-hidden />
          </button>
        )}
        {count > 0 && <span className="tray-count" role="status">{count} selected</span>}
        {(selected || onDone) && !swapping && (
          <button className="tray-done" onPointerDown={(e) => typing && e.preventDefault()} onClick={finish}>
            <Check size={17} strokeWidth={2.4} aria-hidden />
            Done
          </button>
        )}
      </div>
      <nav className="dock" aria-label="Tools">
        {children}
      </nav>
      <ProjectBar busy={typing || cropping || swapping || copying} />
    </footer>
  );
}

/**
 * The row and the dock have just dropped into the bottom bar's place: they start
 * from where they were. Measured, as the distance changes with the text size.
 */
function slideDown(footer: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rows = [...footer.querySelectorAll<HTMLElement>(".tray-row, .dock")];
  const tops = () => rows.map((r) => r.getBoundingClientRect().top);
  const after = tops();
  footer.classList.remove("tool-menu");
  const before = tops();
  footer.classList.add("tool-menu");
  rows.forEach((r, i) => r.animate([{ transform: `translateY(${before[i] - after[i]}px)` }, {}], { duration: 200, easing: "ease-out" }));
}

/** Slides, Settings and Export: the whole project, whatever is selected. They wait while you type, crop, swap or copy a style. */
function ProjectBar({ busy }: { busy: boolean }) {
  const { open, setMenu, onExport } = useContext(Bars);
  const viewSlide = useEditorStore((s) => s.viewSlide);
  const slideCount = useEditorStore((s) => s.doc.slideCount);
  const slide = Math.min(viewSlide, slideCount - 1) + 1;
  const item = (menu: "slides" | "settings") => ({
    className: open === menu && !busy ? "on" : undefined,
    "aria-expanded": open === menu && !busy,
    disabled: busy,
    onClick: () => setMenu(menu),
  });
  return (
    <nav className="project-bar" aria-label="Project">
      <button {...item("slides")} aria-label={`Slides, ${slide} of ${slideCount}`}>
        <GalleryHorizontal size={19} aria-hidden />
        <span>Slides {slide}/{slideCount}</span>
      </button>
      <button {...item("settings")}>
        <Settings size={19} aria-hidden />
        <span>Settings</span>
      </button>
      <button className="project-export" onClick={onExport ?? undefined} disabled={busy || !onExport}>
        <Share size={19} aria-hidden />
        <span>Export</span>
      </button>
    </nav>
  );
}

/** Looks and the date stamp for one photo. Accent when either is on. */
function FilmTool({ el, open, setMenu }: { el: PhotoHolder; open: Menu; setMenu: (m: Menu) => void }) {
  return <Tool icon={Film} label="Film" on={!!(el.look || (el.kind !== "text" && el.stamp))} open={open === "film"} onClick={() => setMenu("film")} />;
}

type MenuState = {
  open: Menu;
  /** The open colour or background menu shows the picker. */
  picker: boolean;
  showPicker: () => void;
  setMenu: (m: Menu) => void;
  closeMenu: () => void;
};

/** The bottom bar: tools for whatever is selected. */
export function ActionBar({ onZoom, onExport, onNotice, onShow, slidesMenu, settingsMenu, ...props }: Props) {
  // Picking one more item keeps the menu that is open.
  const selectedId = useEditorStore((s) => s.groupId ?? (s.picked.length ? PICKED : s.selectedId));
  const [state, setState] = useState(CLOSED);
  // A menu belongs to the selection it was opened for, and doesn't come back with it.
  const menu = followSelection(state, selectedId);
  if (menu !== state) setState(menu);
  const open = menu.menu;
  const barGone = useRef(false);
  useStrayTapGuard();
  const layersSlide = useEditorStore((s) => s.layersSlide);
  const setLayersSlide = useEditorStore((s) => s.setLayersSlide);
  // The list steps aside while you type, crop or swap, and comes back after.
  const busy = useEditorStore((s) => s.editingTextId !== null || s.cropId !== null || s.swapId !== null || s.copying !== null);
  const focusLayers = useRef(false);
  // One thing open above the tray at a time.
  const setMenu = (m: Menu) => {
    if (m && open !== m) setLayersSlide(null);
    setState(pressTool(menu, m, selectedId));
  };
  const toggleLayers = (byKeyboard: boolean) => {
    focusLayers.current = byKeyboard;
    closeMenu();
    setLayersSlide(layersSlide === null ? useEditorStore.getState().viewSlide : null);
  };
  const closeMenu = () => setState(CLOSED);
  const picker = menu.picker;
  const showPicker = () => setState({ ...menu, picker: true });
  const projectMenu = open === "slides" ? slidesMenu(closeMenu) : open === "settings" ? settingsMenu(closeMenu) : null;
  return (
    <Bars value={{ onZoom, onExport, onNotice, projectMenu, open, picker, showPicker, setMenu, closeMenu, toggleLayers, barGone }}>
      {/* Beside the tray rather than in it: the tray is rebuilt as the selection changes, and the list stays. */}
      {layersSlide !== null && !busy && <LayersPanel focusOnOpen={focusLayers} onShow={onShow} />}
      <Tools {...props} open={open} picker={picker} showPicker={showPicker} setMenu={setMenu} closeMenu={closeMenu} />
    </Bars>
  );
}

function Tools({ openPicker, visibleCentre, open, picker, showPicker, setMenu, closeMenu }: Pick<Props, "openPicker" | "visibleCentre"> & MenuState) {
  const mode = useEditorStore((s) => s.meta.mode);
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const selectedId = useEditorStore((s) => s.selectedId);
  const cropId = useEditorStore((s) => s.cropId);
  const setCropId = useEditorStore((s) => s.setCropId);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const addElements = useEditorStore((s) => s.addElements);
  const setEditingText = useEditorStore((s) => s.setEditingText);
  const swapId = useEditorStore((s) => s.swapId);
  const setSwapId = useEditorStore((s) => s.setSwapId);
  const selected = selectedId ? doc.elements.find((e) => e.id === selectedId) : undefined;
  const free = !!selected && isFree(selected, mode);
  const swapping = !!swapId && !!fills[swapId];
  useCloseRequest(swapping, () => setSwapId(null));
  const picking = useEditorStore((s) => s.picked.length > 0);
  const select = useEditorStore((s) => s.select);
  useCloseRequest(picking, () => select(null));
  // Colour and style panels cover the lower canvas: keep the element in view above them.
  const setPanelFocus = useEditorStore((s) => s.setPanelFocus);
  const focusOnPanel = !!open && !["shape", "background", "slides", "settings"].includes(open) ? (picking ? PICKED : selectedId) : null;
  useEffect(() => {
    setPanelFocus(focusOnPanel);
    return () => setPanelFocus(null);
  }, [focusOnPanel, setPanelFocus]);
  // Undo can take away the photo being cropped.
  const lost = !!cropId && !(fills[cropId] || doc.elements.some((e) => e.id === cropId && e.kind === "photo"));
  useEffect(() => {
    if (lost) setCropId(null);
  }, [lost, setCropId]);

  const copying = useEditorStore((s) => s.copying);
  const setCopying = useEditorStore((s) => s.setCopying);
  useCloseRequest(!!copying, () => setCopying(null));
  // Undo can take away what the style is copied from.
  const sourceGone = !!copying && !doc.elements.some((e) => e.id === copying.from);
  useEffect(() => {
    if (sourceGone) setCopying(null);
  }, [sourceGone, setCopying]);

  if (copying) return <Bar><span className="ab-hint ab-ask">Tap what should look the same</span></Bar>;
  if (picking) return <PickedBar open={open} setMenu={setMenu} closeMenu={closeMenu} />;
  if (selected?.locked) return <LockedBar el={selected} />;
  if (editingTextId && selected?.id === editingTextId) return <TypingBar />;
  if (cropId && selected?.id === cropId) return <CropBar id={cropId} />;
  if (swapping) {
    return (
      <Bar>
        <span className="ab-hint ab-ask">Tap the photo to swap with</span>
        <button className="btn ab-cancel" onClick={() => setSwapId(null)}>Cancel</button>
      </Bar>
    );
  }

  // A template's own pieces: words can be restyled, and photos adjusted inside their frames.
  if (selected?.kind === "text") {
    return (
      <Bar menu={<TextMenus el={selected} open={open} onClose={closeMenu} openPicker={openPicker} />}>
        <TextTools el={selected} open={open} setMenu={setMenu} />
      </Bar>
    );
  }
  if (selected && !free && fills[selected.id] && selected.kind === "photoFrame") {
    return <OwnFrameBar el={selected} openPicker={openPicker} open={open} setMenu={setMenu} closeMenu={closeMenu} />;
  }

  if (!selected || !free) {
    const empty = mode === "template" ? emptyFrameIds({ doc, fills }).length : 0;
    return (
      <Bar
        menu={
          (open === "shape" && <ShapeMenu onDone={closeMenu} visibleCentre={visibleCentre} />) ||
          (open === "background" && <BackgroundMenu onDone={closeMenu} picker={picker} showPicker={showPicker} toSwatches={() => setMenu("background")} />)
        }
        onDone={picker ? closeMenu : undefined}
      >
        <Tool icon={ImagePlus} label={empty ? `Photos ${empty}` : "Photos"} onClick={() => openPicker(null)} ariaLabel="Add photos" />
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
        <Tool icon={Shapes} label="Shape" open={open === "shape"} onClick={() => setMenu("shape")} ariaLabel="Add shape" />
        <Tool icon={PaintBucket} label="Background" open={open === "background"} onClick={() => setMenu("background")} />
      </Bar>
    );
  }

  const filled = selected.kind === "photoFrame" && !!fills[selected.id];
  const menus =
    open === "more" ? (
      <MoreMenu el={selected} onClose={closeMenu} openPicker={openPicker} />
    ) : open === "align" ? (
      <AlignMenu ids={[selected.id]} onClose={closeMenu} />
    ) : (selected.kind === "photo" || filled) && open === "film" ? (
      <LookPanel key={selected.id} id={selected.id} onClose={closeMenu} />
    ) : selected.kind === "shape" && open === "colour" ? (
      <ShapeColour el={selected} onClose={closeMenu} />
    ) : null;

  return (
    <Bar menu={menus}>
      {(selected.kind === "photo" || (selected.kind === "photoFrame" && filled)) && (
        <PhotoTools el={selected} openPicker={openPicker} open={open} setMenu={setMenu} />
      )}
      {((selected.kind === "photoFrame" && !filled) || takesPhoto(selected)) && (
        <Tool icon={ImagePlus} label="Photo" onClick={() => openPicker(selected.id)} ariaLabel="Add a photo" />
      )}
      {selected.kind === "shape" && <Tool icon={Palette} label="Colour" open={open === "colour"} onClick={() => setMenu("colour")} />}
      {((selected.kind === "photoFrame" && !filled) || (selected.kind === "shape" && selected.shape !== "line")) && <RatioLock />}
      <Tool icon={Ellipsis} label="More" open={open === "more"} onClick={() => setMenu("more")} ariaLabel="More for this item" />
    </Bar>
  );
}

/** What you can do with several items at once. */
function PickedBar({ open, setMenu, closeMenu }: Pick<MenuState, "open" | "setMenu" | "closeMenu">) {
  const picked = useEditorStore((s) => s.picked);
  const elements = useEditorStore((s) => s.doc.elements);
  const mode = useEditorStore((s) => s.meta.mode);
  const duplicate = useEditorStore((s) => s.duplicateElements);
  const remove = useEditorStore((s) => s.removeElements);
  const group = useEditorStore((s) => s.groupPicked);
  const ungroup = useEditorStore((s) => s.ungroup);
  const els = elements.filter((el) => picked.includes(el.id));
  const whole = wholeGroup(elements, picked);
  // A template's own pieces can be picked for the others to line up with, and no more.
  const yours = els.some((el) => isFree(el, mode));
  const moves = els.filter((el) => isMovable(el, mode)).length;
  return (
    <Bar menu={(open === "align" && <AlignMenu ids={picked} onClose={closeMenu} />) || (open === "more" && <PickedMore onClose={closeMenu} />)}>
      <Tool icon={AlignStartHorizontal} label="Align" open={open === "align"} disabled={!moves} onClick={() => setMenu("align")} />
      {whole
        ? <Tool icon={Ungroup} label="Ungroup" onClick={ungroup} />
        : <Tool icon={Group} label="Group" disabled={moves < 2} onClick={group} />}
      <Tool icon={Copy} label="Duplicate" disabled={!yours} onClick={() => duplicate(picked)} />
      <Tool icon={Trash2} label="Delete" danger disabled={!yours} onClick={() => remove(picked)} />
      <Tool icon={Ellipsis} label="More" open={open === "more"} disabled={!moves} onClick={() => setMenu("more")} ariaLabel={whole ? "More for this group" : "More for these items"} />
    </Bar>
  );
}

/** More, for several items or a group. */
function PickedMore({ onClose }: { onClose: () => void }) {
  const picked = useEditorStore((s) => s.picked);
  const grouped = useEditorStore((s) => s.groupId !== null);
  const elements = useEditorStore((s) => s.doc.elements);
  const mode = useEditorStore((s) => s.meta.mode);
  const pick = useEditorStore((s) => s.pick);
  const lock = useLock();
  const els = elements.filter((el) => picked.includes(el.id) && isMovable(el, mode));
  return (
    <DropUp title={grouped ? "More for this group" : "More for these items"} onClose={onClose}>
      <Opacity els={els} />
      <div className="menu-tools">
        <Tool icon={Lock} label="Lock" disabled={!els.some((el) => isFree(el, mode))} onClick={() => lock(picked)} />
        {grouped && <LayerTools ids={picked} />}
        {grouped && <Tool icon={ListChecks} label="Select more" onClick={() => pick(picked)} />}
      </div>
    </DropUp>
  );
}

/** How much of these shows. Several that differ all get the same once it is moved. */
function Opacity({ els }: { els: Element[] }) {
  const setOpacity = useEditorStore((s) => s.setOpacity);
  if (!els.length) return null;
  return (
    <Slider
      label="Opacity"
      value={Math.round((els[0].opacity ?? 1) * 100)}
      min={5}
      max={100}
      step={1}
      format={(v) => `${Math.round(v)}%`}
      onChange={(v) => setOpacity(els.map((el) => el.id), Math.round(v) / 100)}
    />
  );
}

/** Forward and back, past the next thing in the way. */
function LayerTools({ ids }: { ids: string[] }) {
  const elements = useEditorStore((s) => s.doc.elements);
  const moveLayer = useEditorStore((s) => s.moveLayer);
  return (
    <>
      <Tool icon={BringToFront} label="Forward" disabled={!nextPast(elements, ids, "up")} onClick={() => moveLayer(ids, "up")} ariaLabel="Bring forward" />
      <Tool icon={SendToBack} label="Back" disabled={!nextPast(elements, ids, "down")} onClick={() => moveLayer(ids, "down")} ariaLabel="Send backward" />
    </>
  );
}

/** A locked item, selected in Layers: the canvas lets taps through it. */
function LockedBar({ el }: { el: Element }) {
  const setLocked = useEditorStore((s) => s.setLocked);
  return (
    <Bar>
      <span className="ab-hint">Locked, so it can't be moved or changed</span>
      <Tool icon={LockOpen} label="Unlock" onClick={() => setLocked([el.id], false)} />
    </Bar>
  );
}

function useLock() {
  const { onNotice } = useContext(Bars);
  const setLocked = useEditorStore((s) => s.setLocked);
  return (ids: string[]) => {
    setLocked(ids, true);
    onNotice("Locked. Unlock it in Layers.");
  };
}

/** A filled frame of the template: it stays where it is, and its photo is adjusted inside it. */
function OwnFrameBar({ el, openPicker, open, setMenu, closeMenu }: {
  el: PhotoFrameElement;
  openPicker: (target: string) => void;
} & Pick<MenuState, "open" | "setMenu" | "closeMenu">) {
  const takePhoto = useEditorStore((s) => s.takePhoto);
  const select = useEditorStore((s) => s.select);
  const setSwapId = useEditorStore((s) => s.setSwapId);
  const canSwap = useEditorStore((s) => s.doc.elements.filter((e) => e.kind === "photoFrame" && !e.locked).length > 1);
  return (
    <Bar
      menu={
        (open === "crop" && <CropPanel id={el.id} onDone={closeMenu} />) ||
        (open === "film" && <LookPanel key={el.id} id={el.id} onClose={closeMenu} />)
      }
    >
      <Tool icon={Crop} label="Crop" open={open === "crop"} onClick={() => setMenu("crop")} ariaLabel="Crop photo" />
      <FilmTool el={el} open={open} setMenu={setMenu} />
      <Tool icon={Replace} label="Replace" onClick={() => openPicker(el.id)} ariaLabel="Replace photo" />
      {canSwap && (
        <Tool icon={ArrowRightLeft} label="Swap" onClick={() => { closeMenu(); setSwapId(el.id); }} ariaLabel="Swap with another photo" />
      )}
      <Tool
        icon={ImageMinus}
        label="Remove"
        danger
        onClick={() => {
          takePhoto(el.id);
          select(null);
        }}
        ariaLabel="Remove photo"
      />
    </Bar>
  );
}

function RatioLock() {
  const locked = useEditorStore((s) => s.aspectLocked);
  const setLocked = useEditorStore((s) => s.setAspectLocked);
  return (
    <Tool
      icon={locked ? Proportions : Scaling}
      label={locked ? "Ratio" : "Free"}
      on={!locked}
      onClick={() => setLocked(!locked)}
      ariaLabel={locked ? "Aspect ratio locked. Tap to resize freely" : "Free resize. Tap to lock the aspect ratio"}
    />
  );
}

function TypingBar() {
  return (
    <Bar>
      <span className="ab-hint">Enter starts a new line</span>
    </Bar>
  );
}

function TextTools({ el, open, setMenu }: { el: TextElement; open: Menu; setMenu: (m: Menu) => void }) {
  const setEditingText = useEditorStore((s) => s.setEditingText);
  // Its colour can't be seen then, so the photo takes that place.
  const inPhoto = useEditorStore((s) => !!s.fills[el.id]);
  return (
    <>
      <Tool icon={PenLine} label="Edit" onClick={() => setEditingText(el.id)} ariaLabel="Edit text" />
      <Tool icon={CaseSensitive} label="Font" open={open === "font"} onClick={() => setMenu("font")} ariaLabel={`Font: ${el.font.family}`} />
      <Tool icon={SlidersHorizontal} label="Style" open={open === "style"} onClick={() => setMenu("style")} ariaLabel="Text style" />
      {inPhoto ? (
        <Tool icon={ImageIcon} label="Photo" open={open === "photo" || open === "film"} onClick={() => setMenu("photo")} ariaLabel="Photo in this text" />
      ) : (
        <Tool icon={Palette} label="Colour" open={open === "colour"} onClick={() => setMenu("colour")} ariaLabel="Text colour" />
      )}
      <Tool icon={Ellipsis} label="More" open={open === "more"} onClick={() => setMenu("more")} ariaLabel="More for this text" />
    </>
  );
}

/** What you can do with the photo in a text. */
function TextPhotoMenu({ el, onClose, openPicker }: { el: TextElement; onClose: () => void; openPicker: (target: string) => void }) {
  const { setMenu } = useContext(Bars);
  const setCropId = useEditorStore((s) => s.setCropId);
  const takePhoto = useEditorStore((s) => s.takePhoto);
  return (
    <DropUp title="Photo in this text" onClose={onClose}>
      <div className="menu-tools">
        <Tool icon={Crop} label="Crop" onClick={() => { onClose(); setCropId(el.id); }} ariaLabel="Crop photo" />
        <FilmTool el={el} open={null} setMenu={setMenu} />
        <Tool icon={Replace} label="Replace" onClick={() => { onClose(); openPicker(el.id); }} ariaLabel="Replace photo" />
        <Tool icon={ImageMinus} label="Take out" onClick={() => { takePhoto(el.id); onClose(); }} ariaLabel="Take out the photo" />
      </div>
    </DropUp>
  );
}

function TextMenus({ el, open, onClose, openPicker }: { el: TextElement; open: Menu; onClose: () => void; openPicker: (target: string) => void }) {
  const inPhoto = useEditorStore((s) => !!s.fills[el.id]);
  const { picker, showPicker, setMenu } = useContext(Bars);
  const update = useEditorStore((s) => s.updateElement);
  if (open === "more") return <MoreMenu el={el} onClose={onClose} openPicker={openPicker} />;
  if (open === "photo") return inPhoto && <TextPhotoMenu el={el} onClose={onClose} openPicker={openPicker} />;
  if (open === "film") return inPhoto && <LookPanel key={el.id} id={el.id} onClose={onClose} />;
  if (open === "align") return <AlignMenu ids={[el.id]} onClose={onClose} />;
  if (open === "style") return <TextStylePanel el={el} onClose={onClose} />;
  if (open === "font") return <FontPicker el={el} onClose={onClose} />;
  if (open === "colour") {
    return (
      <ColourPanel title="Text colour" current={el.color} onPick={(color) => update(el.id, { color })} onClose={onClose}
        picker={picker} showPicker={showPicker} toSwatches={() => setMenu("colour")} />
    );
  }
  return null;
}

function ShapeColour({ el, onClose }: { el: ShapeElement; onClose: () => void }) {
  const update = useEditorStore((s) => s.updateElement);
  const isLine = el.shape === "line";
  const { picker, showPicker, setMenu } = useContext(Bars);
  return (
    <ColourPanel
      picker={picker}
      showPicker={showPicker}
      toSwatches={() => setMenu("colour")}
      title={isLine ? "Line colour" : "Fill colour"}
      current={isLine ? el.stroke?.color : el.fill}
      onPick={(color) => update(el.id, isLine ? { stroke: { width: el.stroke?.width ?? 6, color } } : { fill: color })}
      onClose={onClose}
    />
  );
}

function CropBar({ id }: { id: string }) {
  const commitFit = useEditorStore((s) => s.commitFit);
  const commitFill = useEditorStore((s) => s.commitFill);
  const setCropId = useEditorStore((s) => s.setCropId);
  const reset = () => {
    const fill = useEditorStore.getState().fills[id];
    if (fill) commitFill(id, resetFill(fill));
    else commitFit(id, newFit());
  };
  return (
    <Bar menu={<CropPanel id={id} onDone={() => setCropId(null)} />}>
      <Tool icon={RotateCcw} label="Reset" onClick={reset} ariaLabel="Reset crop" />
      {/* The panel has the hint; this keeps Reset in its place. */}
      <span className="ab-hint" />
    </Bar>
  );
}

const BORDERS: { label: string; border?: { width: number; color: string } }[] = [
  { label: "Off" },
  { label: "White", border: { width: 24, color: "#ffffff" } },
  { label: "Black", border: { width: 24, color: "#000000" } },
];

/** A photo you can move: one you added, or one in a shape. */
function PhotoTools({ el, openPicker, open, setMenu }: {
  el: PhotoElement | PhotoFrameElement;
  openPicker: (target: string) => void;
  open: Menu;
  setMenu: (m: Menu) => void;
}) {
  const update = useEditorStore((s) => s.updateElement);
  const setCropId = useEditorStore((s) => s.setCropId);
  const template = useEditorStore((s) => s.meta.mode === "template");
  return (
    <>
      <Tool icon={Crop} label="Crop" onClick={() => setCropId(el.id)} ariaLabel="Crop photo" />
      <FilmTool el={el} open={open} setMenu={setMenu} />
      {el.kind === "photo" && !template ? <RatioLock /> : (
        <Tool icon={Replace} label="Replace" onClick={() => openPicker(el.id)} ariaLabel="Replace photo" />
      )}
      <BorderTool border={el.border} onChange={(border) => update(el.id, { border })} />
    </>
  );
}

/** Off, white, black, one tap each. */
function BorderTool({ border, onChange }: { border?: Border; onChange: (border?: Border) => void }) {
  const at = Math.max(0, border ? BORDERS.findIndex((b) => b.border?.color === border.color) : 0);
  const next = BORDERS[(at + 1) % BORDERS.length];
  return (
    <Tool
      icon={border ? Square : SquareDashed}
      label={border ? BORDERS[at].label : "Border"}
      on={!!border}
      onClick={() => onChange(next.border)}
      ariaLabel={`Border ${BORDERS[at].label.toLowerCase()}. Tap for ${next.label.toLowerCase()}`}
    />
  );
}

/** More: the less frequent actions for the selection, in the tray. */
function MoreMenu({ el, onClose, openPicker }: { el: Element; onClose: () => void; openPicker: (target: string) => void }) {
  const setCopying = useEditorStore((s) => s.setCopying);
  const duplicate = useEditorStore((s) => s.duplicateElement);
  const remove = useEditorStore((s) => s.removeElement);
  const update = useEditorStore((s) => s.updateElement);
  const takePhoto = useEditorStore((s) => s.takePhoto);
  const setSwapId = useEditorStore((s) => s.setSwapId);
  const pick = useEditorStore((s) => s.pick);
  const lock = useLock();
  const { setMenu } = useContext(Bars);
  const elements = useEditorStore((s) => s.doc.elements);
  const mode = useEditorStore((s) => s.meta.mode);
  const inside = useEditorStore((s) => !!s.fills[el.id]);
  const filled = inside && el.kind === "photoFrame";
  // A template's own lettering can be deleted, but not moved or copied: a copy would be stuck next to it.
  const free = isFree(el, mode);
  const template = mode === "template";
  const what = el.kind === "text" ? "text" : el.kind === "photo" || filled ? "photo" : "shape";
  const shadow = el.kind === "photo" || el.kind === "photoFrame" || el.kind === "shape" ? el.shadow : undefined;
  const drawn = el.kind === "shape" && el.shape !== "line";
  return (
    <DropUp title={`More for this ${what}`} onClose={onClose}>
      <Opacity els={[el]} />
      <div className="menu-tools">
        {el.kind === "text" && !inside && <Tool icon={ImageIcon} label="Photo" onClick={() => { onClose(); openPicker(el.id); }} ariaLabel="Put a photo in this text" />}
        {drawn && <BorderTool border={el.stroke} onChange={(stroke) => update(el.id, { stroke })} />}
        {(drawn || filled || el.kind === "photo") && (
          <Tool
            icon={Sun}
            label="Shadow"
            on={!!shadow}
            onClick={() => update(el.id, { shadow: shadow ? undefined : { blur: 28, offsetY: 12, color: "rgba(0,0,0,0.35)" } })}
          />
        )}
        {el.kind === "photo" && (
          <Tool
            icon={SquareRoundCorner}
            label="Rounded"
            on={!!el.cornerRadius}
            onClick={() => update(el.id, { cornerRadius: el.cornerRadius ? undefined : 32 })}
          />
        )}
        {(filled || (el.kind === "photo" && template)) && <RatioLock />}
        {filled && elements.filter((e) => e.kind === "photoFrame" && !e.locked).length > 1 && (
          <Tool icon={ArrowRightLeft} label="Swap" onClick={() => { onClose(); setSwapId(el.id); }} ariaLabel="Swap with another photo" />
        )}
        {filled && <Tool icon={ImageMinus} label="Take out" onClick={() => { takePhoto(el.id); onClose(); }} ariaLabel="Take out the photo" />}
        {isMovable(el, mode) && <Tool icon={AlignStartHorizontal} label="Align" onClick={() => setMenu("align")} />}
        <Tool icon={Paintbrush} label="Copy style" onClick={() => { onClose(); setCopying({ from: el.id, done: [] }); }} />
        {free && <Tool icon={Lock} label="Lock" onClick={() => lock([el.id])} />}
        {free && <LayerTools ids={[el.id]} />}
        {isMovable(el, mode) && <Tool icon={ListChecks} label="Select more" onClick={() => pick([el.id])} />}
        {free && <Tool icon={Copy} label="Duplicate" onClick={() => { duplicate(el.id); onClose(); }} />}
        <Tool icon={Trash2} label="Delete" danger onClick={() => { remove(el.id); onClose(); }} />
      </div>
    </DropUp>
  );
}

const SHAPE_FILL = "#e0457b";

/** The shapes on offer, at the size each starts with. All but the line can hold a photo. */
const NEW_SHAPES: { label: string; icon: Icon; w: number; h: number; make: (w: number, h: number) => Partial<ShapeElement> }[] = [
  { label: "Rectangle", icon: RectGlyph, w: 360, h: 360, make: () => ({ shape: "rect" }) },
  { label: "Rounded", icon: RoundedGlyph, w: 360, h: 360, make: () => ({ shape: "rect", cornerRadius: 48 }) },
  { label: "Oval", icon: OvalGlyph, w: 360, h: 440, make: () => ({ shape: "ellipse" }) },
  { label: "Arch", icon: ArchGlyph, w: 360, h: 480, make: (w, h) => ({ shape: "path", outline: "arch", svgPath: archPath(w, h) }) },
  { label: "Line", icon: LineGlyph, w: 600, h: 12, make: () => ({ shape: "line", fill: undefined, stroke: { width: 6, color: "#ffffff" } }) },
];

function ShapeMenu({ onDone, visibleCentre }: { onDone: () => void; visibleCentre: () => { x: number; y: number } }) {
  const add = useEditorStore((s) => s.addElements);
  return (
    <DropUp title="Add shape" onClose={onDone}>
      <div className="menu-tools shape-picks">
        {NEW_SHAPES.map(({ label, icon, w, h, make }) => (
          <Tool
            key={label}
            icon={icon}
            label={label}
            onClick={() => {
              const c = visibleCentre();
              const box = { x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2), w, h, rotation: 0 };
              add([{ kind: "shape", id: uid(), shape: "rect", fill: SHAPE_FILL, box, ...make(w, h) }]);
              onDone();
            }}
          />
        ))}
      </div>
    </DropUp>
  );
}

function BackgroundMenu({ onDone, picker, showPicker, toSwatches }: {
  onDone: () => void;
  picker: boolean;
  showPicker: () => void;
  toSwatches: () => void;
}) {
  const bg = useEditorStore((s) => s.doc.background);
  const setBackground = useEditorStore((s) => s.setBackground);
  const current = BACKGROUNDS.find((b) => cssBackground(b.bg) === cssBackground(bg));
  const yours = useYourColours(BACKGROUNDS.map((b) => cssBackground(b.bg)));
  const own = bg.type === "solid" ? bg.color.toLowerCase() : undefined;
  const custom = !current && !yours.some((c) => c === own);
  if (picker) {
    return (
      <DropUp title="Background colour" onClose={onDone}>
        <ColourPicker
          value={bg.type === "solid" ? bg.color : "#000000"}
          onPick={(color) => setBackground({ type: "solid", color })}
          onCancel={toSwatches}
        />
      </DropUp>
    );
  }
  return (
    <DropUp title="Background" onClose={onDone}>
      <div className="bg-row" role="radiogroup" aria-label="Background">
        {BACKGROUNDS.map((b) => (
          <button
            key={b.label}
            className={`bg-chip${b === current ? " on" : ""}`}
            role="radio"
            aria-checked={b === current}
            style={{ background: cssBackground(b.bg) }}
            onClick={() => {
              setBackground(b.bg);
              onDone();
            }}
          >
            <span>{b.label}</span>
          </button>
        ))}
        <button className={`bg-chip bg-custom${custom ? " on" : ""}`} role="radio" aria-checked={custom} onClick={showPicker}>
          <span>Custom</span>
        </button>
      </div>
      <ColourRow
        label="Your colours" name="Your colours" colours={yours} current={own}
        onPick={(color) => {
          setBackground({ type: "solid", color });
          onDone();
        }}
      />
    </DropUp>
  );
}

export function cssBackground(bg: Background): string {
  if (bg.type === "solid") return bg.color;
  if (bg.type === "gradient") {
    return `linear-gradient(${bg.angle + 90}deg, ${bg.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(", ")})`;
  }
  return "#888";
}
