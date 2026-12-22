import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOCS, isDocSlug } from "./docs";

describe("documents", () => {
  it.each(Object.entries(DOCS))("%s has a title, sections, and only pictures and links that exist", (_slug, doc) => {
    expect(doc.title).not.toBe("");
    expect(doc.headings.length).toBeGreaterThan(3);
    const pictures = [...doc.html.matchAll(/<img[^>]* src="([^"]+)"/g)].map((m) => m[1]);
    expect(pictures.filter((src) => !existsSync(`public/${src}`))).toEqual([]);
    const pages = [...doc.html.matchAll(/href="#\/([^"]*)"/g)].map((m) => m[1]);
    expect(pages.filter((p) => p !== "how-it-works" && !isDocSlug(p.replace("docs/", "")))).toEqual([]);
  });
});
