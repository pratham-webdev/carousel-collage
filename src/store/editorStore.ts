import { create } from "zustand";
import { temporal } from "zundo";
import { MAX_SLIDES, MIN_SLIDES, SLIDE_W, elementsOutside, keepOnCanvas } from "../model/geometry";
import { resetFill } from "../model/photoFit";
import { groupItems, membersOf, moveBlock, nextPast, tidyGroups, togglePicked, ungrouped, wholeGroup, withGroups } from "../model/groups";
import { isFree, isMovable, isYours, putPhoto, showsPhoto, reshape, takePhoto } from "../model/shapes";
import { menuLook } from "../photos/looks";
import type { Background, Box, Element, PhotoFrameElement, PhotoFill, PhotoFit, PhotoHolder, PhotoLook, Project, ProjectMode, Template } from "../model/types";

export type RemoveSlideResult =
  | { ok: true }
  | { ok: false; reason: "min" }
  | { ok: false; reason: "cutoff"; cutOff: Element[] };

type Meta = {
  id: string;
  name: string;
  mode: ProjectMode;
  templateId: string | null;
  createdAt: number;
  /** Edge warnings answered "Keep it". Saved with the project, not part of undo. */
  okEdges?: string[];
  /** Colours picked with + here, newest first. Saved with the project, not part of undo. */
  colours?: string[];
  /** The template this was last saved as. */
  savedTemplateId?: string;
};

