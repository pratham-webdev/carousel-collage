import { createContext, useContext } from "react";
import type Konva from "konva";
import type { Element, PhotoFill, PhotoFit } from "../model/types";

/**
 * Callbacks from canvas nodes to the editor. Absent when rendering for export,
 * which makes every node non-interactive.
 */
export type EditorHandlers = {
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDragBegin: (id: string) => void;
  onCommitMove: (id: string, x: number, y: number) => void;
  /** Tap on a photo frame: open the picker if empty, select it if filled. */
  onFrameTap: (frameId: string) => void;
  /** End of a pan/zoom/rotate gesture inside a frame: one undo step. */
  onCommitFill: (frameId: string, fill: PhotoFill) => void;
  /** End of a crop gesture on a freeform photo: one undo step. */
  onCommitFit: (id: string, fit: PhotoFit) => void;
  /** Double-tap on a freeform photo: start adjusting its crop. */
  onEnterCrop: (id: string) => void;
  /** Double-tap on text: type into it. */
  onEditText: (id: string) => void;
  /** The text element hidden under the HTML editor overlay. */
  editingTextId: string | null;
  /** Called on every drag move: snaps the node and shows guides. */
  onDragSnap: (node: Konva.Node, el: Element) => void;
  /** The element whose photo is being panned/zoomed (gestures go to the photo, not the box). */
  adjustId: string | null;
  /** Whether frames can be moved as boxes (freeform) or only filled (template). */
  framesMovable: boolean;
};

const Ctx = createContext<EditorHandlers | null>(null);
export const EditorHandlersProvider = Ctx.Provider;
export const useEditorHandlers = () => useContext(Ctx);
