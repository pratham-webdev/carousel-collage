import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Share2, SlidersHorizontal, X } from "lucide-react";
import { ensureFonts, fontsIn } from "../fonts/loadFonts";
import { downloadBlob, timeStamp } from "../lib/download";
import { plural } from "../lib/plural";
import { slug } from "../lib/slug";
import { slideHeight, SLIDE_W } from "../model/geometry";
import { useEditorStore } from "../store/editorStore";
import { tick } from "../ui/haptics";
import { useCloseRequest } from "../ui/useCloseRequest";
import { findEdges, type EdgeIssue } from "./edgeCheck";
import { EdgeRow } from "./EdgeRow";
import { allSlides, emptyFrameCount, slideFileName } from "./exportSlides";
import { PostPreview } from "./PostPreview";
import { canSharePictures, SHARE_LIMIT, shareBatches, shareFailure, shareLabel, whenReady } from "./share";
import { SlideChooser } from "./SlideChooser";
import { textInk } from "./textInk";
import { useExportRender } from "./useExportRender";

const SCALE_KEY = "export-scale";

function readScale(): 1 | 2 {
  try {
    return localStorage.getItem(SCALE_KEY) === "1" ? 1 : 2;
  } catch {
    return 2;
  }
}

/** What was asked for before the slides were ready. */
type Wanted = "share" | "save" | "zip";

type Outcome =
  | { kind: "saved"; title: string; detail: string }
  | { kind: "shared"; title: string }
  | { kind: "shareNow" }
  | { kind: "failed" };

type Props = { onClose: () => void; onFix: (id: string) => void };

/**
 * Export (PLAN.md §5.5): the post as it will look, with Share and Save under it.
 * The slides are drawn as soon as this opens.
 */