export type EditorState = {
  meta: Meta;
  /** The layout being edited. Tracked by undo/redo. */
  doc: Template;
  /** Photos in frames, by frame id. Tracked by undo/redo. */
  fills: Record<string, PhotoFill>;
  /** UI state: not part of undo history. */
  selectedId: string | null;
  /**
   * The items picked while selecting several. Empty when you aren't, and then
   * `selectedId` has the one that is selected; never both.
   */
  picked: string[];
  /** Select several, in place of what was. None at all ends it. */
  pick: (ids: string[]) => void;
  /** Add an item to the picked ones, or take it out. */
  togglePick: (id: string) => void;
  /** Set when what is picked is one group, selected as if it were one item. */
  groupId: string | null;
  selectGroup: (group: string) => void;
  /** A tap on an item: picks it while selecting several, else selects it, or the group it is in unless that is already entered. */
  tapItem: (id: string) => void;
  /** Go from the selected group to one of its items. False when no group is selected. */
  enterGroup: (id: string) => boolean;
  /** Select what was selected before. */
  reselect: (was: Pick<EditorState, "selectedId" | "picked" | "groupId">) => void;
  /** Make what is picked one group, where its front item is. One undo step. */
  groupPicked: () => void;
  /** Break up the selected group. Its items stay picked. One undo step. */
  ungroup: () => void;

  /** Copy style: the item to look like, and those that do by now. UI state. */
  copying: { from: string; done: string[] } | null;
  setCopying: (copying: { from: string; done: string[] } | null) => void;

  /** Open a project and clear undo history. */
  loadProject: (project: Project) => void;
  /** The current state as a Project, for saving. */
  toProject: () => Project;
  rename: (name: string) => void;
  setSavedTemplate: (id: string) => void;
  /** Don't warn about this again, until the item moves. */
  acceptEdge: (key: string) => void;
  /** Keep a colour with the project. Not while a live edit is open, which would lose its undo step. */
  addColour: (color: string) => void;
  /**
   * Commit a box change. Gestures update Konva nodes directly while in progress
   * and call this once at the end, so each gesture is exactly one undo step.
   */
  commitBox: (id: string, box: Partial<Box>) => void;
  /** Put changed items in place of what they were. One undo step however many there are. */
  commitElements: (els: Element[]) => void;
  /** Move items to new boxes, each as it is given. One undo step. */
  commitBoxes: (boxes: ReadonlyMap<string, Box>) => void;
  /** Delete those of these that can be. One undo step. */
  removeElements: (ids: string[]) => void;
  /** Copy those of these that are yours, and pick the copies. One undo step. */
  duplicateElements: (ids: string[]) => void;
  /** Lock items, which lets go of them, or unlock them. One undo step. */
  setLocked: (ids: string[], locked: boolean) => void;
  /** Set (or clear, with null) the photo in a frame. One undo step. */
  commitFill: (frameId: string, fill: PhotoFill | null) => void;
  /** Put a photo in a frame, a shape or a text, or replace the photo of one you added. One undo step. */
  putPhoto: (id: string, photo: PhotoFill) => void;
  /** Take the photo out of a frame or a text; a frame made from a shape turns back into it. One undo step. */
  takePhoto: (id: string) => void;
  /** Set several fills at once (auto-fill). One undo step. */
  commitFills: (fills: Record<string, PhotoFill>) => void;
  select: (id: string | null) => void;
  /** Template photo waiting for another to swap with. UI state. */
  swapId: string | null;
  setSwapId: (id: string | null) => void;
  /** Exchange the photos of two frames, or move one to an empty frame, looks and stamps included. One undo step. */
  swapPhotos: (a: string, b: string) => void;
  /** Freeform: the photo whose crop (pan/zoom) is being adjusted. UI state. */
  cropId: string | null;
  setCropId: (id: string | null) => void;
  /** Resize keeps the width:height ratio unless unlocked. UI preference, remembered. */
  aspectLocked: boolean;
  setAspectLocked: (locked: boolean) => void;
  /** An element with a drop-up panel open over the canvas: the view keeps it visible above the panel. */
  panelFocusId: string | null;
  setPanelFocus: (id: string | null) => void;
  /** The slide in the middle of the screen, 0-based. UI state, set by the canvas as it pans. */
  viewSlide: number;
  setViewSlide: (i: number) => void;
  /** How far the canvas is zoomed in; 1 fits the slide. UI state, reset when a project opens. */
  viewZoom: number;
  setViewZoom: (zoom: number) => void;
  /** The slide the Layers list shows, pinned while it is open; null when it is closed. UI state. */
  layersSlide: number | null;
  setLayersSlide: (slide: number | null) => void;
  /** The text element being typed into (HTML overlay). UI state. */
  editingTextId: string | null;
  setEditingText: (id: string | null) => void;
  /** Add elements on top (one undo step) and select the last one, unless told not to. */
  addElements: (els: Element[], select?: boolean) => void;
  /** Change an element's properties (not its box). One undo step. */
  updateElement: (id: string, patch: Partial<Element>) => void;
  /** Give photos a look, or take it off. One undo step however many there are. */
  setLook: (ids: string[], look?: PhotoLook) => void;
  /** Stamp a photo with the date it was taken, or take the stamp off. */
  setStamp: (id: string, on: boolean) => void;
  /** Show a different light leak on a photo. */
  newLeak: (id: string) => void;
  /** Give every photo this one's look and date stamp, in one undo step. Each keeps its own leak and date. */
  useOnAll: (id: string) => void;
  /** Set a freeform photo's pan/zoom. One undo step. */
  commitFit: (id: string, fit: PhotoFit) => void;
  removeElement: (id: string) => void;
  duplicateElement: (id: string) => string | null;
  /** Move items in front of, or behind, the next one they overlap. */
  moveLayer: (ids: string[], dir: "up" | "down") => void;
  /** Put the elements in another order, or in other groups. One undo step. */
  setElements: (elements: Element[]) => void;
  /** How much of these shows, 0 to 1. */
  setOpacity: (ids: string[], opacity: number) => void;
  setBackground: (bg: Background) => void;
  addSlide: () => boolean;
  /** Pass force=true to remove the last slide even if elements would be cut off. */
  removeLastSlide: (force?: boolean) => RemoveSlideResult;
};

/** How many of its own colours a project keeps. */
const MAX_COLOURS = 12;

const ASPECT_KEY = "aspect-locked";

function readAspectLocked(): boolean {
  try {
    return globalThis.localStorage?.getItem(ASPECT_KEY) !== "0";
  } catch {
    return true;
  }
}

