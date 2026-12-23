import { ChevronLeft, Ellipsis, FolderInput, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { plural } from "../lib/plural";
import { slideHeight, SLIDE_W } from "../model/geometry";
import type { Template } from "../model/types";
import { forgetTemplateThumbnail, templateThumbnail } from "../render/templateThumb";
import { imageWorker } from "../photos/imageWorker";
import { cleanUpPhotos } from "../storage/photoLock";
import { readTemplateFile, TemplateFileError, type ReadTemplate } from "../storage/templateFile";
import { deleteUserTemplate, listAllTemplates, renameUserTemplate, type TemplateEntry } from "../storage/templates";
import { RenameSheet } from "../ui/RenameSheet";
import { SlideLines } from "../ui/TemplatePicture";
import { usePageTitle } from "../ui/usePageTitle";
import { SlideTicks } from "./SlideTicks";
import { ReceiveSheet, SendSheet, TemplateMenu, toAdd } from "./TemplateSheets";

/** Previews are at least this tall, in CSS pixels. */
const MIN_H = 110;

const FILTERS: { label: string; only: (e: TemplateEntry) => boolean }[] = [
  { label: "All", only: () => true },
  { label: "1 slide", only: (e) => e.template.slideCount === 1 },
  { label: "2 slides", only: (e) => e.template.slideCount === 2 },
  { label: "3 slides", only: (e) => e.template.slideCount === 3 },
  { label: "4 or more", only: (e) => e.template.slideCount > 3 },
  { label: "Film", only: (e) => e.template.tags.includes("film") || e.template.elements.some((el) => "look" in el && !!el.look) },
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
  /** The sheet open over one of your templates. */
  const [chosen, setChosen] = useState<{ template: Template; sheet: "menu" | "rename" | "send" } | null>(null);
  const [received, setReceived] = useState<ReadTemplate | null>(null);
  const [opening, setOpening] = useState(false);
  const [openFailed, setOpenFailed] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const reading = useRef(false);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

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
  const mine = shown.filter((e) => e.source === "mine");
  const others = shown.filter((e) => e.source === "bundled");
  const showYours = mine.length > 0 || filter.label === "Yours";
  // Only your own templates can be this long.
  const filters = FILTERS.filter((f) => f.label !== "4 or more" || entries?.some(f.only));

  const onDelete = async (t: Template) => {
    if (!window.confirm(`Delete the template “${t.name}”? This can't be undone. Projects made from it stay.`)) return;
    await deleteUserTemplate(t.id);
    forgetTemplateThumbnail(t.id);
    refresh();
    // Its photos go, unless a project or another template has them too.
    void cleanUpPhotos().catch((err) => console.warn("Photo clean-up failed", err));
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || reading.current) return;
    reading.current = true;
    setOpening(true);
    setOpenFailed(null);
    try {
      setReceived(await readTemplateFile(file, (photo) => imageWorker().process(photo)));
    } catch (err) {
      console.warn("Couldn't open the template file", err);
      setOpenFailed(err instanceof TemplateFileError ? err.message : "Couldn't open this file.");
    } finally {
      reading.current = false;
      setOpening(false);
    }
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
      ) : (
        <>
          {showYours && (
            <section>
              <h2 className="template-group">Yours</h2>
              {mine.length === 0 ? (
                <p className="muted">
                  {query ? "None of yours match." : "None yet. In a project, open Settings and choose Save as template."}
                </p>
              ) : (
                <ul className="template-list">
                  {mine.map((e) => (
                    <TemplateCard key={e.template.id} entry={e} onMenu={() => setChosen({ template: e.template, sheet: "menu" })} />
                  ))}
                </ul>
              )}
              {(filter.label === "All" || filter.label === "Yours") && (
                <>
                  <button className="btn btn-icon wide template-open" disabled={opening} onClick={() => fileRef.current?.click()}>
                    <FolderInput size={20} aria-hidden />
                    {opening ? "Opening…" : "Open a template file"}
                  </button>
                  {openFailed && <p className="warn" role="alert">{openFailed}</p>}
                </>
              )}
            </section>
          )}
          {others.length > 0 && (
            <>
              {showYours && <h2 className="template-group">Built in</h2>}
              <ul className="template-list">
                {others.map((e) => <TemplateCard key={e.template.id} entry={e} />)}
              </ul>
            </>
          )}
          {shown.length === 0 && filter.label !== "Yours" && <p className="muted">No templates match. Try All, or another word.</p>}
        </>
      )}
      {shown.some((e) => e.source === "bundled") && (
        <p className="muted small sample-credits"><Link to="/docs/guide?at=photo-credits">Who took the photos in these previews</Link></p>
      )}

      <input ref={fileRef} type="file" accept=".txt,.json,text/plain,application/json" hidden onChange={onFile} data-testid="template-input" />
      {chosen?.sheet === "menu" && (
        <TemplateMenu
          template={chosen.template}
          onRename={() => setChosen({ ...chosen, sheet: "rename" })}
          onSend={() => setChosen({ ...chosen, sheet: "send" })}
          onDelete={() => {
            setChosen(null);
            void onDelete(chosen.template);
          }}
          // Not when it closes to make way for another.
          onClose={() => setChosen((c) => (c?.sheet === "menu" ? null : c))}
        />
      )}
      {chosen?.sheet === "rename" && (
        <RenameSheet
          name={chosen.template.name}
          files={false}
          onSave={(name) => void renameUserTemplate(chosen.template.id, name).then(refresh, () => setNotice("Couldn't rename it."))}
          onClose={() => setChosen(null)}
        />
      )}
      {chosen?.sheet === "send" && (
        <SendSheet template={chosen.template} onClose={() => setChosen(null)} onSaved={() => setNotice("Saved to Downloads.")} />
      )}
      {received && (
        <ReceiveSheet
          read={received}
          onClose={() => setReceived(null)}
          onAdded={() => {
            setNotice("Added to Templates.");
            refresh();
          }}
        />
      )}
      {notice && <div className="toast toast-page" role="status">{notice}</div>}
    </main>
  );
}

function TemplateCard({ entry, onMenu }: { entry: TemplateEntry; onMenu?: () => void }) {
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

  const photos = plural(toAdd(t), "photo");
  return (
    <li className={`template-card${single ? " template-single" : ""}`} ref={ref}>
      <Link to={`/new/${encodeURIComponent(t.id)}`}>
        <span className="template-art">
          {/* A long carousel keeps a readable height and scrolls. */}
          <span style={{ minWidth: MIN_H * ratio }}>
            <span className="template-pic" style={{ aspectRatio: ratio }}>
              {url && <img src={url} alt="" />}
              {entry.source === "mine" && <SlideLines slides={t.slideCount} />}
            </span>
            {entry.source === "bundled" && <SlideTicks slides={t.slideCount} />}
          </span>
        </span>
        <span className="template-words">
          <strong>{t.name}</strong>
          <small>{single ? photos : `${plural(t.slideCount, "slide")}, ${photos}`}</small>
        </span>
      </Link>
      {onMenu && (
        <button className="tb-btn" onClick={onMenu} aria-label={`Rename, send or delete ${t.name}`} title="More">
          <Ellipsis size={20} aria-hidden />
        </button>
      )}
    </li>
  );
}
