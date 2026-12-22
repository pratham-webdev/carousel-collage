import { BookmarkPlus, Check, GalleryHorizontal, Gauge, Minus, Plus, SunMoon } from "lucide-react";
import { MAX_SLIDES, MIN_SLIDES } from "../model/geometry";
import { useEditorStore } from "../store/editorStore";
import { setTheme, useTheme } from "../ui/theme";
import { DropUp } from "./DropUp";

/** What belongs to the whole project rather than to one item: slides, light or dark, templates. */
export function ProjectMenu({ onClose, onSaveTemplate, showPerf, togglePerf }: {
  onClose: () => void; onSaveTemplate: () => void; showPerf: boolean; togglePerf: () => void;
}) {
  const slideCount = useEditorStore((s) => s.doc.slideCount);
  const addSlide = useEditorStore((s) => s.addSlide);
  const theme = useTheme();
  return (
    <DropUp title="Project menu" onClose={onClose}>
      <div className="more-menu">
        <div className="more-row" role="group" aria-label="Slides">
          <GalleryHorizontal size={20} aria-hidden />
          <span className="more-label">Slides</span>
          <button className="tb-btn" onClick={removeSlide} disabled={slideCount <= MIN_SLIDES} aria-label="Remove last slide">
            <Minus size={20} aria-hidden />
          </button>
          <span className="more-count">{slideCount}</span>
          <button className="tb-btn" onClick={() => addSlide()} disabled={slideCount >= MAX_SLIDES} aria-label="Add slide">
            <Plus size={20} aria-hidden />
          </button>
        </div>
        <div className="more-row">
          <SunMoon size={20} aria-hidden />
          <div className="seg seg-3" role="radiogroup" aria-label="Appearance">
            {(["system", "light", "dark"] as const).map((t) => (
              <button key={t} role="radio" aria-checked={theme === t} className={theme === t ? "on" : ""} onClick={() => setTheme(t)}>
                {{ system: "Auto", light: "Light", dark: "Dark" }[t]}
              </button>
            ))}
          </div>
        </div>
        <button
          className="more-item"
          onClick={() => {
            onClose();
            onSaveTemplate();
          }}
        >
          <BookmarkPlus size={20} aria-hidden />
          Save as template
        </button>
        <button className="more-item" aria-pressed={showPerf} onClick={togglePerf}>
          <Gauge size={20} aria-hidden />
          Performance overlay
          {showPerf && <Check size={18} className="more-check" aria-hidden />}
        </button>
      </div>
    </DropUp>
  );
}

function removeSlide() {
  const { removeLastSlide } = useEditorStore.getState();
  const result = removeLastSlide();
  if (result.ok || result.reason === "min") return;
  const n = result.cutOff.length;
  const ok = window.confirm(
    `${n} element${n === 1 ? " reaches" : "s reach"} into the last slide and will be cut off. Remove the slide anyway?`,
  );
  if (ok) removeLastSlide(true);
}
