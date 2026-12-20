import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useStore } from "zustand";
import type Konva from "konva";
import { EditorStage } from "../canvas/EditorStage";
import { MAX_SLIDES, MIN_SLIDES } from "../model/geometry";
import { PerfOverlay } from "../perf/PerfOverlay";
import { useEditorStore } from "../store/editorStore";
import { loadBundledTemplate } from "../templates";

const PERF_KEY = "perf-overlay";

export default function EditorPage() {
  const { templateId = "" } = useParams();
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const stageRef = useRef<Konva.Stage | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(areaRef);
  const [showPerf, setShowPerf] = useState(() => localStorage.getItem(PERF_KEY) === "1");

  const doc = useEditorStore((s) => s.doc);
  const loadDoc = useEditorStore((s) => s.loadDoc);
  const addSlide = useEditorStore((s) => s.addSlide);
  const removeLastSlide = useEditorStore((s) => s.removeLastSlide);
  const select = useEditorStore((s) => s.select);
  const canUndo = useStore(useEditorStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useEditorStore.temporal, (s) => s.futureStates.length > 0);
  const { undo, redo } = useEditorStore.temporal.getState();

  useEffect(() => {
    performance.mark("editor:open-start");
    try {
      const template = loadBundledTemplate(templateId);
      if (!template) {
        setError(`Template “${templateId}” not found.`);
        return;
      }
      loadDoc(template);
      setLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [templateId, loadDoc]);

  // Time from opening to the first painted frame (PLAN.md §7.7).
  useEffect(() => {
    if (!loaded || !size) return;
    const raf = requestAnimationFrame(() => {
      performance.measure("editor:open", "editor:open-start");
    });
    return () => cancelAnimationFrame(raf);
  }, [loaded, size]);

  // Keyboard shortcuts: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y, Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === "Escape") {
        select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, select]);

  const togglePerf = () => {
    setShowPerf((v) => {
      localStorage.setItem(PERF_KEY, v ? "0" : "1");
      return !v;
    });
  };

  const handleRemoveSlide = () => {
    const result = removeLastSlide();
    if (result.ok || result.reason === "min") return;
    const n = result.cutOff.length;
    const ok = window.confirm(
      `${n} element${n === 1 ? "" : "s"} reach into the last slide and will be cut off. Remove the slide anyway?`,
    );
    if (ok) removeLastSlide(true);
  };

  if (error) {
    return (
      <main className="editor-error">
        <p>{error}</p>
        <Link to="/">Back to home</Link>
      </main>
    );
  }

  return (
    <div className="editor">
      <header className="toolbar">
        <Link to="/" className="tb-btn" aria-label="Back to home">
          ←
        </Link>
        <span className="tb-title">{doc.name}</span>
        <div className="tb-group">
          <button className="tb-btn" onClick={() => undo()} disabled={!canUndo} aria-label="Undo" title="Undo">
            ↶
          </button>
          <button className="tb-btn" onClick={() => redo()} disabled={!canRedo} aria-label="Redo" title="Redo">
            ↷
          </button>
        </div>
        <div className="tb-group" aria-label="Slides">
          <button
            className="tb-btn"
            onClick={handleRemoveSlide}
            disabled={doc.slideCount <= MIN_SLIDES}
            aria-label="Remove last slide"
            title="Remove last slide"
          >
            −
          </button>
          <span className="tb-count">{doc.slideCount} slides</span>
          <button
            className="tb-btn"
            onClick={() => addSlide()}
            disabled={doc.slideCount >= MAX_SLIDES}
            aria-label="Add slide"
            title="Add slide"
          >
            +
          </button>
        </div>
        <button
          className={`tb-btn tb-small${showPerf ? " tb-on" : ""}`}
          onClick={togglePerf}
          aria-pressed={showPerf}
          title="Performance overlay"
        >
          FPS
        </button>
      </header>

      <div className="canvas-area" ref={areaRef}>
        {loaded && size && <EditorStage width={size.width} height={size.height} stageRef={stageRef} />}
        {showPerf && loaded && size && <PerfOverlay stageRef={stageRef} />}
      </div>
    </div>
  );
}

function useElementSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setSize((prev) =>
        prev && prev.width === Math.round(r.width) && prev.height === Math.round(r.height)
          ? prev
          : { width: Math.round(r.width), height: Math.round(r.height) },
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}
