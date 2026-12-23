import { icons } from "@pratham-webdev/docs-reader";
import { DocsReader } from "@pratham-webdev/docs-reader/react";
import "@pratham-webdev/docs-reader/reader.css";
import { useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DOCS } from "./docs";
import "./reader.css";

const HOME = { href: "#/", label: "Back to home" };
const LINKS = [{ href: "#/how-it-works", label: "Diagram", title: "How it works", icon: icons.diagram }];

/** The guide and the article, in packages/docs-reader with this app's colours. */
export default function ReaderPage() {
  const { slug = DOCS[0].slug } = useParams();
  const navigate = useNavigate();
  // `?at=<heading id>` opens a document at one of its sections.
  const at = useSearchParams()[0].get("at");
  useEffect(() => {
    if (at) document.getElementById(at)?.scrollIntoView();
  }, [slug, at]);
  return (
    <DocsReader
      className="app-docs"
      docs={DOCS}
      current={slug}
      onNavigate={(to) => navigate(`/docs/${to}`)}
      home={HOME}
      links={LINKS}
      pageTitle={(doc) => `${doc.title} | Carousel Collage`}
    />
  );
}
