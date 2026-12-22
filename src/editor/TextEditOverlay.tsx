import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import type Konva from "konva";
import { cssFont } from "../canvas/fonts";
import { DEFAULT_LINE_HEIGHT, withMeasuredHeight } from "../canvas/textLayout";
import type { TextElement } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { useCloseRequest } from "../ui/useCloseRequest";
import { isSampleText } from "./templateText";

type Props = { stageRef: React.RefObject<Konva.Stage | null> };

/**
 * Typing into a text element: an HTML textarea drawn exactly over the (hidden)
 * Konva text, so the phone keyboard, selection and autocorrect all work.
 * The whole edit is committed once, as one undo step.
 */
export function TextEditOverlay({ stageRef }: Props) {
  const id = useEditorStore((s) => s.editingTextId);
  const el = useEditorStore((s) => s.doc.elements.find((e) => e.id === s.editingTextId));
  if (!id || !el || el.kind !== "text") return null;
  return <Editor key={id} el={el} stageRef={stageRef} />;
}

function Editor({ el, stageRef }: { el: TextElement; stageRef: Props["stageRef"] }) {
  const [value, setValue] = useState(el.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useCloseRequest(true, () => ref.current?.blur());

  // Follow the stage when it pans or rescales (e.g. the keyboard opening resizes the view).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const events = "xChange yChange scaleXChange widthChange heightChange";
    stage.on(events, rerender);
    return () => {
      stage.off(events, rerender);
    };
  }, [stageRef]);

  useLayoutEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    ta.focus({ preventScroll: true });
    if (isSampleText(el.id, el.text)) ta.select();
    else ta.setSelectionRange(ta.value.length, ta.value.length);
    // Commit only on unmount if blur never fired (e.g. undo while typing).
    return () => {
      if (!done.current) commit(ta.value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    ta.style.height = "0px";
    ta.style.height = `${ta.scrollHeight}px`;
  });

  function commit(text: string) {
    done.current = true;
    const st = useEditorStore.getState();
    const current = st.doc.elements.find((e) => e.id === el.id);
    if (!current || current.kind !== "text") return;
    if (!text.trim()) {
      if (st.meta.mode === "freeform") st.removeElement(el.id);
      else if (st.editingTextId === el.id) st.setEditingText(null);
      return;
    }
    if (text !== current.text) {
      const sized = withMeasuredHeight({ ...current, text });
      st.updateElement(el.id, { text, box: sized.box });
    }
    if (useEditorStore.getState().editingTextId === el.id) st.setEditingText(null);
  }

  const stage = stageRef.current;
  if (!stage) return null;
  const scale = stage.scaleX();
  const lineHeight = el.lineHeight ?? DEFAULT_LINE_HEIGHT;
  const { box } = el;
  return (
    <textarea
      ref={ref}
      className="text-edit"
      aria-label="Text"
      value={value}
      spellCheck
      onChange={(e) => setValue(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          ref.current?.blur();
        }
      }}
      style={{
        left: stage.x() + box.x * scale,
        top: stage.y() + box.y * scale,
        width: box.w * scale,
        font: cssFont(el.font, el.size * scale, lineHeight),
        letterSpacing: `${(el.letterSpacing ?? 0) * scale}px`,
        color: el.color,
        textAlign: el.align,
        transform: box.rotation ? `rotate(${box.rotation}deg)` : undefined,
        transformOrigin: `${(box.w * scale) / 2}px ${(box.h * scale) / 2}px`,
      }}
    />
  );
}
