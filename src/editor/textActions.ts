import { widenToKeepLines, withMeasuredHeight } from "../canvas/textLayout";
import { canvasSize } from "../model/geometry";
import { ensureFont } from "../fonts/loadFonts";
import type { TextElement } from "../model/types";
import { useEditorStore } from "../store/editorStore";

/**
 * Change a text element and re-measure its height with the real font, keeping
 * the top edge in place. One undo step.
 */
export async function applyText(id: string, patch: Partial<Omit<TextElement, "kind" | "id">>) {
  const start = useEditorStore.getState().doc.elements.find((e) => e.id === id);
  if (!start || start.kind !== "text") return;
  if (patch.font) await ensureFont(patch.font);
  // Re-read: the document may have changed while the font loaded.
  const el = useEditorStore.getState().doc.elements.find((e) => e.id === id);
  if (!el || el.kind !== "text") return;
  const sized = widenToKeepLines(el, { ...el, ...patch, box: { ...el.box, ...patch.box } }, maxTextWidth());
  useEditorStore.getState().updateElement(id, { ...patch, box: sized.box });
}

/** Grow or shrink text about its centre: font size and wrap width scale together. */
export function scaleText(el: TextElement, factor: number) {
  const size = Math.round(Math.min(600, Math.max(12, el.size * factor)));
  const k = size / el.size;
  if (k === 1) return;
  const w = Math.round(el.box.w * k);
  const cx = el.box.x + el.box.w / 2;
  const cy = el.box.y + el.box.h / 2;
  const sized = withMeasuredHeight({ ...el, size, box: { ...el.box, w } });
  useEditorStore.getState().updateElement(el.id, {
    size,
    box: { ...sized.box, x: Math.round(cx - w / 2), y: Math.round(cy - sized.box.h / 2) },
  });
}

/** Text boxes can grow up to the whole canvas width. */
export function maxTextWidth() {
  return canvasSize(useEditorStore.getState().doc).width;
}
