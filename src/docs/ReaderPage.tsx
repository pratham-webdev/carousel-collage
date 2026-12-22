import "@pratham-webdev/docs-kit/docs.css";
import { scrollToHeading } from "@pratham-webdev/docs-kit/outline";
import { useActiveHeading } from "@pratham-webdev/docs-kit/react";
import { BookOpen, ChevronLeft, ListTree, ScrollText, Workflow } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { DropUp } from "../editor/DropUp";
import { Tool } from "../editor/Tool";
import { DOCS, isDocSlug, type DocSlug } from "./docs";
import "./reader.css";

/** The in-app reader for the guide and the article. */
export default function ReaderPage() {
  const { slug } = useParams();
  if (!isDocSlug(slug)) return <Navigate to="/docs/guide" replace />;
  // A new key per document starts it at the top with its menu closed.
  return <Reader key={slug} slug={slug} />;
}

function Reader({ slug }: { slug: DocSlug }) {
  const doc = DOCS[slug];
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLElement>(null);
  const active = useActiveHeading(scrollRef, doc.headings);
  const [showContents, setShowContents] = useState(false);

  useEffect(() => {
    const before = document.title;
    document.title = `${doc.title} | Carousel Collage`;
    return () => {
      document.title = before;
    };
  }, [doc.title]);

  const jump = (id: string) => {
    setShowContents(false);
    scrollToHeading(id);
  };

  const outline = (
    <ol className="doc-outline">
      {doc.headings.map((h, i) => (
        <li key={h.id} data-level={h.level}>
          <button onClick={() => jump(h.id)} aria-current={i === active ? "location" : undefined}>{h.text}</button>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="editor reader">
      <header className="toolbar">
        <Link to="/" className="tb-btn" aria-label="Back to home" title="Home">
          <ChevronLeft size={24} aria-hidden />
        </Link>
        <div className="tb-title">
          <span className="tb-name">{slug === "guide" ? "How to use it" : "How it was built"}</span>
        </div>
      </header>

      <div className="reader-body">
        <nav className="reader-side" aria-label="Contents">{outline}</nav>
        <main className="reader-scroll" ref={scrollRef} tabIndex={-1}>
          {/* Built from this repository's own Markdown (content/), never from user text. */}
          <article className="doc" dangerouslySetInnerHTML={{ __html: doc.html }} />
        </main>
      </div>

      <footer className="tray">
        {showContents && (
          <DropUp title="Contents" onClose={() => setShowContents(false)}>
            {outline}
          </DropUp>
        )}
        <div className="tray-row reader-where">
          <span>{doc.headings[active]?.text}</span>
          <span className="tray-where">{doc.minutes} min read</span>
        </div>
        <nav className="dock" aria-label="Reader">
          <Tool icon={ListTree} label="Contents" open={showContents} onClick={() => setShowContents((v) => !v)} />
          <Tool icon={BookOpen} label="Guide" ariaLabel="How to use it" on={slug === "guide"} onClick={() => navigate("/docs/guide")} />
          <Tool icon={ScrollText} label="Story" ariaLabel="How it was built" on={slug === "story"} onClick={() => navigate("/docs/story")} />
          <Tool icon={Workflow} label="Diagram" ariaLabel="How it works" onClick={() => navigate("/how-it-works")} />
        </nav>
      </footer>
    </div>
  );
}
