import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOCS } from "./docs";

const headingIds = (slug: string) => {
  const doc = DOCS.find((d) => d.slug === slug)?.doc;
  return doc && typeof doc !== "function" ? doc.headings.map((h) => h.id) : [];
};

describe("documents", () => {
  it.each(DOCS)("$slug has a title, sections, and only pictures and links that exist", ({ doc }) => {
    if (typeof doc === "function") throw new Error("expected a document rendered at build time");
    expect(doc.title).not.toBe("");
    expect(doc.headings.length).toBeGreaterThan(3);
    const pictures = [...doc.html.matchAll(/<img[^>]* src="([^"]+)"/g)].map((m) => m[1]);
    expect(pictures.filter((src) => !existsSync(`public/${src}`))).toEqual([]);
    const routes = ["how-it-works", ...DOCS.map((d) => `docs/${d.slug}`)];
    const pages = [...doc.html.matchAll(/href="#\/([^"?]*)[^"]*"/g)].map((m) => m[1]);
    const sections = [...doc.html.matchAll(/href="#\/docs\/([^"?]*)\?at=([^"]*)"/g)];
    for (const [, slug, at] of sections) expect(headingIds(slug)).toContain(at);
    expect(pages.filter((p) => !routes.includes(p))).toEqual([]);
  });
});
