import { ChevronLeft, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { plural } from "../lib/plural";
import { slideHeight, SLIDE_W } from "../model/geometry";
import { forgetTemplateThumbnail, templateThumbnail } from "../render/templateThumb";
import { deleteUserTemplate, listAllTemplates, type TemplateEntry } from "../storage/templates";
import { usePageTitle } from "../ui/usePageTitle";
import { SlideTicks } from "./SlideTicks";

/** Previews are at least this tall, in CSS pixels. */
const MIN_H = 110;

const FILTERS: { label: string; only: (e: TemplateEntry) => boolean }[] = [
  { label: "All", only: () => true },
  { label: "1 slide", only: (e) => e.template.slideCount === 1 },
  { label: "2 slides", only: (e) => e.template.slideCount === 2 },
  { label: "3 slides", only: (e) => e.template.slideCount === 3 },
  { label: "4 or more", only: (e) => e.template.slideCount > 3 },
  { label: "Film", only: (e) => e.template.tags.includes("film") || e.template.elements.some((el) => "look" in el && el.look === "film") },
  { label: "Yours", only: (e) => e.source === "mine" },
];

/** Template picker (PLAN.md §5.2): whole carousels, one row of filters, and search by name, tag or shape. */
export default function TemplatesPage() {
  usePageTitle("Templates");
  const [entries, setEntries] = useState<TemplateEntry[] | null>(null);
  const [damaged, setDamaged] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState(FILTERS[0]);
  /** Null while the search field is closed. */
  const [query, setQuery] = useState<string | null>(null);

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
    const q = (query ?? "").trim().toLowerCase();
    const matches = ({ template: t }: TemplateEntry) => [t.name, t.aspect, ...t.tags].some((word) => word.toLowerCase().includes(q));
    return (entries ?? []).filter((e) => filter.only(e) && (!q || matches(e)));
  }, [entries, filter, query]);
  // Only your own templates can be this long.
  const filters = FILTERS.filter((f) => f.label !== "4 or more" || entries?.some(f.only));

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
        <button className="tb-btn" onClick={() => setQuery(query === null ? "" : null)} aria-expanded={query !== null} aria-label={query === null ? "Search" : "Close search"}>
          {query === null ? <Search size={22} aria-hidden /> : <X size={22} aria-hidden />}
        </button>
      </header>

      {query !== null && (
        <input
          type="search"
          className="search"
          placeholder="Name, tag or shape, such as travel or 9:16"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search templates"
          autoFocus
        />
      )}
      <div className="chips filters" role="radiogroup" aria-label="Show">
        {filters.map((f) => (
          <button key={f.label} role="radio" aria-checked={filter === f} className={`chip${filter === f ? " on" : ""}`} onClick={() => setFilter(f)}>
            {f.label}
          </button>
        ))}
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
        <p className="muted">
          {filter.label === "Yours" && !query ? "None yet. In a project, open the ⋯ menu and choose Save as template." : "No templates match. Try All, or another word."}
        </p>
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
  const ref = useRef<HTMLLIElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const single = t.slideCount === 1;
  const ratio = (t.slideCount * SLIDE_W) / slideHeight(t.aspect);

  // Render the preview only once the card is near the screen.
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let alive = true;
    const io = new IntersectionObserver(
      (items) => {
        if (!items.some((i) => i.isIntersecting)) return;
        io.disconnect();
        const height = Math.max(MIN_H, (single ? 240 : 480) / ratio);
        templateThumbnail(t, Math.round(height)).then((u) => alive && setUrl(u), () => {});
      },
      { rootMargin: "300px" },
    );
    io.observe(node);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [t, single, ratio]);

  const photos = plural(t.elements.filter((e) => e.kind === "photoFrame").length, "photo");
  return (
    <li className={`template-card${single ? " template-single" : ""}`} ref={ref}>
      <Link to={`/new/${encodeURIComponent(t.id)}`}>
        <span className="template-art">
          {/* A long carousel keeps a readable height and scrolls. */}
          <span style={{ minWidth: MIN_H * ratio }}>
            <span className="template-pic" style={{ aspectRatio: ratio }}>{url && <img src={url} alt="" />}</span>
            <SlideTicks slides={t.slideCount} />
          </span>
        </span>
        <strong>{t.name}</strong>
        <small>{single ? photos : `${plural(t.slideCount, "slide")}, ${photos}`}</small>
      </Link>
      {onDelete && (
        <button className="tb-btn" onClick={onDelete} aria-label={`Delete template ${t.name}`} title="Delete">
          <Trash2 size={18} aria-hidden />
        </button>
      )}
    </li>
  );
}
