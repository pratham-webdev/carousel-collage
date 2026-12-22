import {
  BaseEdge, EdgeLabelRenderer, Handle, Position, getSmoothStepPath, type Edge, type EdgeProps, type Node, type NodeProps,
} from "@xyflow/react";
import {
  Archive, Cpu, Database, FileArchive, Frame, History, House, Image, ImageDown, ImagePlus, Images, Layers, LayoutTemplate,
  MemoryStick, Pencil, Save, Share, SlidersHorizontal, Smartphone, SquarePlus, SquareStack,
} from "lucide-react";
import { createContext, memo, useContext } from "react";
import type { Icon } from "../editor/Tool";
import { KIND_NAMES, PARTS, type Flow, type PartId, type PartKind } from "./flows";
import { SLIDE_W, type Side } from "./layout";

const ICONS: Record<PartId, Icon> = {
  home: House, newProject: SquarePlus, templates: LayoutTemplate, editor: Pencil, tray: SlidersHorizontal, canvas: Frame,
  scene: Layers, store: MemoryStick, undo: History, import: ImagePlus, worker: Cpu, cache: Images, photos: Image,
  projects: Database, thumbs: Image, db: Database, autosave: Save, thumbnail: ImageDown, sheet: Share, exporter: SquareStack,
  renderer: Frame, backup: Archive, zip: FileArchive, phone: Smartphone,
};

const POSITIONS: Record<Side, Position> = {
  top: Position.Top, right: Position.Right, bottom: Position.Bottom, left: Position.Left,
};

/** The tapped part, by node id, and how to open one. */
export const OpenPart = createContext<{ openId: string | null; open: (nodeId: string) => void }>({
  openId: null,
  open: () => {},
});

export type SlideNode = Node<{ flow: Flow; index: number }, "slide">;
export type PartNode = Node<{ part: PartId; sides: Side[] }, "part">;
export type ArrowEdge = Edge<{ label: string; step: number | null; both: boolean }, "arrow">;

/** One slide of the canvas: paper, a number above it and a dashed seam to the next. */
export const SlidePaper = memo(function SlidePaper({ data: { flow, index } }: NodeProps<SlideNode>) {
  return (
    <section className="hw-slide" aria-label={flow.title}>
      <span className="hw-slide-no" aria-hidden>{index + 1}</span>
      <h2>{flow.title}</h2>
      <p>{flow.note}</p>
      {index === 0 && (
        <ul className="hw-key">
          {(Object.keys(KIND_NAMES) as PartKind[]).map((k) => (
            <li key={k} data-kind={k}>{KIND_NAMES[k]}</li>
          ))}
        </ul>
      )}
    </section>
  );
});

/** A part of the app: a button that opens its description in the tray. */
export const PartCard = memo(function PartCard({ id, data }: NodeProps<PartNode>) {
  const { openId, open } = useContext(OpenPart);
  const part = PARTS[data.part];
  const I = ICONS[data.part];
  return (
    <>
      <button
        className={`hw-part${openId === id ? " on" : ""}`}
        data-kind={part.kind}
        aria-expanded={openId === id}
        onClick={() => open(id)}
      >
        <I size={20} strokeWidth={1.9} aria-hidden />
        <span>
          <strong>{part.name}</strong>
          <small>{part.sub}</small>
        </span>
      </button>
      {data.sides.map((side) => (
        <Handle key={side} id={side} type="source" position={POSITIONS[side]} isConnectable={false} />
      ))}
    </>
  );
});

/** An arrow with its label beside the line (down or up) or above it (across). */
export const LabelledArrow = memo(function LabelledArrow(props: EdgeProps<ArrowEdge>) {
  const { sourceX, sourceY, targetX, targetY, data } = props;
  const [path, midX, midY] = getSmoothStepPath({ ...props, borderRadius: 14 });
  const upright = Math.abs(sourceX - targetX) < 1;
  // The right column has less room before the seam.
  const narrow = upright && sourceX % SLIDE_W > SLIDE_W / 2;
  const across = Math.abs(sourceY - targetY) < 1;
  return (
    <>
      <BaseEdge path={path} markerStart={props.markerStart} markerEnd={props.markerEnd} />
      <EdgeLabelRenderer>
        <div
          className={`hw-label ${upright ? "hw-label-beside" : across ? "hw-label-across" : "hw-label-above"}${narrow ? " hw-label-narrow" : ""}`}
          style={{ left: midX, top: midY }}
        >
          {data?.step != null && <b>{data.step}</b>}
          <span>{data?.label}</span>
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
