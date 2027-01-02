import { Text } from "react-konva";
import type Konva from "konva";
import { useFontReady } from "../fonts/loadFonts";
import type { TextElement } from "../model/types";
import { fontFamilyStack, konvaFontStyle } from "./fonts";
import { DEFAULT_LINE_HEIGHT } from "./textLayout";

/** The words of a text, painted in its colour or cut out of its photo. */
export function Letters({ el, nodeRef, hidden }: { el: TextElement; nodeRef?: React.Ref<Konva.Text>; hidden?: boolean }) {
  const ready = useFontReady(el.font);
  return (
    <Text
      // Remount when the real font arrives so Konva re-measures the lines.
      key={ready ? "font" : "fallback"}
      ref={nodeRef}
      width={el.box.w}
      opacity={hidden ? 0 : 1}
      text={el.text}
      fontFamily={fontFamilyStack(el.font)}
      fontStyle={konvaFontStyle(el.font)}
      fontSize={el.size}
      fill={el.color}
      align={el.align}
      lineHeight={el.lineHeight ?? DEFAULT_LINE_HEIGHT}
      letterSpacing={el.letterSpacing ?? 0}
      perfectDrawEnabled={false}
    />
  );
}
