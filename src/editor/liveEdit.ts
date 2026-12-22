import { useEditorStore } from "../store/editorStore";

/**
 * Slider drags and other continuous edits: the canvas updates live, but undo
 * history records one step for the whole drag. History is paused during the
 * drag; at the end the starting state is put back silently and the final state
 * is set once, with history on.
 */
type State = ReturnType<typeof useEditorStore.getState>;
let session: { meta: State["meta"]; doc: State["doc"]; fills: State["fills"]; owner: unknown } | null = null;

/** A slider or picker is being dragged. */
export const isLiveEditing = () => session !== null;

/** Start a live edit. `owner` (e.g. the slider element) lets only that control end it. */
export function beginLiveEdit(owner?: unknown) {
  if (session) {
    if (session.owner === owner) return;
    endLiveEdit(); // another control's edit was still open: close it first
  }
  const { meta, doc, fills } = useEditorStore.getState();
  session = { meta, doc, fills, owner };
  useEditorStore.temporal.getState().pause();
}

/** End the live edit; with an owner, only if that owner started it. */
export function endLiveEdit(owner?: unknown) {
  if (!session) return;
  if (owner !== undefined && session.owner !== owner) return;
  const start = session;
  session = null;
  const { meta, doc, fills } = useEditorStore.getState();
  const temporal = useEditorStore.temporal.getState();
  // Never put one project's starting state into another.
  if (meta !== start.meta || (doc === start.doc && fills === start.fills)) {
    temporal.resume();
    return;
  }
  useEditorStore.setState({ doc: start.doc, fills: start.fills });
  temporal.resume();
  useEditorStore.setState({ doc, fills });
}

/** Drop the owner's live edit: the project goes back to how it was, with nothing to undo. */
export function cancelLiveEdit(owner: unknown) {
  if (!session || session.owner !== owner) return;
  const start = session;
  session = null;
  if (useEditorStore.getState().meta === start.meta) useEditorStore.setState({ doc: start.doc, fills: start.fills });
  useEditorStore.temporal.getState().resume();
}

/** Undo and redo. An edit still open (the colour picker) is closed first, so it is the step undone. */
export function undo() {
  endLiveEdit();
  useEditorStore.temporal.getState().undo();
}
export function redo() {
  endLiveEdit();
  useEditorStore.temporal.getState().redo();
}

/** Props for an <input type="range"> that edits live as one undo step. */
export function liveRangeProps() {
  const begin = (e: { currentTarget: EventTarget }) => beginLiveEdit(e.currentTarget);
  const end = (e: { currentTarget: EventTarget }) => endLiveEdit(e.currentTarget);
  return {
    onPointerDown: begin,
    onKeyDown: begin,
    onPointerUp: end,
    onPointerCancel: end,
    onKeyUp: end,
    onBlur: end,
  };
}
