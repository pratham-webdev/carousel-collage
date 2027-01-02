import { useLayoutEffect, useRef } from "react";
import { Circle, Group, Path, Rect, Transformer } from "react-konva";
import type Konva from "konva";
import { boundsBox, scaleFrom, union, type Boxes } from "../model/arrange";
import { keepOnCanvas } from "../model/geometry";
import type { Box, Element, Template } from "../model/types";
import { useEditorStore } from "../store/editorStore";
import { SELECT } from "./colors";
import { SelectionOutline } from "./SelectionOutline";
import { withMeasuredHeight } from "./textLayout";

/** Several boxes brought back as one, so they keep their places to each other. */
export function keepTogether(boxes: Boxes, doc: Pick<Template, "slideCount" | "aspect">): Boxes {
  const all = boundsBox(union([...boxes.values()]));
  const kept = keepOnCanvas(all, doc);
  if (kept === all) return boxes;
  return new Map([...boxes].map(([id, b]) => [id, { ...b, x: b.x + kept.x - all.x, y: b.y + kept.y - all.y }]));
}

/** What is picked while selecting several (UI layer): an outline each, and a tick where the box handles aren't shown. */
export function PickedMarks({ boxes, scale, ticks }: { boxes: Box[]; scale: number; ticks: boolean }) {
  const px = 1 / scale;
  return boxes.map((b, i) => (
    <Group key={i}>
      <SelectionOutline box={b} scale={scale} />
      {ticks && (
        <Group x={b.x + b.w / 2} y={b.y + b.h / 2} rotation={b.rotation} listening={false}>
          <Group x={b.w / 2 - 19 * px} y={-b.h / 2 + 19 * px} rotation={-b.rotation} scaleX={px} scaleY={px}>
            <Circle radius={13} fill="#ffffff" />
            <Circle radius={11} fill={SELECT} />
            <Path data="M20 6 9 17l-5-5" x={-7.5} y={-7} scaleX={0.62} scaleY={0.62} stroke="#ffffff" strokeWidth={4} lineCap="round" lineJoin="round" />
          </Group>
        </Group>
      )}
    </Group>
  ));
}

const isLine = (el: Element) => el.kind === "shape" && el.shape === "line";
/** The smallest side an item may get, rpx. */
const LEAST = 10;

/**
 * The box around several items, with a handle on each corner. Konva can hold
 * many nodes at once, but then it moves each by itself and ends each as its own
 * change. So the handles hold one empty box, and the items follow it.
 */
export function PickedHandles({ els, layerRef, visible, anchorStyleFunc, onResizing }: {
  els: Element[];
  layerRef: React.RefObject<Konva.Layer | null>;
  visible: boolean;
  anchorStyleFunc: (anchor: Konva.Rect) => void;
  /** The handles are being dragged: what marks the items should step aside. */
  onResizing: (on: boolean) => void;
}) {
  const frame = useRef<Konva.Rect>(null);
  const tr = useRef<Konva.Transformer>(null);
  const box = boundsBox(union(els.map((e) => e.box)));
  useLayoutEffect(() => {
    if (!frame.current || !tr.current) return;
    tr.current.nodes([frame.current]);
  }, []);
  useLayoutEffect(() => {
    tr.current?.forceUpdate();
    tr.current?.getLayer()?.batchDraw();
  });

  const least = Math.max(...els.map((e) => LEAST / (isLine(e) ? e.box.w : Math.min(e.box.w, e.box.h))));
  /** How big the box is now, and the point that has stayed where it was. */
  const change = () => {
    const f = frame.current!;
    const k = f.scaleX();
    const still = (now: number, was: number) => (Math.abs(1 - k) < 1e-6 ? was : (now - was * k) / (1 - k));
    return { k, at: { x: still(f.x(), box.x), y: still(f.y(), box.y) } };
  };
  const node = (id: string) => layerRef.current?.findOne(`#${id}`);

  const onTransform = () => {
    const { k, at } = change();
    for (const el of els) {
      const b = scaleFrom(el.box, k, at);
      const n = node(el.id);
      n?.position({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
      n?.scale({ x: k, y: isLine(el) ? 1 : k });
    }
  };
  const onTransformEnd = () => {
    if (!frame.current) return; // gone while a handle was held
    const { k, at } = change();
    frame.current.setAttrs({ x: box.x, y: box.y, scaleX: 1, scaleY: 1 });
    const sized = els.map((el) => {
      let b = scaleFrom(el.box, k, at);
      if (isLine(el)) b = { ...b, h: el.box.h, y: b.y + (b.h - el.box.h) / 2 };
      if (el.kind !== "text") return { ...el, box: b } as Element;
      // Letters wrap afresh at their new size: what that adds or takes is shared by top and bottom.
      const next = withMeasuredHeight({ ...el, size: Math.round(el.size * k * 100) / 100, box: b });
      return { ...next, box: { ...next.box, y: b.y + (b.h - next.box.h) / 2 } };
    });
    const { doc, commitElements } = useEditorStore.getState();
    const kept = keepTogether(new Map(sized.map((e) => [e.id, e.box])), doc);
    commitElements(sized.map((e) => ({ ...e, box: kept.get(e.id)! }) as Element));
    // React only moves what it knows has changed.
    for (const el of useEditorStore.getState().doc.elements) {
      if (!kept.has(el.id)) continue;
      node(el.id)?.setAttrs({ x: el.box.x + el.box.w / 2, y: el.box.y + el.box.h / 2, scaleX: 1, scaleY: 1 });
    }
    onResizing(false);
  };

  return (
    <>
      <Rect ref={frame} x={box.x} y={box.y} width={box.w} height={box.h} listening={false} />
      <Transformer
        ref={tr}
        visible={visible}
        rotateEnabled={false}
        keepRatio
        enabledAnchors={["top-left", "top-right", "bottom-left", "bottom-right"]}
        anchorStyleFunc={anchorStyleFunc}
        anchorSize={18}
        anchorCornerRadius={9}
        anchorStroke={SELECT}
        anchorFill="#ffffff"
        borderStroke={SELECT}
        borderStrokeWidth={1.5}
        borderDash={[6, 5]}
        padding={8}
        flipEnabled={false}
        boundBoxFunc={(was, now) => (now.width / (box.w * (frame.current?.getStage()?.scaleX() ?? 1)) < least ? was : now)}
        onTransformStart={() => onResizing(true)}
        onTransform={onTransform}
        onTransformEnd={onTransformEnd}
      />
    </>
  );
}
