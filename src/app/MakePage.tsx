import { usePageTitle } from "../ui/usePageTitle";
import { ChevronLeft, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BACKGROUNDS, cssBackground } from "../editor/ActionBar";
import { MAX_SLIDES, MIN_SLIDES } from "../model/geometry";
import type { Aspect, Background } from "../model/types";
import { requestPersistentStorage } from "../storage/db";
import { startDraft } from "../storage/drafts";
import { blankProject } from "../storage/projects";

const ASPECTS: { aspect: Aspect; label: string; note: string }[] = [
  { aspect: "4:5", label: "4:5", note: "Feed" },
  { aspect: "3:4", label: "3:4", note: "Grid" },
  { aspect: "1:1", label: "1:1", note: "Square" },
  { aspect: "9:16", label: "9:16", note: "Story" },
];

/** "Make your own": choose slides, shape and background, then start on an empty canvas. */
export default function MakePage() {
  usePageTitle("Make your own");
  const navigate = useNavigate();
  const [slides, setSlides] = useState(3);
  const [aspect, setAspect] = useState<Aspect>("4:5");
  const [background, setBackground] = useState<Background>(BACKGROUNDS[0].bg);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    const project = blankProject({ slideCount: slides, aspect, background });
    startDraft(project); // saved on its first change
    void requestPersistentStorage();
    navigate(`/p/${project.id}`, { replace: true });
  };

  const ratio = { "4:5": 4 / 5, "3:4": 3 / 4, "1:1": 1, "9:16": 9 / 16 }[aspect];

  return (
    <main className="home make">
      <header className="make-header">
        <Link to="/" className="tb-btn" aria-label="Back to home">
          <ChevronLeft size={24} aria-hidden />
        </Link>
        <h1>Make your own</h1>
      </header>

      <section>
        <h2>Slides</h2>
        <div className="stepper">
          <button className="btn" onClick={() => setSlides((n) => Math.max(MIN_SLIDES, n - 1))} aria-label="Fewer slides">
            <Minus size={20} aria-hidden />
          </button>
          <output aria-live="polite">{slides}</output>
          <button className="btn" onClick={() => setSlides((n) => Math.min(MAX_SLIDES, n + 1))} aria-label="More slides">
            <Plus size={20} aria-hidden />
          </button>
        </div>
      </section>

      <section>
        <h2>Shape</h2>
        <div className="seg seg-4" role="radiogroup" aria-label="Slide shape">
          {ASPECTS.map((a) => (
            <button key={a.aspect} role="radio" aria-checked={aspect === a.aspect} className={aspect === a.aspect ? "on" : ""} onClick={() => setAspect(a.aspect)}>
              {a.label} <small>{a.note}</small>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>Background</h2>
        <div className="bg-grid">
          {BACKGROUNDS.map((b) => (
            <button
              key={b.label}
              className={`bg-chip${JSON.stringify(b.bg) === JSON.stringify(background) ? " on" : ""}`}
              style={{ background: cssBackground(b.bg) }}
              onClick={() => setBackground(b.bg)}
            >
              <span>{b.label}</span>
            </button>
          ))}
          <label className={`bg-chip bg-custom${background.type === "solid" && !BACKGROUNDS.some((b) => b.bg.type === "solid" && b.bg.color === background.color) ? " on" : ""}`}>
            <span>Custom</span>
            <input
              type="color"
              value={background.type === "solid" ? background.color : "#000000"}
              onChange={(e) => setBackground({ type: "solid", color: e.target.value })}
            />
          </label>
        </div>
      </section>

      <section>
        <h2>Preview</h2>
        <div className="make-preview" aria-hidden="true">
          {Array.from({ length: Math.min(slides, 10) }, (_, i) => (
            <div key={i} style={{ aspectRatio: String(ratio), background: cssBackground(background) }} />
          ))}
          {slides > 10 && <span className="muted">+{slides - 10}</span>}
        </div>
      </section>

      <button className="btn btn-primary wide make-start" onClick={start} disabled={busy}>
        Start with {slides} empty slide{slides === 1 ? "" : "s"}
      </button>
    </main>
  );
}
