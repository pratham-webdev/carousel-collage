import { createContext, useContext } from "react";
import type Konva from "konva";
import type { Element, PhotoFill, PhotoFit, ProjectMode } from "../model/types";

/**
 * Callbacks from canvas nodes to the editor. Absent when rendering for export,
 * which makes every node non-interactive.
 */
export type EditorHandlers = {
  selectedId: string | null;
  /** The items picked while selecting several. */
  picked: string[];
  /** What is picked is a group, which is one item to you: the others can be moved instead. */
  grouped: boolean;
  /** Taps only copy a style: nothing moves. */
  still: boolean;
  onSelect: (id: string) => void;
  onDragBegin: (id: string) => void;
  onCommitMove: (id: string, x: number, y: number) => void;
  /** Tap on a photo frame: open the picker if empty, else swap with it or select it. */
  onFrameTap: (frameId: string) => void;
  /** End of a pan/zoom/rotate gesture inside a frame: one undo step. */
  onCommitFill: (frameId: string, fill: PhotoFill) => void;
  /** End of a crop gesture on a photo you can move: one undo step. */
  onCommitFit: (id: string, fit: PhotoFit) => void;
  /** Double-tap on a photo you can move: start adjusting its crop. */
  onEnterCrop: (id: string) => void;
  /** Double-tap on anything else: select it by itself, if its group is selected. */
  onEnter: (id: string) => void;
  /** Double-tap on text: type into it. */
  onEditText: (id: string) => void;
  /** The text element hidden under the HTML editor overlay. */
  editingTextId: string | null;
  /** Called on every drag move: snaps the node and shows guides. */
  onDragSnap: (node: Konva.Node, el: Element) => void;
  /** The element whose photo is being panned/zoomed (gestures go to the photo, not the box). */
  adjustId: string | null;
  /** With each item's own mark, decides whether it can be moved (model/shapes.ts). */
  mode: ProjectMode;
};

const Ctx = createContext<EditorHandlers | null>(null);
export const EditorHandlersProvider = Ctx.Provider;
export const useEditorHandlers = () => useContext(Ctx);
