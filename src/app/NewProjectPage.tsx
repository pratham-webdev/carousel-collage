import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { requestPersistentStorage } from "../storage/db";
import { startDraft } from "../storage/drafts";
import { projectFromTemplate } from "../storage/projects";
import { findTemplate } from "../storage/templates";

/** Opens a new project from a bundled or saved template. It is saved on its first change. */
export default function NewProjectPage() {
  const { templateId = "" } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  // Guard against React StrictMode running the effect twice.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const template = await findTemplate(templateId);
      if (!template) throw new Error(`Template “${templateId}” not found.`);
      const project = projectFromTemplate(template);
      startDraft(project);
      void requestPersistentStorage();
      navigate(`/p/${project.id}`, { replace: true });
    })().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [templateId, navigate]);

  if (error) {
    return (
      <main className="editor-error">
        <p>{error}</p>
        <Link to="/">Back to home</Link>
      </main>
    );
  }
  return <div className="loading">Opening template…</div>;
}
