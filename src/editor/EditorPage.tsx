import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import type Konva from "konva";
import { EditorStage, type StageApi } from "../canvas/EditorStage";
import { viewCentre } from "../canvas/viewport";
import { TextEditOverlay } from "./TextEditOverlay";
import { canvasSize } from "../model/geometry";
import { forgetSlides } from "../export/keptSlides";
import { PerfOverlay } from "../perf/PerfOverlay";
import { importPhoto } from "../photos/importPhoto";
import { holdPhotos } from "../storage/photoLock";
import { emptyFrameIds, fillOrder, isFree } from "../model/shapes";
import { useEditorStore } from "../store/editorStore";
import { ActionBar } from "./ActionBar";
import { redo, undo } from "./liveEdit";
import { takeStyle } from "./takeStyle";
import { SettingsMenu } from "./SettingsMenu";
import { SlidesMenu } from "./SlidesMenu";
import { openProject, placePhoto, type Chooser, type PhotoBatch } from "./openProject";
import { loadTemplateText } from "./templateText";
import { useAutosave, type SaveStatus } from "./useAutosave";
import { hasCloseRequest } from "../ui/useCloseRequest";
import { RenameSheet } from "../ui/RenameSheet";
import { usePageTitle } from "../ui/usePageTitle";
import { useElementSize } from "../ui/useElementSize";

const PERF_KEY = "perf-overlay";
const ExportScreen = lazy(() => import("../export/ExportScreen").then((m) => ({ default: m.ExportScreen })));
const SaveTemplateSheet = lazy(() => import("./SaveTemplateSheet").then((m) => ({ default: m.SaveTemplateSheet })));

