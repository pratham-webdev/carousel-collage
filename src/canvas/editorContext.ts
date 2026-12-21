import { createContext, useContext } from "react";
import type { PhotoFill } from "../model/types";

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
  /** Whether frames can be moved as boxes (freeform) or only filled (template). */
  framesMovable: boolean;
};

const Ctx = createContext<EditorHandlers | null>(null);
export const EditorHandlersProvider = Ctx.Provider;
export const useEditorHandlers = () => useContext(Ctx);