export const useEditorStore = create<EditorState>()(
  temporal(
    (set, get) => ({
      meta: { id: "", name: "Untitled", mode: "template", templateId: null, createdAt: 0 },
      doc: emptyDoc(),
      fills: {},
      selectedId: null,
      picked: [],
      groupId: null,
      copying: null,
      cropId: null,
      swapId: null,
      editingTextId: null,
      panelFocusId: null,
      layersSlide: null,
      setLayersSlide: (slide) => {
        if (get().layersSlide !== slide) set({ layersSlide: slide });
      },
      viewSlide: 0,
      setViewSlide: (i) => {
        if (get().viewSlide !== i) set({ viewSlide: i });
      },
      viewZoom: 1,
      setViewZoom: (zoom) => {
        if (get().viewZoom !== zoom) set({ viewZoom: zoom });
      },
      setPanelFocus: (id) => {
        if (get().panelFocusId !== id) set({ panelFocusId: id });
      },
      aspectLocked: readAspectLocked(),

      setAspectLocked: (locked) => {
        try {
          localStorage.setItem(ASPECT_KEY, locked ? "1" : "0");
        } catch {
          // Private mode or no storage: the choice lasts for this session.
        }
        set({ aspectLocked: locked });
      },

      loadProject: (p) => {
        set({
          meta: { id: p.id, name: p.name, mode: p.mode, templateId: p.templateId, createdAt: p.createdAt, okEdges: p.okEdges, colours: p.colours, savedTemplateId: p.savedTemplateId },
          doc: p.doc,
          fills: p.fills,
          selectedId: null,
          picked: [],
          groupId: null,
          copying: null,
          cropId: null,
          swapId: null,
          editingTextId: null,
          viewZoom: 1,
          layersSlide: null,
        });
        const history = useEditorStore.temporal.getState();
        history.clear();
        history.resume(); // in case a live edit was still open
      },

      toProject: () => {
        const { meta, doc, fills } = get();
        return { schemaVersion: 1, ...meta, doc, fills, updatedAt: Date.now() };
      },

      rename: (name) => set((s) => ({ meta: { ...s.meta, name } })),

      setSavedTemplate: (id) => set((s) => ({ meta: { ...s.meta, savedTemplateId: id } })),

      acceptEdge: (key) => set((s) => ({ meta: { ...s.meta, okEdges: [...(s.meta.okEdges ?? []), key] } })),

      addColour: (color) => {
        const c = color.toLowerCase();
        const { meta } = get();
        if (meta.colours?.[0] === c) return;
        set({ meta: { ...meta, colours: [c, ...(meta.colours ?? []).filter((x) => x !== c)].slice(0, MAX_COLOURS) } });
      },

      commitBox: (id, patch) => {
        const { doc, meta } = get();
        let changed = false;
        const elements = doc.elements.map((el) => {
          if (el.id !== id) return el;
          let box = { ...el.box, ...patch };
          // Only once it is moved or resized: what an old project left further out stays.
          if (box.x !== el.box.x || box.y !== el.box.y || box.w !== el.box.w || box.h !== el.box.h) box = keepOnCanvas(box, doc);
          if (
            box.x === el.box.x && box.y === el.box.y && box.w === el.box.w &&
            box.h === el.box.h && box.rotation === el.box.rotation
          ) {
            return el;
          }
          changed = true;
          return placed(el, box, meta.mode);
        });
        if (changed) set({ doc: { ...doc, elements } });
      },

      commitElements: (els) => {
        const { doc, meta } = get();
        const next = new Map(els.map((el) => [el.id, el]));
        let changed = false;
        const elements = doc.elements.map((el) => {
          const to = next.get(el.id);
          if (!to || to === el) return el;
          const still = sameBox(to.box, el.box);
          const { box: _a, ...a } = to;
          const { box: _b, ...b } = el;
          if (still && shallowEqual(a, b)) return el;
          changed = true;
          return still ? to : placed(to, to.box, meta.mode);
        });
        if (changed) set({ doc: { ...doc, elements } });
      },

      commitBoxes: (boxes) => {
        get().commitElements(get().doc.elements.flatMap((el) => (boxes.has(el.id) ? [{ ...el, box: boxes.get(el.id)! } as Element] : [])));
      },

      commitFill: (frameId, fill) => {
        const { fills } = get();
        const current = fills[frameId];
        if (fill === null) {
          if (!current) return;
          const { [frameId]: _removed, ...rest } = fills;
          set({ fills: rest });
          return;
        }
        if (current && sameFill(current, fill)) return;
        set({ fills: { ...fills, [frameId]: fill } });
      },

      putPhoto: (id, photo) => {
        const { doc, fills } = get();
        const next = putPhoto(doc, fills, id, photo);
        if (next) set(next);
      },

      takePhoto: (id) => {
        const { doc, fills, meta, cropId } = get();
        const next = takePhoto(doc, fills, id, meta.mode);
        if (next) set({ ...next, cropId: cropId === id ? null : cropId });
      },

      commitFills: (next) => {
        if (Object.keys(next).length === 0) return;
        set((s) => ({ fills: { ...s.fills, ...next } }));
      },

      select: (id) =>
        set((s) => ({
          selectedId: id,
          picked: NONE,
          groupId: null,
          copying: null,
          cropId: id === s.cropId ? s.cropId : null,
          swapId: null,
          editingTextId: id === s.editingTextId ? s.editingTextId : null,
        })),

      pick: (ids) =>
        set((s) => ({ picked: ids.length ? withGroups(s.doc.elements, ids) : NONE, groupId: null, copying: null, selectedId: null, cropId: null, swapId: null, editingTextId: null })),

      togglePick: (id) => get().pick(togglePicked(get().doc.elements, get().picked, id)),

      selectGroup: (group) => {
        const ids = membersOf(get().doc.elements, group);
        get().pick(ids);
        if (ids.length) set({ groupId: group });
      },

      tapItem: (id) => {
        const { doc, picked, groupId, selectedId, select, selectGroup, togglePick } = get();
        const groupOf = (x: string | null) => doc.elements.find((el) => el.id === x)?.group;
        const group = groupOf(id);
        if (picked.length && !groupId) togglePick(id);
        else if (!group || group === groupOf(selectedId)) select(id);
        else if (group !== groupId) selectGroup(group);
      },

      enterGroup: (id) => {
        if (!get().groupId) return false;
        get().select(id);
        return true;
      },

      reselect: ({ selectedId, picked, groupId }) => {
        if (groupId) get().selectGroup(groupId);
        else if (picked.length) get().pick(picked);
        else get().select(selectedId);
      },

      groupPicked: () => {
        const { doc, meta, picked } = get();
        const ids = doc.elements.filter((el) => picked.includes(el.id) && isMovable(el, meta.mode)).map((el) => el.id);
        if (ids.length < 2) return;
        const group = uid();
        // A template's own words become yours, as when they are moved.
        const own = (el: Element): Element => (meta.mode === "template" && !el.added && el.group === group ? { ...el, added: true } : el);
        set({ doc: { ...doc, elements: groupItems(doc.elements, ids, group).map(own) } });
        get().selectGroup(group);
      },

      ungroup: () => {
        const { doc, picked } = get();
        const group = wholeGroup(doc.elements, picked);
        if (!group) return;
        set({ doc: { ...doc, elements: doc.elements.map((el) => (el.group === group ? ungrouped(el) : el)) } });
        get().pick(picked);
      },

      setCopying: (copying) => set({ copying, ...(copying && { selectedId: null, picked: NONE, groupId: null, cropId: null }) }),

      setSwapId: (id) => set({ swapId: id }),

      swapPhotos: (a, b) => {
        const { doc, fills } = get();
        const frame = (id: string) => doc.elements.find((e) => e.id === id && e.kind === "photoFrame") as PhotoFrameElement | undefined;
        const [fa, fb] = [frame(a), frame(b)];
        if (!fa || !fb || fa === fb || !fills[a]) return;
        // A crop only suits another frame of the same shape.
        const same = Math.abs(fa.box.w / fa.box.h - fb.box.w / fb.box.h) < 0.01;
        const next = { ...fills };
        const put = (id: string, fill?: PhotoFill) => {
          if (fill) next[id] = same ? fill : resetFill(fill);
          else delete next[id];
        };
        put(a, fills[b]);
        put(b, fills[a]);
        const looks = new Map([[a, looked(fb)], [b, looked(fa)]]);
        const alike = fa.look === fb.look && fa.stamp === fb.stamp && fa.leak === fb.leak;
        const elements = alike ? doc.elements : doc.elements.map((e) => (looks.has(e.id) ? ({ ...e, ...looks.get(e.id) } as Element) : e));
        let after = { doc: elements === doc.elements ? doc : { ...doc, elements }, fills: next };
        // A shape whose photo moved away is a shape again.
        for (const id of [a, b]) if (!next[id]) after = takePhoto(after.doc, after.fills, id, get().meta.mode) ?? after;
        set(after);
      },

      setEditingText: (id) => set({ editingTextId: id, selectedId: id ?? get().selectedId, cropId: null, ...(id && { picked: NONE }) }),

      setCropId: (id) => set({ cropId: id, selectedId: id ?? get().selectedId, ...(id && { picked: NONE }) }),

      addElements: (els, select = true) => {
        if (els.length === 0) return;
        const { doc, meta } = get();
        const added = meta.mode === "template" ? els.map((el) => ({ ...el, added: true })) : els;
        set({ doc: { ...doc, elements: [...doc.elements, ...added] }, ...(select && { selectedId: added[added.length - 1].id, picked: NONE }) });
      },

      updateElement: (id, patch) => {
        const { doc } = get();
        const elements = doc.elements.map((el) => (el.id === id ? ({ ...el, ...patch, id, kind: el.kind } as Element) : el));
        set({ doc: { ...doc, elements } });
      },

      setLook: (ids, look) => {
        const { doc } = get();
        const next = changePhotos(doc, (el) => ids.includes(el.id), () => ({ look }));
        if (next !== doc) set({ doc: next });
      },

      setStamp: (id, on) => {
        const { doc } = get();
        const next = changePhotos(doc, (el) => el.id === id, () => ({ stamp: on || undefined }));
        if (next !== doc) set({ doc: next });
      },

      newLeak: (id) => {
        const { doc } = get();
        const next = changePhotos(doc, (el) => el.id === id, (el) => ({ leak: (el.leak ?? 0) + 1 }));
        if (next !== doc) set({ doc: next });
      },

      useOnAll: (id) => {
        const state = get();
        const photos = photoElements(state);
        const from = photos.find((p) => p.id === id);
        if (!from) return;
        const ids = new Set(photos.map((p) => p.id));
        // "film" goes along as Reel, as the menu shows it.
        const look = menuLook(from.look);
        const next = changePhotos(state.doc, (el) => ids.has(el.id), (el) => ({
          look,
          // Text has no stamp, to give or to take.
          ...(el.kind !== "text" && from.kind !== "text" && { stamp: from.stamp }),
        }));
        if (next !== state.doc) set({ doc: next });
      },

      commitFit: (id, fit) => {
        const { doc } = get();
        const el = doc.elements.find((e) => e.id === id);
        if (!el || el.kind !== "photo") return;
        const f = el.fit;
        if (f.zoom === fit.zoom && f.offsetX === fit.offsetX && f.offsetY === fit.offsetY && f.rotation === fit.rotation) return;
        const elements = doc.elements.map((e) => (e.id === id ? ({ ...e, fit: { ...fit } } as Element) : e));
        set({ doc: { ...doc, elements } });
      },

      removeElement: (id) => {
        const { doc, fills, selectedId, cropId } = get();
        const { [id]: _gone, ...rest } = fills;
        set({
          doc: { ...doc, elements: tidyGroups(doc.elements.filter((el) => el.id !== id)) },
          fills: id in fills ? rest : fills,
          selectedId: selectedId === id ? null : selectedId,
          cropId: cropId === id ? null : cropId,
          editingTextId: get().editingTextId === id ? null : get().editingTextId,
        });
      },

      duplicateElement: (id) => {
        const { doc, fills } = get();
        const el = doc.elements.find((e) => e.id === id);
        if (!el) return null;
        const copy = ungrouped(copyOf(el));
        const nextFills = fills[id] ? { ...fills, [copy.id]: { ...fills[id] } } : fills;
        set({ doc: { ...doc, elements: [...doc.elements, copy] }, fills: nextFills, selectedId: copy.id, picked: NONE });
        return copy.id;
      },

      removeElements: (ids) => {
        const { doc, fills, meta } = get();
        const gone = new Set(doc.elements.filter((el) => ids.includes(el.id) && isFree(el, meta.mode)).map((el) => el.id));
        if (gone.size === 0) return;
        const left = Object.entries(fills).filter(([id]) => !gone.has(id));
        set({
          doc: { ...doc, elements: tidyGroups(doc.elements.filter((el) => !gone.has(el.id))) },
          fills: left.length < Object.keys(fills).length ? Object.fromEntries(left) : fills,
        });
        get().select(null);
      },

      duplicateElements: (ids) => {
        const { doc, fills, meta, groupId } = get();
        const nextFills = { ...fills };
        // The copies of a group are a group of their own.
        const groups = new Map<string, string>();
        // In drawing order, so the copies overlap as the originals do.
        const copies = doc.elements.filter((el) => ids.includes(el.id) && isFree(el, meta.mode)).map((el) => {
          const copy = copyOf(el);
          if (fills[el.id]) nextFills[copy.id] = { ...fills[el.id] };
          if (!el.group) return copy;
          if (!groups.has(el.group)) groups.set(el.group, uid());
          return { ...copy, group: groups.get(el.group) };
        });
        if (copies.length === 0) return;
        set({ doc: { ...doc, elements: tidyGroups([...doc.elements, ...copies]) }, fills: nextFills });
        const group = groupId && groups.get(groupId);
        if (group) get().selectGroup(group);
        else get().pick(copies.map((c) => c.id));
      },

      setLocked: (some, locked) => {
        const { doc, meta } = get();
        const ids = withGroups(doc.elements, some);
        let changed = false;
        const elements = doc.elements.map((el) => {
          if (!ids.includes(el.id) || !isYours(el, meta.mode) || !!el.locked === locked) return el;
          changed = true;
          const { locked: _, ...rest } = el;
          return (locked ? { ...rest, locked } : rest) as Element;
        });
        if (!changed) return;
        set({ doc: { ...doc, elements } });
        if (locked) get().select(null);
      },

      moveLayer: (ids, dir) => {
        const { elements } = get().doc;
        const past = nextPast(elements, ids, dir);
        if (past) get().setElements(moveBlock(elements, ids, past, dir === "up" ? "front" : "behind"));
      },

      setElements: (elements) => {
        const { doc } = get();
        if (elements !== doc.elements) set({ doc: { ...doc, elements } });
      },

      setOpacity: (ids, value) => {
        const opacity = value >= 1 ? undefined : value;
        const { doc } = get();
        get().setElements(
          doc.elements.some((el) => ids.includes(el.id) && el.opacity !== opacity)
            ? doc.elements.map((el) => (ids.includes(el.id) ? { ...el, opacity } : el))
            : doc.elements,
        );
      },

      setBackground: (background) => {
        const { doc } = get();
        set({ doc: { ...doc, background } });
      },

      addSlide: () => {
        const { doc } = get();
        if (doc.slideCount >= MAX_SLIDES) return false;
        set({ doc: { ...doc, slideCount: doc.slideCount + 1 } });
        return true;
      },

      removeLastSlide: (force = false) => {
        const { doc } = get();
        if (doc.slideCount <= MIN_SLIDES) return { ok: false, reason: "min" };
        const newCount = doc.slideCount - 1;
        const cutOff = elementsOutside(doc.elements, newCount * SLIDE_W);
        if (cutOff.length > 0 && !force) return { ok: false, reason: "cutoff", cutOff };
        set({ doc: { ...doc, slideCount: newCount } });
        return { ok: true };
      },
    }),
    {
      partialize: (state) => ({ doc: state.doc, fills: state.fills }),
      // Only record a history entry when the document or the fills actually changed.
      equality: (a, b) => a.doc === b.doc && a.fills === b.fills,
      limit: 100,
    },
  ),
);

