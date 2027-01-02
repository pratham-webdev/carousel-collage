import { styleFor } from "../model/copyStyle";
import { useEditorStore } from "../store/editorStore";
import { tick } from "../ui/haptics";
import { applyText } from "./textActions";

/** Copy style is on and this item was tapped: it takes the style. One undo step. */
export async function takeStyle(id: string) {
  const { doc, fills, meta, copying, setCopying, updateElement } = useEditorStore.getState();
  const from = doc.elements.find((el) => el.id === copying?.from);
  const to = doc.elements.find((el) => el.id === id);
  if (!copying || !from || !to || to.locked || from === to) return;
  const style = styleFor(from, to, fills, meta.mode);
  if (!Object.keys(style).length) return;
  tick();
  setCopying({ ...copying, done: [...new Set([...copying.done, id])] });
  // Text at another size is measured again.
  if (to.kind === "text") await applyText(id, style);
  else updateElement(id, style);
}
