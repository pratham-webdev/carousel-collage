import type { PhotoFill, Template } from "../model/types";
import { canvasSize } from "../model/geometry";
import { BackgroundNode } from "./BackgroundNode";
import { ElementNode } from "./ElementNode";

/**
 * The scene itself, shared by the editor and export (PLAN.md §6.6), so both
 * draw exactly the same thing. Returns layer contents, not layers.
 */
export function SceneBackground({ doc }: { doc: Template }) {
  const { width, height } = canvasSize(doc);
  return <BackgroundNode background={doc.background} width={width} height={height} />;
}

export function SceneElements({ doc, fills }: { doc: Template; fills: Record<string, PhotoFill> }) {
  return (
    <>
      {doc.elements.map((el) => (
        <ElementNode key={el.id} el={el} fill={el.kind === "photoFrame" ? fills[el.id] : undefined} />
      ))}
    </>
  );
}
