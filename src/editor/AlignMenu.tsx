import { useState } from "react";
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, Minus, Plus,
} from "lucide-react";
import { alignBoxes, gaps, mainAxis, spaceBoxes, type Axis, type Boxes, type Edge, type Item } from "../model/arrange";
import { keepOnCanvas } from "../model/geometry";
import { isMovable } from "../model/shapes";
import { useEditorStore } from "../store/editorStore";
import { DropUp } from "./DropUp";
import { Tool, type Icon } from "./Tool";

const EDGES: [edge: Edge, label: string, icon: Icon, spoken: string][] = [
  ["left", "Left", AlignStartVertical, "Align left edges"],
  ["centre", "Centre", AlignCenterVertical, "Centre across"],
  ["right", "Right", AlignEndVertical, "Align right edges"],
  ["top", "Top", AlignStartHorizontal, "Align top edges"],
  ["middle", "Middle", AlignCenterHorizontal, "Centre down"],
  ["bottom", "Bottom", AlignEndHorizontal, "Align bottom edges"],
];
/** What − and + change the gap by, rpx. */
const STEP = 10;

/** Line up and space what is selected, one item or several. Each tap is one undo step. */
export function AlignMenu({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const doc = useEditorStore((s) => s.doc);
  const mode = useEditorStore((s) => s.meta.mode);
  const commitBoxes = useEditorStore((s) => s.commitBoxes);
  const items: Item[] = doc.elements
    .filter((el) => ids.includes(el.id))
    .map((el) => ({ id: el.id, box: el.box, fixed: !isMovable(el, mode) }));
  const several = items.length > 1;
  const [slide, setSlide] = useState(!several);
  const toSlide = slide || !several;
  const [chosen, setAxis] = useState<Axis | null>(null);
  const axis = chosen ?? mainAxis(items);
  const between = gaps(items, axis);
  const gap = between.length ? Math.round(between.reduce((a, b) => a + b, 0) / between.length) : 0;

  const commit = (boxes: Boxes) => commitBoxes(new Map([...boxes].map(([id, b]) => [id, keepOnCanvas(b, doc)])));
  const spread = (to: Axis) => {
    setAxis(to);
    // Two have only one gap, which is even as it is.
    if (items.length > 2) commit(spaceBoxes(items, to));
  };
  const widen = (by: 1 | -1) => {
    setAxis(axis);
    const next = by > 0 ? Math.floor(gap / STEP + 1) * STEP : Math.ceil(gap / STEP - 1) * STEP;
    commit(spaceBoxes(items, axis, next));
  };

  return (
    <DropUp title="Align" onClose={onClose}>
      <div className="seg" role="radiogroup" aria-label="Align to">
        <button role="radio" aria-checked={!toSlide} className={toSlide ? "" : "on"} disabled={!several} onClick={() => setSlide(false)}>To each other</button>
        <button role="radio" aria-checked={toSlide} className={toSlide ? "on" : ""} onClick={() => setSlide(true)}>To the slide</button>
      </div>
      <div className="menu-tools align-tools" role="group" aria-label="Line up">
        {EDGES.map(([edge, label, icon, spoken]) => (
          <Tool key={edge} icon={icon} label={label} ariaLabel={spoken} onClick={() => commit(alignBoxes(items, edge, toSlide ? doc : undefined))} />
        ))}
      </div>
      {several && (
        <div className="align-space" role="group" aria-label="Space evenly">
          <Tool icon={AlignHorizontalSpaceAround} label="Across" on={axis === "across"} ariaLabel="Space evenly across" onClick={() => spread("across")} />
          <Tool icon={AlignVerticalSpaceAround} label="Down" on={axis === "down"} ariaLabel="Space evenly down" onClick={() => spread("down")} />
          <span className="dropup-label">Gap</span>
          <button className="align-step" aria-label="Smaller gap" onClick={() => widen(-1)}><Minus size={20} aria-hidden /></button>
          <output aria-label="Gap">{gap}</output>
          <button className="align-step" aria-label="Bigger gap" onClick={() => widen(1)}><Plus size={20} aria-hidden /></button>
        </div>
      )}
    </DropUp>
  );
}
