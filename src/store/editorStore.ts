import { create } from "zustand";
import { temporal } from "zundo";
import { MAX_SLIDES, MIN_SLIDES, SLIDE_W, elementsOutside } from "../model/geometry";
import type { Box, Element, PhotoFill, Project, ProjectMode, Template } from "../model/types";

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
};

export type EditorState = {
  meta: Meta;
  /** The layout being edited. Tracked by undo/redo. */
  doc: Template;
  /** Photos in frames, by frame id. Tracked by undo/redo. */
  fills: Record<string, PhotoFill>;
  /** UI state: not part of undo history. */
  selectedId: string | null;

  /** Open a project and clear undo history. */
  loadProject: (project: Project) => void;
  /** The current state as a Project, for saving. */
  toProject: () => Project;
  rename: (name: string) => void;
  /**
   * Commit a box change. Gestures update Konva nodes directly while in progress
   * and call this once at the end, so each gesture is exactly one undo step.
   */
  commitBox: (id: string, box: Partial<Box>) => void;
  /** Set (or clear, with null) the photo in a frame. One undo step. */
  commitFill: (frameId: string, fill: PhotoFill | null) => void;
  /** Set several fills at once (auto-fill). One undo step. */
  commitFills: (fills: Record<string, PhotoFill>) => void;
  select: (id: string | null) => void;
  addSlide: () => boolean;
  /** Pass force=true to remove the last slide even if elements would be cut off. */
  removeLastSlide: (force?: boolean) => RemoveSlideResult;
};

export const useEditorStore = create<EditorState>()(
  temporal(
    (set, get) => ({
      meta: { id: "", name: "Untitled", mode: "template", templateId: null, createdAt: 0 },
      doc: emptyDoc(),
      fills: {},
      selectedId: null,

      loadProject: (p) => {
        set({
          meta: { id: p.id, name: p.name, mode: p.mode, templateId: p.templateId, createdAt: p.createdAt },
          doc: p.doc,
          fills: p.fills,
          selectedId: null,
        });
        useEditorStore.temporal.getState().clear();
      },

      toProject: () => {
        const { meta, doc, fills } = get();
        return { schemaVersion: 1, ...meta, doc, fills, updatedAt: Date.now() };
      },

      rename: (name) => set((s) => ({ meta: { ...s.meta, name } })),

      commitBox: (id, patch) => {
        const { doc } = get();
        let changed = false;
        const elements = doc.elements.map((el) => {
          if (el.id !== id) return el;
          const box = { ...el.box, ...patch };
          if (
            box.x === el.box.x && box.y === el.box.y && box.w === el.box.w &&
            box.h === el.box.h && box.rotation === el.box.rotation
          ) {
            return el;
          }
          changed = true;
          return { ...el, box } as Element;
        });
        if (changed) set({ doc: { ...doc, elements } });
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

      commitFills: (next) => {
        if (Object.keys(next).length === 0) return;
        set((s) => ({ fills: { ...s.fills, ...next } }));
      },

      select: (id) => set({ selectedId: id }),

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

function sameFill(a: PhotoFill, b: PhotoFill) {
  return (
    a.blobId === b.blobId && a.zoom === b.zoom && a.offsetX === b.offsetX &&
    a.offsetY === b.offsetY && a.rotation === b.rotation
  );
}

/** Empty photo frames in drawing order. */
export function emptyFrameIds(state: Pick<EditorState, "doc" | "fills">): string[] {
  return state.doc.elements
    .filter((el) => el.kind === "photoFrame" && !state.fills[el.id])
    .map((el) => el.id);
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
