import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  BookmarkPlus, Check, ChevronLeft, Ellipsis, GalleryHorizontal, Gauge, Minus, Plus, Share, SunMoon,
} from "lucide-react";
import type Konva from "konva";
import { EditorStage } from "../canvas/EditorStage";
import { TextEditOverlay } from "./TextEditOverlay";
import { MAX_SLIDES, MIN_SLIDES } from "../model/geometry";
import { migrateProject } from "../model/migrate";
import { canvasSize } from "../model/geometry";
import { newFill } from "../model/photoFit";
import { ExportSheet } from "../export/ExportSheet";
import { PerfOverlay } from "../perf/PerfOverlay";
import { importPhoto } from "../photos/importPhoto";
import { getProject } from "../storage/projects";
import { emptyFrameIds, useEditorStore } from "../store/editorStore";
import { ActionBar } from "./ActionBar";
import { layoutNewPhotos } from "./freeformLayout";
import { useAutosave, type SaveStatus } from "./useAutosave";
import { setTheme, useTheme } from "../ui/theme";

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
  const toolbarRef = useRef<HTMLElement>(null);
  const insets = useChromeInsets(toolbarRef, size);
  const [showPerf, setShowPerf] = useState(() => localStorage.getItem(PERF_KEY) === "1");
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const doc = useEditorStore((s) => s.doc);
  const meta = useEditorStore((s) => s.meta);
  const loadProject = useEditorStore((s) => s.loadProject);
  const addSlide = useEditorStore((s) => s.addSlide);
  const removeLastSlide = useEditorStore((s) => s.removeLastSlide);
  const select = useEditorStore((s) => s.select);
  const commitFill = useEditorStore((s) => s.commitFill);
  const addElements = useEditorStore((s) => s.addElements);
  const { undo, redo } = useEditorStore.temporal.getState();
  const theme = useTheme();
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
      // Text fields keep their own undo, Escape and Backspace.
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === "Escape") {
        const st = useEditorStore.getState();
        if (st.cropId) st.setCropId(null);
        else select(null);
      } else if ((e.key === "Delete" || e.key === "Backspace")) {
        const st = useEditorStore.getState();
        if (st.meta.mode === "freeform" && st.selectedId) {
          e.preventDefault();
          st.removeElement(st.selectedId);
        }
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

    const state = useEditorStore.getState();
    if (state.meta.mode === "freeform") {
      await importFreeform(files);
      return;
    }

    // Target frame first, then the empty frames in order (auto-fill).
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
        const photo = await importPhoto(files[i]);
        commitFill(order[i], newFill(photo.id));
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

  /** Freeform: each photo lands on the next slide as soon as it's ready. */
  const importFreeform = async (files: File[]) => {
    setImporting({ done: 0, total: files.length });
    let failed = 0;
    for (let i = 0; i < files.length; i++) {
      try {
        const photo = await importPhoto(files[i]);
        const doc = useEditorStore.getState().doc;
        addElements(layoutNewPhotos(doc, [{ blobId: photo.id, width: photo.width, height: photo.height }]));
      } catch (err) {
        console.error(err);
        failed++;
      }
      setImporting({ done: i + 1, total: files.length });
    }
    setImporting(null);
    if (failed) setNotice(`${failed} photo${failed === 1 ? "" : "s"} couldn't be read.`);
  };

  const visibleCentre = useCallback(() => {
    const stage = stageRef.current;
    const { doc: d } = useEditorStore.getState();
    const { width: cw, height: ch } = canvasSize(d);
    if (!stage || !size) return { x: cw / 2, y: ch / 2 };
    const x = (size.width / 2 - stage.x()) / stage.scaleX();
    return { x: Math.min(cw - 100, Math.max(100, x)), y: ch / 2 };
  }, [size]);

  const onSaveTemplate = async () => {
    setShowMore(false);
    const st = useEditorStore.getState();
    const name = window.prompt("Name the template", st.meta.name);
    if (name === null) return;
    // Photos become empty frames; nothing personal is kept (PLAN.md §9 M6).
    const { saveUserTemplate, templateFromDoc } = await import("../storage/templates");
    await saveUserTemplate(templateFromDoc(st.doc, name));
    setNotice("Saved to Templates.");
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


  return (
    <div className="editor">
      <header className="toolbar" ref={toolbarRef}>
        <Link to="/" className="tb-btn" aria-label="Back to home" title="Home">
          <ChevronLeft size={24} aria-hidden />
        </Link>
        <div className="tb-title">
          <span className="tb-name">{meta.name}</span>
          <SaveBadge status={saveStatus} />
        </div>
        <button
          className={`tb-btn${showMore ? " tb-on" : ""}`}
          onClick={() => setShowMore((v) => !v)}
          aria-label="Project menu"
          aria-expanded={showMore}
          title="Project menu"
        >
          <Ellipsis size={22} aria-hidden />
        </button>
        <button className="tb-btn tb-export" onClick={() => setShowExport(true)} disabled={!loaded}>
          <Share size={18} aria-hidden />
          <span>Export</span>
        </button>
        {showMore && (
          <>
            <div className="more-backdrop" onClick={() => setShowMore(false)} />
            <div className="more-menu" role="menu">
              <div className="more-row" aria-label="Slides">
                <GalleryHorizontal size={20} aria-hidden />
                <span className="more-label">Slides</span>
                <button
                  className="tb-btn"
                  onClick={handleRemoveSlide}
                  disabled={doc.slideCount <= MIN_SLIDES}
                  aria-label="Remove last slide"
                >
                  <Minus size={20} aria-hidden />
                </button>
                <span className="more-count">{doc.slideCount}</span>
                <button className="tb-btn" onClick={() => addSlide()} disabled={doc.slideCount >= MAX_SLIDES} aria-label="Add slide">
                  <Plus size={20} aria-hidden />
                </button>
              </div>
              <div className="more-row" aria-label="Appearance">
                <SunMoon size={20} aria-hidden />
                <div className="seg seg-3" role="radiogroup" aria-label="Appearance">
                  {(["system", "light", "dark"] as const).map((t) => (
                    <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? "on" : ""} onClick={() => setTheme(t)}>
                      {{ system: "Auto", light: "Light", dark: "Dark" }[t]}
                    </button>
                  ))}
                </div>
              </div>
              <button className="more-item" role="menuitem" onClick={onSaveTemplate}>
                <BookmarkPlus size={20} aria-hidden />
                Save as template
              </button>
              <button className="more-item" role="menuitemcheckbox" aria-checked={showPerf} onClick={togglePerf}>
                <Gauge size={20} aria-hidden />
                Performance overlay
                {showPerf && <Check size={18} className="more-check" aria-hidden />}
              </button>
            </div>
          </>
        )}
      </header>

      <div className="canvas-area" ref={areaRef}>
        {loaded && size && (
          <EditorStage
            width={size.width}
            height={size.height}
            insetTop={insets.top}
            insetBottom={insets.bottom}
            stageRef={stageRef}
            onFrameTap={onFrameTap}
          />
        )}
        {loaded && size && <TextEditOverlay stageRef={stageRef} />}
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

      <ActionBar openPicker={openPicker} visibleCentre={visibleCentre} />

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

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

function SaveBadge({ status }: { status: SaveStatus }) {
  const text = { saved: "Saved", unsaved: "Editing", saving: "Saving…", error: "Not saved!" }[status];
  return <span className={`save-badge save-${status}`}>{text}</span>;
}

/**
 * Screen space covered by the top bar and the tray (bottom), so the canvas fits
 * between them. Open menus aren't counted: the view keeps the selection above
 * them instead of refitting. The tray is re-created when the selection changes,
 * so it is found again on every resize of the editor.
 */
function useChromeInsets(toolbarRef: React.RefObject<HTMLElement | null>, size: { width: number; height: number } | null) {
  const [insets, setInsets] = useState({ top: 68, bottom: 132 });
  useLayoutEffect(() => {
    const bar = toolbarRef.current;
    const editor = bar?.parentElement;
    if (!bar || !editor) return;
    const box = editor.getBoundingClientRect();
    const dock = editor.querySelector<HTMLElement>(".actionbar");
    const top = Math.round(bar.getBoundingClientRect().bottom - box.top + 4);
    const tray = dock?.querySelector<HTMLElement>(".tray-row") ?? dock;
    const bottom = tray ? Math.round(box.bottom - tray.getBoundingClientRect().top + 8) : 132;
    setInsets((prev) => (prev.top === top && prev.bottom === Math.min(bottom, 180) ? prev : { top, bottom: Math.min(bottom, 180) }));
  }, [toolbarRef, size]);
  return insets;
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