/** One empty list, so that selecting one thing after another changes nothing that watches it. */
const NONE: string[] = [];

/** An item in a new place. A template's own words, moved, are yours from now on, like what you add. */
function placed(el: Element, box: Box, mode: ProjectMode): Element {
  const loose = mode === "template" && el.kind === "text" && !el.added;
  return reshape({ ...el, box, ...(loose && { added: true }) } as Element);
}

const sameBox = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.rotation === b.rotation;

function shallowEqual(a: object, b: object) {
  const keys = Object.keys(a) as (keyof typeof a)[];
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

const copyOf = (el: Element) => ({ ...structuredClone(el), id: uid(), box: { ...el.box, x: el.box.x + 40, y: el.box.y + 40 } }) as Element;

export function uid(): string {
  return globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
}

type Photo = PhotoHolder;

/** The look, stamp and leak of a photo, each listed even when unset, to copy onto another. */
const looked = ({ look, stamp, leak }: PhotoFrameElement) => ({ look, stamp, leak });

/** The document with the chosen photos changed, or the same document when nothing would be. */
function changePhotos(doc: Template, chosen: (el: Photo) => boolean, change: (el: Photo) => Partial<Photo>): Template {
  let changed = false;
  const elements = doc.elements.map((el) => {
    if ((el.kind !== "photo" && el.kind !== "photoFrame" && el.kind !== "text") || !chosen(el)) return el;
    const patch = change(el);
    if (Object.entries(patch).every(([key, value]) => (el as Record<string, unknown>)[key] === value)) return el;
    changed = true;
    return { ...el, ...patch } as Element;
  });
  return changed ? { ...doc, elements } : doc;
}

function sameFill(a: PhotoFill, b: PhotoFill) {
  return (
    a.blobId === b.blobId && a.zoom === b.zoom && a.offsetX === b.offsetX &&
    a.offsetY === b.offsetY && a.rotation === b.rotation && a.takenAt === b.takenAt
  );
}

/** Every item that shows a photo. */
export function photoElements(state: Pick<EditorState, "doc" | "fills">): PhotoHolder[] {
  return state.doc.elements.filter((el) => showsPhoto(el, state.fills));
}

function emptyDoc(): Template {
  return {
    schemaVersion: 1,
    id: "empty",
    name: "Untitled",
    tags: [],
    slideCount: 1,
    aspect: "4:5",
    background: { type: "solid", color: "#ffffff" },
    elements: [],
  };
}
