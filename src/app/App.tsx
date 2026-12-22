import { Suspense, lazy } from "react";
import { HashRouter, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import HomePage from "./HomePage";

// Route-level code splitting (PLAN.md §7.2): Konva and the editor load only when needed.
const EditorPage = lazy(() => import("../editor/EditorPage"));
const NewProjectPage = lazy(() => import("./NewProjectPage"));
const MakePage = lazy(() => import("./MakePage"));
const TemplatesPage = lazy(() => import("./TemplatesPage"));
const ReaderPage = lazy(() => import("../docs/ReaderPage"));
const HowItWorksPage = lazy(() => import("../diagram/HowItWorksPage"));

export function App() {
  return (
    // Hash routing works on static hosting (GitHub Pages) without server rewrites.
    <HashRouter>
      <Pages />
    </HashRouter>
  );
}

function Pages() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={<div className="loading">Loading…</div>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/new/:templateId" element={<NewProjectPage />} />
          <Route path="/make" element={<MakePage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/p/:projectId" element={<EditorPage />} />
          <Route path="/docs/:slug?" element={<ReaderPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
