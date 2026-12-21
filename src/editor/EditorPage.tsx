import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useStore } from "zustand";
import type Konva from "konva";
import { EditorStage } from "../canvas/EditorStage";
import { MAX_SLIDES, MIN_SLIDES } from "../model/geometry";
import { migrateProject } from "../model/migrate";
import { newFill } from "../model/photoFit";
import { ExportSheet } from "../export/ExportSheet";
import { PerfOverlay } from "../perf/PerfOverlay";
import { importPhoto } from "../photos/importPhoto";
import { getProject } from "../storage/projects";
import { emptyFrameIds, useEditorStore } from "../store/editorStore";
import { useAutosave, type SaveStatus } from "./useAutosave";

const PERF_KEY = "perf-overlay";

export default function EditorPage() {
  const { projectId = "" } = useParams();
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const stageRef = useRef<Konva.Stage | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pickTarget = useRef<string | null>(null);
  const size = useElementSize(areaRef);
  const [showPerf, setShowPerf] = useState(() => localStorage.getItem(PERF_KEY) === "1");
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);

  const doc = useEditorStore((s) => s.doc);
  const meta = useEditorStore((s) => s.meta);
  const fills = useEditorStore((s) => s.fills);
  const selectedId = useEditorStore((s) => s.selectedId);
  const loadProject = useEditorStore((s) => s.loadProject);
  const addSlide = useEditorStore((s) => s.addSlide);
  const removeLastSlide = useEditorStore((s) => s.removeLastSlide);
  const select = useEditorStore((s) => s.select);
  const commitFill = useEditorStore((s) => s.commitFill);
  const canUndo = useStore(useEditorStore.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useEditorStore.temporal, (s) => s.futureStates.length > 0);
  const { undo, redo } = useEditorStore.temporal.getState();
  const saveStatus = useAutosave(loaded);

  useEffect(() => {
    let cancelled = false;
    performance.mark("editor:open-start");
    setLoaded(false);
    getProject(projectId)
      .then((stored) => {
        if (cancelled) return;
        if (!stored) {
          setError("This project doesn't exist on this device.");
          return;
        }
        loadProject(migrateProject(stored));
        setLoaded(true);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [projectId, loadProject]);

  // Time from opening to the first painted frame (PLAN.md §7.7).
  useEffect(() => {
    if (!loaded || !size) return;
    const raf = requestAnimationFrame(() => {
      try {
        performance.measure("editor:open", "editor:open-start");
      } catch {
        // mark missing (e.g. hot reload)
      }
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

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  // ----- photos -----
  const openPicker = useCallback((frameId: string | null) => {
    pickTarget.current = frameId;
    fileRef.current?.click();
  }, []);

  const onFrameTap = useCallback(
    (frameId: string) => {
      if (useEditorStore.getState().fills[frameId]) select(frameId);
      else openPicker(frameId);
    },
    [select, openPicker],
  );

  const onFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (files.length === 0) return;

    // Target frame first, then the empty frames in order (auto-fill).
    const state = useEditorStore.getState();
    const target = pickTarget.current;
    const order = [
      ...(target ? [target] : []),
      ...emptyFrameIds(state).filter((id) => id !== target),
    ].slice(0, files.length);
    if (order.length === 0) {
      setNotice("Every frame already has a photo. Tap a photo, then Replace.");
      return;
    }
    if (files.length > order.length) {
      setNotice(`Only ${order.length} empty frame${order.length === 1 ? "" : "s"}: the extra photos were skipped.`);
    }

    setImporting({ done: 0, total: order.length });
    let failed = 0;
    // One at a time keeps peak memory low; each photo appears as soon as it's ready.
    for (let i = 0; i < order.length; i++) {
      try {
        const id = await importPhoto(files[i]);
        commitFill(order[i], newFill(id));
      } catch (err) {
        console.error(err);
        failed++;
      }
      setImporting({ done: i + 1, total: order.length });
    }
    setImporting(null);
    if (failed) setNotice(`${failed} photo${failed === 1 ? "" : "s"} couldn't be read.`);
    if (target && useEditorStore.getState().fills[target]) select(target);
  };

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

  const selectedFill = selectedId ? fills[selectedId] : undefined;
  const emptyCount = emptyFrameIds({ doc, fills }).length;

  return (
    <div className="editor">
      <header className="toolbar">
        <Link to="/" className="tb-btn" aria-label="Back to home">
          ←
        </Link>
        <div className="tb-title">
          <span className="tb-name">{meta.name}</span>
          <SaveBadge status={saveStatus} />
        </div>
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
        <button className="tb-btn tb-export" onClick={() => setShowExport(true)} disabled={!loaded}>
          Export
        </button>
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
        {loaded && size && (
          <EditorStage width={size.width} height={size.height} stageRef={stageRef} onFrameTap={onFrameTap} />
        )}
        {showPerf && loaded && size && <PerfOverlay stageRef={stageRef} />}
        {importing && (
          <div className="toast" role="status">
            Adding photos {importing.done}/{importing.total}…
          </div>
        )}
        {notice && !importing && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </div>

      <footer className="actionbar">
        {selectedId && selectedFill ? (
          <>
            <span className="ab-hint">Drag to move · pinch to zoom · double-tap to reset</span>
            <button className="ab-btn" onClick={() => openPicker(selectedId)}>
              Replace
            </button>
            <button className="ab-btn" onClick={() => commitFill(selectedId, newFill(selectedFill.blobId))}>
              Reset
            </button>
            <button
              className="ab-btn ab-danger"
              onClick={() => {
                commitFill(selectedId, null);
                select(null);
              }}
            >
              Remove
            </button>
          </>
        ) : (
          <>
            <span className="ab-hint">
              {emptyCount > 0
                ? `Tap a frame to add a photo · ${emptyCount} empty`
                : "Tap a photo to adjust it"}
            </span>
            <button className="ab-btn ab-primary" onClick={() => openPicker(null)} disabled={emptyCount === 0}>
              Add photos
            </button>
          </>
        )}
      </footer>

      {showExport && <ExportSheet onClose={() => setShowExport(false)} />}

      <input
        ref={fileRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={onFilesPicked}
        data-testid="photo-input"
      />
    </div>
  );
}

function SaveBadge({ status }: { status: SaveStatus }) {
  const text = { saved: "Saved", unsaved: "Editing", saving: "Saving…", error: "Not saved!" }[status];
  return <span className={`save-badge save-${status}`}>{text}</span>;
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
