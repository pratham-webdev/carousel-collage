import { usePageTitle } from "../ui/usePageTitle";
import {
  Background, BackgroundVariant, ConnectionMode, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow, type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import {
  Archive, BookOpen, ChevronLeft, ChevronRight, ImagePlus, Maximize, Pencil, Save, Share, SquarePlus, Workflow,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DropUp } from "../editor/DropUp";
import { Tool, type Icon } from "../editor/Tool";
import { useElementSize } from "../ui/useElementSize";
import { FLOWS, KIND_NAMES, PARTS, type Flow, type PartId } from "./flows";
import "./diagram.css";
import { PART_H, PART_W, SLIDE_H, SLIDE_W, arrowCells, arrowSides, cellPosition, usedSides } from "./layout";
import { LabelledArrow, OpenPart, PartCard, SlidePaper, type ArrowEdge, type PartNode, type SlideNode } from "./nodes";

const TAB_ICONS: Record<Flow["id"], Icon> = {
  overview: Workflow, start: SquarePlus, photo: ImagePlus, edit: Pencil, save: Save, export: Share, backup: Archive,
};

const NODE_TYPES = { slide: SlidePaper, part: PartCard };
const EDGE_TYPES = { arrow: LabelledArrow };
const EXTENT: [[number, number], [number, number]] = [[-400, -400], [FLOWS.length * SLIDE_W + 400, SLIDE_H + 500]];

const partNodeId = (flow: Flow, part: PartId) => `${flow.id}:${part}`;

const NODES: (SlideNode | PartNode)[] = FLOWS.flatMap((flow, index) => {
  const slide: SlideNode = {
    id: flow.id, type: "slide", position: { x: index * SLIDE_W, y: 0 }, width: SLIDE_W, height: SLIDE_H,
    data: { flow, index }, zIndex: 0,
  };
  const parts = (Object.keys(flow.cells) as PartId[]).flatMap((part): PartNode[] => {
    const cell = flow.cells[part];
    if (!cell) return [];
    const { x, y } = cellPosition(cell);
    return [{
      id: partNodeId(flow, part), type: "part", position: { x: index * SLIDE_W + x, y }, width: PART_W, height: PART_H,
      data: { part, sides: usedSides(flow, part) }, zIndex: 2,
    }];
  });
  return [slide, ...parts];
});

/** Arrows for every slide; the dashes move only on the slide you're looking at. */
function edgesFor(current: number): ArrowEdge[] {
  const marker = { type: MarkerType.ArrowClosed, color: "var(--accent)", width: 16, height: 16 };
  return FLOWS.flatMap((flow, index) =>
    flow.arrows.flatMap((arrow, i): ArrowEdge[] => {
      const cells = arrowCells(flow, arrow);
      if (!cells) return [];
      const [sourceHandle, targetHandle] = arrowSides(...cells);
      const both = arrow.both ?? false;
      return [{
        id: `${flow.id}:${i}`, type: "arrow", animated: index === current, zIndex: 1,
        source: partNodeId(flow, arrow.from), target: partNodeId(flow, arrow.to), sourceHandle, targetHandle,
        markerEnd: marker, ...(both ? { markerStart: marker } : {}),
        data: { label: arrow.label, step: flow.ordered ? i + 1 : null, both },
      }];
    }),
  );
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How the app works, drawn as a carousel: each flow is a slide on one wide canvas. */
export default function HowItWorksPage() {
  usePageTitle("How it works");
  return (
    <ReactFlowProvider>
      <Diagram />
    </ReactFlowProvider>
  );
}

function Diagram() {
  const { setViewport, getViewport } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(canvasRef) ?? { width: 0, height: 0 };
  const [slide, setSlide] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const edges = useMemo(() => edgesFor(slide), [slide]);

  /** Fit one slide between the top bar and the tray, with its neighbours peeking in where there's room. */
  const show = useCallback((index: number, duration: number) => {
    const zoom = Math.min((width - 16) / SLIDE_W, (height - 44) / SLIDE_H, 1.2);
    void setViewport(
      { zoom, x: width / 2 - (index + 0.5) * SLIDE_W * zoom, y: Math.max(28, (height - SLIDE_H * zoom) / 2 + 8) },
      { duration: reducedMotion() ? 0 : duration },
    );
  }, [width, height, setViewport]);

  const go = (index: number) => {
    setOpenId(null);
    setSlide(index);
    show(index, 420);
  };

  // First view, and again when the screen changes size or turns.
  useEffect(() => {
    if (width && height) show(slide, 0);
    // Moving to another slide is `go`'s job.
  }, [show]);

  /** Dragging the canvas moves the lit tab along with it. */
  const onMove = (event: MouseEvent | TouchEvent | null, { x, zoom }: Viewport) => {
    if (!event) return;
    const middle = Math.floor((width / 2 - x) / zoom / SLIDE_W);
    setSlide(Math.min(FLOWS.length - 1, Math.max(0, middle)));
  };

  const openPart = useMemo(() => ({
    openId,
    open: (id: string) => {
      setOpenId((current) => (current === id ? null : id));
      // Keep the tapped part above the menu that is about to cover the lower canvas.
      const node = NODES.find((n) => n.id === id);
      const { x, y, zoom } = getViewport();
      const bottom = node ? (node.position.y + PART_H) * zoom + y : 0;
      const limit = height - Math.min(0.34 * window.innerHeight, 300) - 16;
      if (bottom > limit) void setViewport({ x, y: y - (bottom - limit), zoom }, { duration: reducedMotion() ? 0 : 240 });
    },
  }), [openId, getViewport, setViewport, height]);

  const openNode = NODES.find((n): n is PartNode => n.id === openId && n.type === "part");

  return (
    <div className="editor hw">
      <header className="toolbar">
        <Link to="/" className="tb-btn" aria-label="Back to home" title="Home">
          <ChevronLeft size={24} aria-hidden />
        </Link>
        <div className="tb-title">
          <h1 className="tb-name">How this app works</h1>
        </div>
        <Link to="/docs/guide" className="tb-btn" aria-label="How to use it" title="How to use it">
          <BookOpen size={20} aria-hidden />
        </Link>
        <button className="tb-btn" onClick={() => go(slide)} aria-label="Fit this slide" title="Fit this slide">
          <Maximize size={20} aria-hidden />
        </button>
      </header>

      <div className="hw-canvas" ref={canvasRef}>
        <OpenPart value={openPart}>
          <ReactFlow
            nodes={NODES}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            connectionMode={ConnectionMode.Loose}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            zoomOnDoubleClick={false}
            minZoom={0.25}
            maxZoom={2.5}
            translateExtent={EXTENT}
            onMove={onMove}
            onPaneClick={() => setOpenId(null)}
          >
            <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} />
          </ReactFlow>
        </OpenPart>
      </div>

      <footer className="tray">
        {openNode && <PartDetails key={openNode.id} id={openNode.data.part} onClose={() => setOpenId(null)} />}
        <div className="tray-row">
          <button className="tb-btn" onClick={() => go(slide - 1)} disabled={slide === 0} aria-label="Previous slide" title="Previous slide">
            <ChevronLeft size={20} aria-hidden />
          </button>
          <button className="tb-btn" onClick={() => go(slide + 1)} disabled={slide === FLOWS.length - 1} aria-label="Next slide" title="Next slide">
            <ChevronRight size={20} aria-hidden />
          </button>
          <span className="tray-where" aria-live="polite">Slide {slide + 1} of {FLOWS.length}</span>
        </div>
        <nav className="dock" aria-label="Flows">
          {FLOWS.map((flow, i) => (
            <Tool key={flow.id} icon={TAB_ICONS[flow.id]} label={flow.tab} ariaLabel={flow.title} on={i === slide} onClick={() => go(i)} />
          ))}
        </nav>
      </footer>
    </div>
  );
}

/** What a part does and where its code is, in the same menu the editor uses. */
function PartDetails({ id, onClose }: { id: PartId; onClose: () => void }) {
  const part = PARTS[id];
  return (
    <DropUp title={part.name} onClose={onClose}>
      <div className="hw-details">
        <p className="hw-details-name">
          <strong>{part.name}</strong>
          <span className="hw-kind" data-kind={part.kind}>{KIND_NAMES[part.kind]}</span>
        </p>
        <p>{part.about}</p>
        <div className="tags">
          {part.files.map((f) => <code className="tag" key={f}>{f}</code>)}
        </div>
      </div>
    </DropUp>
  );
}