export function ExportScreen({ onClose, onFix }: Props) {
  const meta = useEditorStore((s) => s.meta);
  const doc = useEditorStore((s) => s.doc);
  const fills = useEditorStore((s) => s.fills);
  const acceptEdge = useEditorStore((s) => s.acceptEdge);
  const [scale, setScale] = useState(readScale);
  const render = useExportRender(scale);
  const [index, setIndex] = useState(0);
  const [scope, setScope] = useState<"all" | "one" | "choose">("all");
  const [picked, setPicked] = useState(() => allSlides(doc));
  const [panel, setPanel] = useState<"choose" | "options" | null>(null);
  const [wanted, setWanted] = useState<Wanted | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [batch, setBatch] = useState(0);
  const sharing = useRef(false);
  const [canShare] = useState(canSharePictures);

  // The browser's own modal: it keeps focus inside, closes on Esc or Back, and returns focus after.
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  // Back and Escape close an open panel before the preview.
  useCloseRequest(panel !== null, () => setPanel(null));

  const all = allSlides(doc);
  const at = Math.min(index, doc.slideCount - 1);
  const chosen = scope === "all" ? all : scope === "one" ? [at] : picked.filter((i) => i < doc.slideCount);
  const batches = shareBatches(chosen);
  const part = batches[Math.min(batch, batches.length - 1)] ?? [];
  const many = chosen.length > SHARE_LIMIT;
  const ready = (list: number[]) => list.every((i) => render.slides[i]);
  const needed = wanted === "share" ? part : chosen;
  const none = chosen.length === 0 || !!render.error;
  const saveFirst = !canShare || many || outcome?.kind === "failed";

  const issues = useEdges();
  const issue = issues[0];
  const empty = emptyFrameCount(doc, fills, chosen);

  /** Forget what the last tap led to: something about the export has changed. */
  const reset = () => {
    setWanted(null);
    setOutcome(null);
    setBatch(0);
  };

  const files = (list: number[]) => {
    // Named again on each tap: Chrome on Android stops to ask about a repeated name.
    const stamp = timeStamp();
    return list.map((i) => new File([render.slides[i]], slideFileName(meta.name, stamp, i, doc.slideCount), { type: "image/jpeg" }));
  };

  const share = async () => {
    if (sharing.current) return;
    sharing.current = true;
    setOutcome(null);
    try {
      const data = { files: files(part), title: meta.name };
      if (!navigator.canShare(data)) throw new DOMException("Refused", "DataError");
      await navigator.share(data);
      const next = batch + 1 < batches.length;
      setBatch(next ? batch + 1 : 0);
      setOutcome({ kind: "shared", title: next ? `Shared ${part[0] + 1}–${part[part.length - 1] + 1}` : "Shared" });
    } catch (err) {
      const why = shareFailure(err);
      if (why !== "cancelled") setOutcome({ kind: why });
      if (why === "failed") console.warn("Sharing failed", err);
    } finally {
      sharing.current = false;
    }
  };

  const save = async (zip: boolean) => {
    const list = files(chosen);
    const what = chosen.length === 1 && doc.slideCount > 1 ? `Slide ${chosen[0] + 1}` : plural(chosen.length, "slide");
    if (zip) {
      const { zipFiles } = await import("./zipFiles");
      downloadBlob(await zipFiles(list), `${slug(meta.name)}-${timeStamp()}.zip`);
      setOutcome({ kind: "saved", title: `${what} saved as one .zip`, detail: "In Downloads" });
      return;
    }
    for (const f of list) {
      downloadBlob(f, f.name);
      // A short gap so Chrome treats them as separate downloads.
      await new Promise((r) => setTimeout(r, 250));
    }
    setOutcome({ kind: "saved", title: `${what} saved`, detail: list.length > 1 ? "In Downloads, numbered in order" : "In Downloads" });
  };

  const ask = (what: Wanted) => {
    setPanel(null);
    setOutcome(null);
    if (!ready(what === "share" ? part : chosen)) setWanted(what);
    else if (what === "share") void share();
    else void save(what === "zip");
  };

  // Something tapped early happens as soon as its slides are there.
  const due = wanted !== null && ready(needed);
  useEffect(() => {
    if (!due) return;
    setWanted(null);
    if (wanted !== "share") void save(wanted === "zip");
    else if (whenReady(navigator.userActivation?.isActive ?? false) === "share") void share();
    else {
      setOutcome({ kind: "shareNow" });
      tick(14);
    }
  }, [due]);

  // An edit under the preview (a photo still being added), or a failed render, ends what was asked.
  useEffect(reset, [doc, fills, render.error]);

  const chooseScope = (next: typeof scope) => {
    reset();
    setScope(next);
    setPanel(next === "choose" && panel !== "choose" ? "choose" : null);
  };

  const chooseScale = (next: 1 | 2) => {
    try {
      localStorage.setItem(SCALE_KEY, String(next));
    } catch {
      // Private mode or no storage: the size lasts while this is open.
    }
    reset();
    setScale(next);
  };

  const close = () => dialog.current?.close();
  const done = needed.filter((i) => render.slides[i]).length;
  const preparing = (
    <span role="status">
      Preparing {done}/{needed.length}
    </span>
  );

  const note = (text: React.ReactNode, warn = false) => (
    <div className="xp-row xp-note">
      <p className={warn ? "warn" : "muted"} role="status">{text}</p>
    </div>
  );

  // The one row above the scope choice: the most pressing thing to say.
  const status = () => {
    if (render.error) {
      return (
        <div className="xp-row xp-note">
          <p className="warn" role="alert">Export failed: {render.error}</p>
          <button className="link-btn" onClick={() => { reset(); render.retry(); }}>Try again</button>
        </div>
      );
    }
    if (outcome?.kind === "saved" || outcome?.kind === "shared") {
      return (
        <div className="xp-row xp-note">
          <span className="xp-done-icon">
            <Check size={22} aria-hidden />
          </span>
          <p role="status">
            {outcome.title}
            {outcome.kind === "saved" && <small>{outcome.detail}</small>}
          </p>
          <button className="link-btn" onClick={close}>Back to editing</button>
        </div>
      );
    }
    if (outcome?.kind === "shareNow") return note("Slides are ready. Chrome needs one more tap to share.");
    if (outcome?.kind === "failed") return note("Sharing failed. Save instead.", true);
    if (panel) return null; // the panel has the room
    if (issue) {
      return (
        <EdgeRow
          issue={issue}
          more={issues.length}
          doc={doc}
          slides={render.slides}
          onFix={() => {
            close();
            onFix(issue.id);
          }}
          onAccept={() => acceptEdge(issue.key)}
        />
      );
    }
    if (render.warnings.length > 0) return note(render.warnings.join(" "), true);
    if (empty > 0) return note(`${plural(empty, "frame")} ${empty === 1 ? "is" : "are"} still empty and will export as a plain box.`, true);
    if (canShare && many) {
      return note(`Android shares ${SHARE_LIMIT} pictures at a time. For one post of ${chosen.length}, Save and pick them in Instagram.`);
    }
    return null;
  };

  const shareText = outcome?.kind === "shareNow" ? "Share now" : shareLabel(batches, Math.min(batch, batches.length - 1));
  const saving = wanted === "save" || wanted === "zip";
  const saveButton = (
    <button
      className={`btn xp-main${saveFirst ? " btn-primary" : ""}${saving ? " xp-busy" : ""}`}
      style={saving ? ({ "--p": done / needed.length } as React.CSSProperties) : undefined}
      onClick={() => ask("save")}
      disabled={none || saving}
    >
      {saving ? preparing : <><Download size={20} aria-hidden />{many ? `Save ${chosen.length}` : "Save"}</>}
    </button>
  );
  const shareButton = canShare && (
    <button
      className={`btn xp-main${saveFirst ? "" : " btn-primary"}${wanted === "share" ? " xp-busy" : ""}`}
      style={wanted === "share" ? ({ "--p": done / needed.length } as React.CSSProperties) : undefined}
      onClick={() => ask("share")}
      disabled={none || wanted === "share"}
    >
      {wanted === "share" ? preparing : <><Share2 size={20} aria-hidden />{shareText}</>}
    </button>
  );

  return (
    <dialog ref={dialog} className="xp" aria-label="Export" closedby="closerequest" onClose={onClose}>
      <PostPreview
        slides={render.slides}
        count={doc.slideCount}
        ratio={SLIDE_W / slideHeight(doc.aspect)}
        index={at}
        onIndex={(i) => {
          if (i === at) return;
          // With "Slide n" chosen, another slide is another export.
          if (scope === "one") reset();
          setIndex(i);
        }}
      />
      <div className="xp-bar">
        {panel === "options" && (
          <div className="xp-row xp-panel" id="xp-options">
            <div className="seg" role="radiogroup" aria-label="Width of each slide">
              {([2, 1] as const).map((s) => (
                <button key={s} role="radio" aria-checked={scale === s} className={scale === s ? "on" : ""} onClick={() => chooseScale(s)}>
                  {1080 * s} px
                  <small>{s === 2 ? "Sharper after upload" : "Smaller files"}</small>
                </button>
              ))}
            </div>
            <button className="btn btn-icon wide xp-plain" onClick={() => ask("zip")} disabled={none || saving}>
              <Download size={20} aria-hidden />
              Save as one .zip
            </button>
          </div>
        )}
        {panel === "choose" && (
          <div className="xp-row xp-panel">
            <SlideChooser chosen={chosen} onChange={(slides) => { reset(); setPicked(slides); }} />
          </div>
        )}
        {status()}
        {doc.slideCount > 1 && (
          <div className="xp-row">
            <div className="seg seg-3" role="group" aria-label="Which slides">
              <button className={scope === "all" ? "on" : ""} aria-pressed={scope === "all"} onClick={() => chooseScope("all")}>
                All {doc.slideCount}
              </button>
              <button className={scope === "one" ? "on" : ""} aria-pressed={scope === "one"} onClick={() => chooseScope("one")}>
                Slide {at + 1}
              </button>
              <button className={scope === "choose" ? "on" : ""} aria-pressed={scope === "choose"} aria-expanded={panel === "choose"} onClick={() => chooseScope("choose")}>
                {scope === "choose" ? `${chosen.length} chosen` : "Choose…"}
              </button>
            </div>
          </div>
        )}
        <div className="xp-row">
          <button className="btn xp-sq" onClick={close} aria-label="Close">
            <X size={22} aria-hidden />
          </button>
          <button
            className={`btn xp-sq${panel === "options" ? " tb-on" : ""}`}
            onClick={() => setPanel(panel === "options" ? null : "options")}
            aria-label="Options"
            aria-expanded={panel === "options"}
          >
            <SlidersHorizontal size={22} aria-hidden />
          </button>
          {saveButton}
          {shareButton}
        </div>
      </div>
    </dialog>
  );
}

/** The edge warnings not yet answered, once the fonts they are measured with are in. */
function useEdges(): EdgeIssue[] {
  const doc = useEditorStore((s) => s.doc);
  const okEdges = useEditorStore((s) => s.meta.okEdges);
  const [fontsFor, setFontsFor] = useState<typeof doc | null>(null);
  useEffect(() => {
    let left = false;
    void ensureFonts(fontsIn(doc)).then(() => !left && setFontsFor(doc));
    return () => {
      left = true;
    };
  }, [doc]);
  const found = useMemo(() => (fontsFor === doc ? findEdges(doc, textInk) : []), [doc, fontsFor]);
  return found.filter((i) => !okEdges?.includes(i.key));
}
