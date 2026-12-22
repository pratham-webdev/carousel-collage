import { BookOpen, DatabaseBackup, FolderInput, LayoutTemplate, ScrollText, SquarePlus, Workflow, Copy, Ellipsis, PenLine, Trash2 } from "lucide-react";
import { liveQuery } from "dexie";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { downloadBlob, timeStamp } from "../lib/download";
import { cleanUpPhotos } from "../storage/photoLock";
import { usePageTitle } from "../ui/usePageTitle";
import { BottomSheet } from "../ui/BottomSheet";
import { RenameSheet } from "../ui/RenameSheet";
import { deleteProject, duplicateProject, listProjects, renameProject, type ProjectListItem } from "../storage/projects";

export default function HomePage() {
  const [projects, setProjects] = useState<ProjectListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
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
    setBusy("Making backup…");
    try {
      // fflate loads only when a backup is made (PLAN.md §7.2).
      const { createBackup } = await import("../storage/backup");
      downloadBlob(await createBackup(), `carousel-collage-backup-${timeStamp()}.zip`);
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
    setBusy("Restoring…");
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
        <h1>Carousel Collage</h1>
        <p>Seamless, swipeable collages for Instagram.</p>
        <Link className="home-guide" to="/docs/guide">
          <BookOpen size={18} aria-hidden />
          How to use it
        </Link>
      </header>

      <div className="home-actions">
        <Link className="card card-primary" to="/templates">
          <LayoutTemplate size={26} aria-hidden className="card-icon" />
          <span className="card-title">Templates</span>
          <span className="card-sub">Seamless layouts across slides, and the ones you saved</span>
        </Link>
        <Link className="card" to="/make">
          <SquarePlus size={26} aria-hidden className="card-icon" />
          <span className="card-title">Make your own</span>
          <span className="card-sub">A blank canvas to fill with photos and words</span>
        </Link>
      </div>

      <section className="home-recent">
        <h2>Recent projects</h2>
        {failed ? (
          <p className="warn">Your projects couldn't be loaded. Close other tabs of this app and reload the page.</p>
        ) : projects === null ? (
          <p className="muted">Loading…</p>
        ) : projects.length === 0 ? (
          <p className="empty">Your carousels will gather here. Pick a template to start the first one.</p>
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
        <>
          <section className="home-backup">
            <h2>Backup</h2>
            <p className="muted">
              Projects live only on this device. Clearing Chrome's site data or uninstalling the app deletes them, so
              back up now and then.
            </p>
            <div className="row">
              <button className="btn btn-icon" onClick={onBackup} disabled={!!busy || !projects?.length}>
                <DatabaseBackup size={18} aria-hidden />
                Back up all
              </button>
              <button className="btn btn-icon" onClick={() => restoreRef.current?.click()} disabled={!!busy}>
                <FolderInput size={18} aria-hidden />
                Restore…
              </button>
              {busy && <span className="muted">{busy}</span>}
            </div>
            <input ref={restoreRef} type="file" accept=".zip,application/zip" hidden onChange={onRestore} />
          </section>

          <nav className="home-learn" aria-labelledby="learn">
            <h2 id="learn">Learn</h2>
            <Link to="/docs/guide"><BookOpen size={20} aria-hidden />Guide</Link>
            <Link to="/how-it-works"><Workflow size={20} aria-hidden />How it works</Link>
            <Link to="/docs/story"><ScrollText size={20} aria-hidden />How it was built</Link>
          </nav>
        </>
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
          <span className="tags">
            <span className="tag">
              {project.doc.slideCount} slide{project.doc.slideCount === 1 ? "" : "s"}
            </span>
            <span className="tag">{relativeTime(project.updatedAt)}</span>
          </span>
        </span>
      </Link>
      <button className="project-more" onClick={onMenu} aria-label={`Rename, duplicate or delete ${project.name}`} title="More">
        <Ellipsis size={20} aria-hidden />
      </button>
    </li>
  );
}

function relativeTime(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}
