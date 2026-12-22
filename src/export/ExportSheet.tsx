import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { downloadBlob, timeStamp } from "../lib/download";
import { useEditorStore } from "../store/editorStore";
import { allSlides, emptyFrameCount, exportSlides, exportWarnings, slideFileName, type ExportedSlide } from "./exportSlides";
import { slug } from "../lib/slug";
import { plural } from "../lib/plural";
import { tick } from "../ui/haptics";
import { SlideChooser } from "./SlideChooser";

type Props = { onClose: () => void };

type Phase =
  | { kind: "setup" }
  | { kind: "rendering"; done: number; total: number }
  | { kind: "ready"; slides: ExportedSlide[]; warnings: string[]; ms: number }
  | { kind: "error"; message: string };

/**
 * Export in two steps (PLAN.md §5.5): choose slides and Render, then Download or Share.
 * Web Share needs a fresh tap, so it can't run at the end of a long render.
 */
export function ExportSheet({ onClose }: Props) {
  const [scale, setScale] = useState<1 | 2>(2);
  const [phase, setPhase] = useState<Phase>({ kind: "setup" });
  const abort = useRef<AbortController | null>(null);
  const meta = useEditorStore((s) => s.meta);
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const [chosen, setChosen] = useState(() => allSlides(doc));
  const empty = emptyFrameCount(doc, fills, chosen);

  useEffect(() => () => abort.current?.abort(), []);

  // The browser's own modal: it keeps focus inside, closes on Esc or Back, and returns focus after.
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const rendering = phase.kind === "rendering";

  const files = useMemo(() => {
    if (phase.kind !== "ready") return [];
    const stamp = timeStamp();
    return phase.slides.map(
      (s) => new File([s.blob], slideFileName(meta.name, stamp, s.index, doc.slideCount), { type: "image/jpeg" }),
    );
  }, [phase, meta.name, doc.slideCount]);

  const canShareFiles = files.length > 0 && typeof navigator.canShare === "function" && navigator.canShare({ files });

  const render = async () => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    const start = performance.now();
    setPhase({ kind: "rendering", done: 0, total: chosen.length });
    try {
      const result = await exportSlides({
        doc,
        fills,
        slides: chosen,
        slideWidthPx: 1080 * scale,
        signal: ctrl.signal,
        onProgress: (done, total) => setPhase({ kind: "rendering", done, total }),
      });
      setPhase({ kind: "ready", slides: result.slides, warnings: exportWarnings(result), ms: Math.round(performance.now() - start) });
      tick(14);
    } catch (err) {
      if (ctrl.signal.aborted) setPhase({ kind: "setup" });
      else setPhase({ kind: "error", message: err instanceof Error ? err.message : String(err) });
    }
  };

  const downloadAll = async () => {
    if (phase.kind !== "ready") return;
    // Named again on each tap, so downloading the same export twice works too.
    const stamp = timeStamp();
    for (const [i, f] of files.entries()) {
      downloadBlob(f, slideFileName(meta.name, stamp, phase.slides[i].index, doc.slideCount));
      // A short gap so Chrome treats them as separate downloads.
      await new Promise((r) => setTimeout(r, 250));
    }
  };

  const downloadZip = async () => {
    const { zipFiles } = await import("./zipFiles");
    downloadBlob(await zipFiles(files), `${slug(meta.name)}-${timeStamp()}.zip`);
  };

  const share = async () => {
    try {
      await navigator.share({ files, title: meta.name });
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return;
      // Some share targets limit the file count: retry in batches of 10.
      if (files.length > 10) {
        window.alert("Sharing all slides at once failed. They'll be shared 10 at a time: tap Share again for each batch.");
        setBatch(0);
      } else {
        window.alert(`Sharing failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  const [batch, setBatch] = useState<number | null>(null);
  const shareBatch = async () => {
    if (batch === null) return;
    const part = files.slice(batch * 10, batch * 10 + 10);
    try {
      await navigator.share({ files: part, title: meta.name });
      setBatch((batch + 1) * 10 < files.length ? batch + 1 : null);
    } catch {
      // stay on this batch
    }
  };

  const totalMb = phase.kind === "ready" ? phase.slides.reduce((n, s) => n + s.blob.size, 0) / 1048576 : 0;

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="export-title"
      closedby={rendering ? "none" : "any"}
      onCancel={(e) => rendering && e.preventDefault()}
      onClose={onClose}
    >
      <div className="sheet-head">
        <h2 id="export-title">Export</h2>
        <button className="tb-btn" onClick={() => dialog.current?.close()} aria-label="Close" disabled={rendering}>
          <X size={22} aria-hidden />
        </button>
      </div>

      {phase.kind === "setup" && (
        <>
          {doc.slideCount > 1 && <SlideChooser chosen={chosen} onChange={setChosen} />}
          <div className="seg" role="radiogroup" aria-label="Width of each slide">
            {([2, 1] as const).map((s) => (
              <button key={s} role="radio" aria-checked={scale === s} className={scale === s ? "on" : ""} onClick={() => setScale(s)}>
                {1080 * s} px
              </button>
            ))}
          </div>
          <p className="muted small">2160 px stays sharper after Instagram's compression.</p>
          {empty > 0 && (
            <p className="warn small">
              {empty} frame{empty === 1 ? " is" : "s are"} still empty and will export as a plain box.
            </p>
          )}
          <button className="btn btn-primary wide" onClick={render} disabled={chosen.length === 0}>
            {renderLabel(chosen, doc.slideCount)}
          </button>
        </>
      )}

      {phase.kind === "rendering" && (
        <>
          <p>
            Rendering {Math.min(phase.done + 1, phase.total)} of {phase.total}…
          </p>
          <progress value={phase.done} max={phase.total} className="wide" />
          <button className="btn wide" onClick={() => abort.current?.abort()}>
            Cancel
          </button>
        </>
      )}

      {phase.kind === "ready" && (
        <>
          <p className="small">
            {plural(phase.slides.length, "slide")} {phase.slides.length === 1 ? "is" : "are"} ready
          </p>
          {phase.warnings.map((w) => (
            <p key={w} className="warn small" role="alert">{w}</p>
          ))}
          <div className="tags">
            <span className="tag">{totalMb.toFixed(1)} MB</span>
            <span className="tag">{(phase.ms / 1000).toFixed(1)} s</span>
          </div>
          <div className="export-strip">
            {files.slice(0, 20).map((f, i) => (
              <SlidePreview key={f.name} file={f} index={i} />
            ))}
          </div>
          {canShareFiles && (
            <button className="btn btn-primary wide" onClick={batch === null ? share : shareBatch}>
              {batch === null ? "Share…" : `Share ${batch * 10 + 1}–${Math.min(files.length, batch * 10 + 10)} of ${files.length}`}
            </button>
          )}
          <button className={`btn wide${canShareFiles ? "" : " btn-primary"}`} onClick={downloadAll}>
            {files.length === 1 ? "Download" : `Download all (${files.length} files)`}
          </button>
          <button className="btn wide" onClick={downloadZip}>
            Download as .zip
          </button>
          <p className="muted small">
            Downloads appear in Google Photos under Downloads. In Instagram, pick them in order: the files are
            numbered.
          </p>
        </>
      )}

      {phase.kind === "error" && (
        <>
          <p className="warn">Export failed: {phase.message}</p>
          <button className="btn wide" onClick={() => setPhase({ kind: "setup" })}>
            Try again
          </button>
        </>
      )}
    </dialog>
  );
}

/** Names the slide when only one of several is chosen. */
function renderLabel(chosen: number[], slideCount: number) {
  if (chosen.length === 0) return "Choose a slide";
  if (chosen.length === 1 && slideCount > 1) return `Render slide ${chosen[0] + 1}`;
  return `Render ${plural(chosen.length, "slide")}`;
}

function SlidePreview({ file, index }: { file: File; index: number }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  // --i staggers the fan-out animation in styles.css.
  return <img src={url} alt={file.name} style={{ "--i": index } as React.CSSProperties} />;
}
