import {
  ChevronRight, Copy, DatabaseBackup, Ellipsis, FolderInput, PenLine, ScrollText, SquarePlus, Trash2, Workflow,
} from "lucide-react";
import { liveQuery } from "dexie";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { downloadBlob, timeStamp } from "../lib/download";
import { plural } from "../lib/plural";
import { changedAt, daysAgo } from "../lib/relativeTime";
import { cleanUpPhotos } from "../storage/photoLock";
import { usePageTitle } from "../ui/usePageTitle";
import { BottomSheet } from "../ui/BottomSheet";
import { RenameSheet } from "../ui/RenameSheet";
import { BUILT_IN, FEATURED } from "./featured";
import { SlideTicks } from "./SlideTicks";
import { deleteProject, duplicateProject, listProjects, renameProject, type ProjectListItem } from "../storage/projects";

const BACKUP_KEY = "last-backup";

export default function HomePage() {
  const [projects, setProjects] = useState<ProjectListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"backup" | "restore" | null>(null);
  const [lastBackup, setLastBackup] = useState(() => Number(localStorage.getItem(BACKUP_KEY)) || 0);
  const [menuFor, setMenuFor] = useState<{ project: ProjectListItem; rename?: boolean } | null>(null);
  const restoreRef = useRef<HTMLInputElement>(null);

  usePageTitle();

  // Follows the database: the editor saves its thumbnail just after this page opens.
  useEffect(() => {
    const list = liveQuery(listProjects).subscribe({
      next: setProjects,
      error: (err) => {
        console.error("Couldn't list projects", err);
        setFailed(true);
      },
    });
    return () => list.unsubscribe();
  }, []);

  useEffect(() => {
    void cleanUpPhotos().catch((err) => console.warn("Photo clean-up failed", err));
  }, []);

  const onDelete = async (p: ProjectListItem) => {
    if (!window.confirm(`Delete “${p.name}”? This can't be undone.`)) return;
    await deleteProject(p.id);
    void cleanUpPhotos().catch((err) => console.warn("Photo clean-up failed", err));
  };

  const onBackup = async () => {
    setBusy("backup");
    try {
      // fflate loads only when a backup is made (PLAN.md §7.2).
      const { createBackup } = await import("../storage/backup");
      downloadBlob(await createBackup(), `carousel-collage-backup-${timeStamp()}.zip`);
      localStorage.setItem(BACKUP_KEY, String(Date.now()));
      setLastBackup(Date.now());
    } catch (e) {
      window.alert(`Backup failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const onRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy("restore");
    try {
      const { restoreBackup } = await import("../storage/backup");
      const r = await restoreBackup(file);
      window.alert(
        `Restored ${r.projects} project${r.projects === 1 ? "" : "s"}, ${r.photos} photo${r.photos === 1 ? "" : "s"} and ${r.templates} template${r.templates === 1 ? "" : "s"}.` +
          (r.damaged ? ` ${r.damaged} damaged item${r.damaged === 1 ? " was" : "s were"} left out.` : ""),
      );
    } catch (err) {
      window.alert(`Restore failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="home">
      <header className="home-header">
        <img src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="" width="34" height="34" />
        <h1>Carousel Collage</h1>
        <Link to="/docs/guide">Guide</Link>
      </header>

      <section>
        <div className="home-row">
          <h2>Pick a template</h2>
          <Link to="/templates">All {BUILT_IN}</Link>
        </div>
        <ul className={`home-strip${projects?.length === 0 ? " home-strip-first" : ""}`}>
          {FEATURED.map((t, i) => (
            <li key={t.id}>
              <Link to={`/new/${t.id}`}>
                <img src={t.picture} alt="" style={{ aspectRatio: t.ratio }} fetchPriority={i === 0 ? "high" : undefined} loading={i === 0 ? undefined : "lazy"} />
                <SlideTicks slides={t.slides} />
                <strong>{t.name}</strong>
              </Link>
            </li>
          ))}
        </ul>
        <Link className="make-own" to="/make">
          <SquarePlus size={24} aria-hidden />
          <span>
            <strong>Make your own</strong>
            <small>A blank canvas for photos and words</small>
          </span>
          <ChevronRight size={20} aria-hidden />
        </Link>
      </section>

      <section className="home-projects">
        <h2>Your carousels</h2>
        {failed ? (
          <p className="warn">Your projects couldn't be loaded. Close other tabs of this app and reload the page.</p>
        ) : projects === null ? (
          <p className="muted">Loading…</p>
        ) : projects.length === 0 ? (
          <p className="muted">They'll be saved here as you make them.</p>
        ) : (
          <ul className="project-grid">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} onMenu={() => setMenuFor({ project: p })} />
            ))}
          </ul>
        )}
      </section>

      {/* Shown once the list above has its height, so nothing jumps while it loads. */}
      {(projects !== null || failed) && (
        <ul className="home-more">
          <li>
            <button onClick={onBackup} disabled={!!busy || !projects?.length}>
              <DatabaseBackup size={20} aria-hidden />
              <span>
                {busy === "backup" ? "Making backup…" : "Back up everything"}
                <small>Projects live only on this device</small>
              </span>
              {lastBackup > 0 && <small>Last: {daysAgo(lastBackup)}</small>}
            </button>
          </li>
          <li>
            <button onClick={() => restoreRef.current?.click()} disabled={!!busy}>
              <FolderInput size={20} aria-hidden />
              {busy === "restore" ? "Restoring…" : "Restore a backup"}
            </button>
            <input ref={restoreRef} type="file" accept=".zip,application/zip" hidden onChange={onRestore} />
          </li>
          <li><Link to="/how-it-works"><Workflow size={20} aria-hidden />How it works</Link></li>
          <li><Link to="/docs/story"><ScrollText size={20} aria-hidden />Development diary</Link></li>
        </ul>
      )}
      {menuFor && !menuFor.rename && (
        <BottomSheet label={menuFor.project.name} onClose={() => setMenuFor((m) => (m?.rename ? m : null))}>
          <strong className="sheet-name">{menuFor.project.name}</strong>
          <button className="more-item" onClick={() => setMenuFor({ ...menuFor, rename: true })}>
            <PenLine size={22} aria-hidden />Rename
          </button>
          <button className="more-item" onClick={() => { void duplicateProject(menuFor.project.id); setMenuFor(null); }}>
            <Copy size={22} aria-hidden />Duplicate
          </button>
          <button className="more-item tool-danger" onClick={() => { setMenuFor(null); void onDelete(menuFor.project); }}>
            <Trash2 size={22} aria-hidden />Delete
          </button>
        </BottomSheet>
      )}
      {menuFor?.rename && (
        <RenameSheet
          name={menuFor.project.name}
          onSave={(name) => void renameProject(menuFor.project.id, name)}
          onClose={() => setMenuFor(null)}
        />
      )}
    </main>
  );
}

function ProjectCard({ project, onMenu }: { project: ProjectListItem; onMenu: () => void }) {
  const url = useMemo(() => (project.thumb ? URL.createObjectURL(project.thumb) : null), [project.thumb]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  return (
    <li className="project-card">
      <Link to={`/p/${project.id}`} className="project-link">
        <div className="project-thumb">
          {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <span className="muted">No preview</span>}
        </div>
        <span className="project-info">
          <span className="project-name">{project.name}</span>
          <small>{plural(project.doc.slideCount, "slide")}, {changedAt(project.updatedAt)}</small>
        </span>
      </Link>
      <button className="project-more" onClick={onMenu} aria-label={`Rename, duplicate or delete ${project.name}`} title="More">
        <Ellipsis size={20} aria-hidden />
      </button>
    </li>
  );
}
