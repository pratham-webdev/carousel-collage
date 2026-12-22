import { usePageTitle } from "../ui/usePageTitle";
import { ChevronLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { slideHeight, SLIDE_W } from "../model/geometry";
import type { Aspect } from "../model/types";
import { forgetTemplateThumbnail, templateThumbnail } from "../render/templateThumb";
import { deleteUserTemplate, listAllTemplates, type TemplateEntry } from "../storage/templates";

const COUNTS = ["Any", "1", "2", "3", "4", "5+"] as const;
const ASPECTS: ("Any" | Aspect)[] = ["Any", "4:5", "3:4", "1:1", "9:16"];
const PREVIEW_H = 200;

/** Template picker (PLAN.md §5.2): filter by slide count, aspect and tag. */
export default function TemplatesPage() {
  usePageTitle("Templates");
  const [entries, setEntries] = useState<TemplateEntry[] | null>(null);
  const [damaged, setDamaged] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [count, setCount] = useState<(typeof COUNTS)[number]>("Any");
  const [aspect, setAspect] = useState<"Any" | Aspect>("Any");
  const [query, setQuery] = useState("");

  const refresh = () => {
    listAllTemplates().then(
      (list) => {
        setEntries(list.entries);
        setDamaged(list.damaged);
        setFailed(false);
      },
      (err: unknown) => {
        console.error("Couldn't list templates", err);
        setFailed(true);
      },
    );
  };
  useEffect(refresh, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (entries ?? []).filter(({ template: t }) => {
      if (count !== "Any" && (count === "5+" ? t.slideCount < 5 : t.slideCount !== Number(count))) return false;
      if (aspect !== "Any" && t.aspect !== aspect) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.tags.some((tag) => tag.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [entries, count, aspect, query]);

  const onDelete = async (e: TemplateEntry) => {
    if (!window.confirm(`Delete the template “${e.template.name}”? Projects made from it stay.`)) return;
    await deleteUserTemplate(e.template.id);
    forgetTemplateThumbnail(e.template.id);
    refresh();
  };

  const onDeleteDamaged = async () => {
    if (!window.confirm("Delete the templates that can't be opened? Your projects stay.")) return;
    await Promise.all(damaged.map(deleteUserTemplate));
    refresh();
  };

  return (
    <main className="home templates">
      <header className="make-header">
        <Link to="/" className="tb-btn" aria-label="Back to home">
          <ChevronLeft size={24} aria-hidden />
        </Link>
        <h1>Templates</h1>
      </header>

      <div className="filters">
        <input
          type="search"
          className="search"
          placeholder="Search name or tag (travel, film, grid…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search templates"
        />
        <div className="chips" role="radiogroup" aria-label="Slides">
          <span className="chips-label">Slides</span>
          {COUNTS.map((c) => (
            <button key={c} role="radio" aria-checked={count === c} className={`chip${count === c ? " on" : ""}`} onClick={() => setCount(c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="chips" role="radiogroup" aria-label="Shape">
          <span className="chips-label">Shape</span>
          {ASPECTS.map((a) => (
            <button key={a} role="radio" aria-checked={aspect === a} className={`chip${aspect === a ? " on" : ""}`} onClick={() => setAspect(a)}>
              {a}
            </button>
          ))}
        </div>
      </div>

      {damaged.length > 0 && (
        <div className="row templates-damaged">
          <p className="warn small">
            {damaged.length === 1 ? "One of your saved templates is" : `${damaged.length} of your saved templates are`} damaged and can't be opened.
          </p>
          <button className="btn" onClick={onDeleteDamaged}>Delete</button>
        </div>
      )}

      {failed ? (
        <p className="warn">Templates couldn't be loaded. Close other tabs of this app and reload the page.</p>
      ) : entries === null ? (
        <p className="muted">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="muted">No templates match. Try clearing a filter.</p>
      ) : (
        <ul className="template-list">
          {shown.map((e) => (
            <TemplateCard key={e.template.id} entry={e} onDelete={e.source === "mine" ? () => onDelete(e) : undefined} />
          ))}
        </ul>
      )}
      {shown.some((e) => e.source === "bundled") && (
        <p className="muted small sample-credits"><Link to="/docs/guide?at=photo-credits">Who took the photos in these previews</Link></p>
      )}
    </main>
  );
}

function TemplateCard({ entry, onDelete }: { entry: TemplateEntry; onDelete?: () => void }) {
  const { template: t } = entry;
  const navigate = useNavigate();
  const ref = useRef<HTMLLIElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const slideW = (PREVIEW_H * SLIDE_W) / slideHeight(t.aspect);

  // Render the preview only once the card is near the screen.
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let alive = true;
    const io = new IntersectionObserver(
      (items) => {
        if (!items.some((i) => i.isIntersecting)) return;
        io.disconnect();
        templateThumbnail(t, PREVIEW_H).then((u) => alive && setUrl(u), () => {});
      },
      { rootMargin: "300px" },
    );
    io.observe(node);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [t]);

  const frames = t.elements.filter((e) => e.kind === "photoFrame").length;
  return (
    <li className="template-card" ref={ref}>
      <div className="template-strip" aria-label={`${t.name} preview`}>
        <div className="template-canvas" style={{ width: slideW * t.slideCount, height: PREVIEW_H }}>
          {url ? <img src={url} alt="" width={slideW * t.slideCount} height={PREVIEW_H} /> : <div className="template-skeleton" />}
          {Array.from({ length: t.slideCount }, (_, i) => (
            <span key={i} className="template-slide" style={{ left: i * slideW, width: slideW }} />
          ))}
        </div>
      </div>
      <div className="template-info">
        <div>
          <strong>{t.name}</strong>
          <span className="tags">
            <span className="tag">
              {t.slideCount} slide{t.slideCount === 1 ? "" : "s"}
            </span>
            <span className="tag">{t.aspect}</span>
            <span className="tag">
              {frames} photo{frames === 1 ? "" : "s"}
            </span>
            {entry.source === "mine" && <span className="tag tag-mine">Saved by you</span>}
          </span>
        </div>
        <div className="row">
          {onDelete && (
            <button className="btn" onClick={onDelete} aria-label={`Delete template ${t.name}`}>
              Delete
            </button>
          )}
          <button className="btn btn-primary" onClick={() => navigate(`/new/${encodeURIComponent(t.id)}`)}>
            Use
          </button>
        </div>
      </div>
    </li>
  );
}