export default function EditorPage() {
  const { projectId = "" } = useParams();
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const stageRef = useRef<Konva.Stage | null>(null);
  const stageApi = useRef<StageApi | null>(null);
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
  const [renaming, setRenaming] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const rename = useEditorStore((s) => s.rename);

  const meta = useEditorStore((s) => s.meta);
  const select = useEditorStore((s) => s.select);
  const saveStatus = useAutosave(loaded);
  usePageTitle(loaded ? meta.name : undefined);

  useEffect(() => {
    const leaving = new AbortController();
    const photos = holdPhotos(); // undo may bring back photos the saved project no longer uses
    performance.mark("editor:open-start");
    setLoaded(false);
    photos.ready
      .then(() => openProject(projectId, leaving.signal))
      .then((found) => {
        if (leaving.signal.aborted) return;
        if (found) {
          setLoaded(true);
          void loadTemplateText();
        } else setError("This project doesn't exist on this device.");
      })
      .catch((e) => !leaving.signal.aborted && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      leaving.abort();
      photos.release();
    };
  }, [projectId]);

  // Finished export slides are only worth their memory while this editor is open.
  useEffect(() => forgetSlides, [projectId]);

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
      if (isTyping(e.target) || document.querySelector("dialog[open]")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === "Escape") {
        if (!hasCloseRequest()) select(null); // otherwise it closes the open menu
      } else if ((e.key === "Delete" || e.key === "Backspace")) {
        const st = useEditorStore.getState();
        if (st.picked.length) {
          e.preventDefault();
          st.removeElements(st.picked);
          return;
        }
        const el = st.doc.elements.find((x) => x.id === st.selectedId);
        if (el && isFree(el, st.meta.mode)) {
          e.preventDefault();
          st.removeElement(el.id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);

  useEffect(() => {
    if (!notice || importing) return; // hidden behind the progress until the import is done
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice, importing]);

  // Said as a template opens, before its frames are filled one by one.
  useEffect(() => {
    const s = useEditorStore.getState();
    const empty = loaded && s.meta.mode === "template" && !s.selectedId ? emptyFrameIds(s).length : 0;
    if (empty > 1) setNotice(`You can pick all ${empty} photos at once.`);
  }, [loaded, meta.id]);

  // ----- photos -----
  /** `target` is the frame, shape or added photo the picture is for; null for "Photos". */
  const openPicker = useCallback((target: string | null) => {
    pickTarget.current = target;
    const input = fileRef.current;
    if (!input) return;
    // One picture for a text, in place of another, or when nothing else is empty.
    const { doc, fills, meta } = useEditorStore.getState();
    input.multiple = !target || emptyFrameIds({ doc, fills }).includes(target) || fillOrder(doc, fills, target, meta.mode).length > 1;
    input.click();
  }, []);

  const onFrameTap = useCallback(
    (frameId: string) => {
      const { swapId, fills, swapPhotos, doc, picked, selectedId, copying, tapItem } = useEditorStore.getState();
      const el = doc.elements.find((x) => x.id === frameId);
      const entered = !el?.group || doc.elements.some((x) => x.id === selectedId && x.group === el.group);
      if (copying) void takeStyle(frameId);
      else if (!swapId && (picked.length || !entered)) tapItem(frameId);
      else if (swapId && fills[swapId]) {
        if (frameId !== swapId && el?.kind === "photoFrame") swapPhotos(swapId, frameId);
        select(frameId); // the photo stays selected in its new place
      } else if (fills[frameId]) select(frameId);
      else {
        // An empty frame you added is selected too, so it can be moved.
        if (el?.added) select(frameId);
        openPicker(frameId);
      }
    },
    [select, openPicker],
  );

  /** What a photo is on its way to, which other photos being added leave alone. */
  const awaited = useRef(new Set<string>());
  /** All the imports under way, together. */
  const counts = useRef({ running: 0, done: 0, total: 0 });

  /** Said once each time a project is open, not for every piece of text. */
  const told = useRef("");
  const onOwnCopy = useCallback(() => {
    const { id } = useEditorStore.getState().meta;
    if (told.current === id) return;
    told.current = id;
    setNotice("Now your own copy. The template stays as it was.");
  }, []);
  // Moving or lining up a template's own words makes them yours.
  useEffect(
    () =>
      useEditorStore.subscribe((s, was) => {
        if (s.doc === was.doc || s.meta.id !== was.meta.id || s.meta.mode !== "template") return;
        const own = new Set(was.doc.elements.filter((e) => !e.added).map((e) => e.id));
        if (s.doc.elements.some((e) => e.added && own.has(e.id))) onOwnCopy();
      }),
    [onOwnCopy],
  );

  const onFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (files.length === 0) return;
    setNotice(null);

    const state = useEditorStore.getState();
    const template = state.meta.mode === "template";
    const target = pickTarget.current;
    const empty = emptyFrameIds(state);
    // The one tapped, then what else is empty from there on. "Photos" fills a template's frames.
    const order = target ? fillOrder(state.doc, state.fills, target, state.meta.mode) : template ? empty : [];
    // Extras go on top: in a template on the slide on screen, else one per slide from it.
    const first = state.viewSlide;
    let extras = 0;
    const used = new Set<string>();
    // What you picked a photo for waits for it, whatever else is being added.
    if (target) awaited.current.add(target);
    const placed = await importPhotos(target && order.length === 1 && !empty.includes(target) ? files.slice(0, 1) : files, ({ doc, fills }) => {
      if (target && !used.has(target)) {
        used.add(target);
        awaited.current.delete(target);
        return { frameId: target };
      }
      const open = (id: string) => !used.has(id) && !awaited.current.has(id) && !fills[id] && doc.elements.some((el) => el.id === id && !el.locked);
      const next = order.find(open);
      if (!next) return { slide: template ? first : (first + extras++) % doc.slideCount };
      used.add(next);
      return { frameId: next };
    });
    if (target) awaited.current.delete(target);
    const now = useEditorStore.getState();
    if (now.meta.id !== state.meta.id) return;
    // A single photo is selected. After several nothing is, as they spread out and a swipe should move along the slides.
    if (files.length > 1) return select(null);
    const el = now.doc.elements.find((x) => x.id === placed[0]);
    // One that filled a template's frame from "Photos" isn't, for the same reason.
    if (!el || (!target && el.kind === "photoFrame")) return;
    select(el.id);
    if (!target) requestAnimationFrame(() => stageApi.current?.reveal(el.id));
  };

  /**
   * Import photos into the project that is open now, even if it is closed
   * before they are done. `choose` says where each goes once it can be read.
   * Returns the elements that show them.
   */
  const importPhotos = async (files: File[], choose: Chooser): Promise<string[]> => {
    const id = useEditorStore.getState().meta.id;
    const hold = holdPhotos();
    const batch: PhotoBatch = {};
    const placed: string[] = [];
    // Picked while others are still being added: one count for all of them.
    const count = (done: number, total: number) => {
      const c = counts.current;
      c.done += done;
      c.total += total;
      setImporting({ done: c.done, total: c.total });
    };
    counts.current.running++;
    count(0, files.length);
    let failed = 0;
    try {
      await hold.ready;
      // One at a time keeps peak memory low; each photo appears as soon as it's ready.
      for (const file of files) {
        try {
          const shown = await placePhoto(id, await importPhoto(file), choose, batch);
          count(1, 0);
          if (shown) placed.push(shown);
        } catch (err) {
          console.error(err);
          failed++; // the next photo takes its place
          count(0, -1);
        }
      }
    } finally {
      hold.release();
      if (--counts.current.running === 0) {
        counts.current = { running: 0, done: 0, total: 0 };
        setImporting(null);
      }
    }
    if (failed > 0) setNotice(`${failed} photo${failed === 1 ? "" : "s"} couldn't be read.`);
    return placed;
  };

  const visibleCentre = useCallback(() => {
    const stage = stageRef.current;
    const { doc: d, viewZoom } = useEditorStore.getState();
    const { width: cw, height: ch } = canvasSize(d);
    if (!stage || !size) return { x: cw / 2, y: ch / 2 };
    const c = viewCentre(
      { x: stage.x(), y: stage.y(), scale: stage.scaleX() },
      { ...size, insetTop: insets.top, insetBottom: insets.bottom },
    );
    return {
      x: Math.min(cw - 100, Math.max(100, c.x)),
      y: viewZoom > 1 ? Math.min(ch - 100, Math.max(100, c.y)) : ch / 2,
    };
  }, [size, insets]);
  const onZoom = useCallback(() => stageApi.current?.toggleZoom(), []);
  const showSlide = useCallback((slide: number) => stageApi.current?.showSlide(slide), []);
  // The next frame, so the canvas has drawn the new selection.
  const showAbove = useCallback((id: string, cover: number) => {
    requestAnimationFrame(() => stageApi.current?.showAbove(id, cover));
  }, []);

  /** From an edge warning: show the item in the editor, and say again what is wrong. */
  const onFix = (id: string, reminder: string) => {
    setNotice(reminder);
    select(id);
    requestAnimationFrame(() => requestAnimationFrame(() => stageApi.current?.reveal(id)));
  };

  const togglePerf = () => {
    setShowPerf((v) => {
      localStorage.setItem(PERF_KEY, v ? "0" : "1");
      return !v;
    });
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
        <button className="tb-title" onClick={() => setRenaming(true)} disabled={!loaded} title="Rename">
          <span className="tb-name">{meta.name}</span>
          <SaveBadge status={saveStatus} />
        </button>
      </header>

      <div className="canvas-area" ref={areaRef}>
        {loaded && size && (
          <EditorStage
            width={size.width}
            height={size.height}
            insetTop={insets.top}
            insetBottom={insets.bottom}
            projectBar={insets.projectBar}
            stageRef={stageRef}
            apiRef={stageApi}
            onFrameTap={onFrameTap}
            onTakeStyle={takeStyle}
          />
        )}
        {loaded && size && <TextEditOverlay stageRef={stageRef} apiRef={stageApi} />}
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

      <ActionBar
        openPicker={openPicker}
        visibleCentre={visibleCentre}
        onZoom={onZoom}
        onShow={showAbove}
        onNotice={setNotice}
        onExport={loaded ? () => setShowExport(true) : null}
        slidesMenu={(close) => <SlidesMenu onClose={close} showSlide={showSlide} />}
        settingsMenu={(close) => (
          <SettingsMenu onClose={close} onSaveTemplate={() => setSavingTemplate(true)} showPerf={showPerf} togglePerf={togglePerf} />
        )}
      />

      {renaming && <RenameSheet name={meta.name} onSave={rename} onClose={() => setRenaming(false)} />}
      {savingTemplate && (
        <Suspense fallback={null}>
          <SaveTemplateSheet onClose={() => setSavingTemplate(false)} onSaved={() => setNotice("Saved to Templates.")} />
        </Suspense>
      )}
      {showExport && (
        <Suspense fallback={null}>
          <ExportScreen onClose={() => setShowExport(false)} onFix={onFix} />
        </Suspense>
      )}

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
 * so it is found again on every resize of the editor. While typing, the bottom
 * bar makes room for the phone keyboard; the canvas keeps the place it had.
 */
function useChromeInsets(toolbarRef: React.RefObject<HTMLElement | null>, size: { width: number; height: number } | null) {
  const [insets, setInsets] = useState({ top: 68, bottom: 166, projectBar: 58 });
  useLayoutEffect(() => {
    const bar = toolbarRef.current;
    const editor = bar?.parentElement;
    if (!bar || !editor) return;
    const box = editor.getBoundingClientRect();
    const top = Math.round(bar.getBoundingClientRect().bottom - box.top + 4);
    const row = editor.querySelector<HTMLElement>(".actionbar .tray-row");
    const projectBar = editor.querySelector<HTMLElement>(".project-bar")?.offsetHeight ?? 0;
    setInsets((prev) => {
      const bottom = row && projectBar ? Math.min(240, Math.round(box.bottom - row.getBoundingClientRect().top + 8)) : prev.bottom;
      const next = { top, bottom, projectBar: projectBar || prev.projectBar };
      return prev.top === top && prev.bottom === bottom && prev.projectBar === next.projectBar ? prev : next;
    });
  }, [toolbarRef, size]);
  return insets;
}
