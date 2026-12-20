import { create } from "zustand";
import { temporal } from "zundo";
import { MAX_SLIDES, MIN_SLIDES, SLIDE_W, elementsOutside } from "../model/geometry";
import type { Box, Element, Template } from "../model/types";

export type RemoveSlideResult =
  | { ok: true }
  | { ok: false; reason: "min" }
  | { ok: false; reason: "cutoff"; cutOff: Element[] };

export type EditorState = {
  /** The document being edited. Only this is tracked by undo/redo. */
  doc: Template;
  /** UI state: not part of undo history. */
  selectedId: string | null;

  /** Replace the document and clear undo history (e.g. when opening a project). */
  loadDoc: (doc: Template) => void;
  /**
   * Commit a box change. Gestures update Konva nodes directly while in progress
   * and call this once at the end, so each gesture is exactly one undo step.
   */
  commitBox: (id: string, box: Partial<Box>) => void;
  select: (id: string | null) => void;
  addSlide: () => boolean;
  /** Pass force=true to remove the last slide even if elements would be cut off. */
  removeLastSlide: (force?: boolean) => RemoveSlideResult;
};

export const useEditorStore = create<EditorState>()(
  temporal(
    (set, get) => ({
      doc: emptyDoc(),
      selectedId: null,

      loadDoc: (doc) => {
        set({ doc, selectedId: null });
        useEditorStore.temporal.getState().clear();
      },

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
      partialize: (state) => ({ doc: state.doc }),
      // Only record a history entry when the document object actually changed.
      equality: (a, b) => a.doc === b.doc,
      limit: 100,
    },
  ),
);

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
