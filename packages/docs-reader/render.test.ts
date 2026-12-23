import { describe, expect, it } from "vitest";
import { activeHeading } from "./outline.js";
import { isSafeUrl, renderDoc } from "./render.js";

describe("renderDoc", () => {
  it("reads the title, the sections and unique ids", () => {
    const doc = renderDoc("# The *title*\n## Same & more\n### Same & more\n## Same more");
    expect(doc.title).toBe("The title");
    expect(doc.headings).toEqual([
      { id: "same-more", level: 2, text: "Same & more" },
      { id: "same-more-1", level: 3, text: "Same & more" },
      { id: "same-more-2", level: 2, text: "Same more" },
    ]);
  });

  it("never repeats an id, even when a heading already ends in a number", () => {
    const ids = renderDoc("## A\n## A 1\n## A").headings.map((h) => h.id);
    expect(new Set(ids).size).toBe(3);
  });

  it("makes callouts from marked quotes and leaves other quotes alone", () => {
    expect(renderDoc("> [!TIP]\n> Try **this**").html).toContain('<p class="doc-callout-title">Tip</p><p>Try <strong>this</strong></p>');
    expect(renderDoc("> plain").html).toContain("<blockquote>");
  });

  it("reads front matter, which wins over the heading", () => {
    const doc = renderDoc('---\ntitle: "From above"\norder: 2\n---\n# Heading');
    expect(doc.title).toBe("From above");
    expect(doc.meta).toEqual({ title: "From above", order: "2" });
    expect(doc.html).toBe("<h1>Heading</h1>\n");
  });

  it("gives pictures a size, and a light and dark version", () => {
    const { html } = renderDoc('![A shot](a-*.webp "560x1141")');
    expect(html).toContain('class="doc-light" src="a-light.webp" alt="A shot" width="560" height="1141"');
    expect(html).toContain('class="doc-dark" src="a-dark.webp"');
  });

  it("passes addresses and fenced blocks through your functions", () => {
    const { html } = renderDoc("[x](b.md)\n\n```mermaid\na-->b\n```\n\n```js\n1 < 2\n```", {
      resolveUrl: (url) => url.replace(/\.md$/, ".html"),
      fences: { mermaid: (code) => `<figure>${code.length}</figure>` },
    });
    expect(html).toContain('href="b.html"');
    expect(html).toContain("<figure>5</figure>");
    expect(html).toContain('<code class="language-js">1 &lt; 2');
  });
});

describe("text from other people", () => {
  it.each([
    "<script>alert(1)</script>",
    "hi <img src=x onerror=alert(1)>",
    "[x](javascript:alert(1))",
    "[x](JaVa\tScript:alert(1))",
    "[x](javascript&#58;alert(1))",
    "![x](javascript:alert(1))",
    '[x](https://a.test "\\" onmouseover=\\"alert(1)")',
    '![" onerror="alert(1)](x.png)',
    "```\"><script>\n</code><script>alert(1)</script>\n```",
    "## <img src=x onerror=alert(1)>",
    "[x]: javascript:alert(1)\n\n[x]",
    "<javascript:alert(1)>",
  ])("can't add tags, handlers or scripts: %s", (markdown) => {
    const { html } = renderDoc(markdown);
    const tags = html.match(/<[^>]*>/g) ?? [];
    expect(tags.filter((t) => /^<\/?script/i.test(t))).toEqual([]);
    // Drop quoted values: what's left of a tag must hold no handler.
    expect(tags.filter((t) => /\son\w+\s*=/i.test(t.replace(/"[^"]*"/g, "")))).toEqual([]);
    expect(tags.filter((t) => /(?:href|src)="\s*javascript:/i.test(t))).toEqual([]);
  });

  it("knows which addresses are safe", () => {
    expect(["a.md", "#x", "/y", "https://a.test", "mailto:a@b.test"].every(isSafeUrl)).toBe(true);
    expect(["javascript:x", " java\nscript:x", "data:text/html,x", "vbscript:x"].some(isSafeUrl)).toBe(false);
  });
});

describe("activeHeading", () => {
  it("is the last heading above the reading line", () => {
    expect(activeHeading([-500, 40, 900], 200)).toBe(1);
    expect(activeHeading([300, 900], 200)).toBe(0);
    expect(activeHeading([], 200)).toBe(-1);
  });
});

describe("outline entries from a fence", () => {
  const fences = {
    box: (code: string, { heading }: { heading: (text: string, at?: { id?: string; level?: number }) => string }) =>
      `<div id="${heading(code.trim(), code.includes("Old") ? { id: "old-name" } : {})}">${code}</div>`,
  };

  it("adds them in reading order, between the headings around them", () => {
    const doc = renderDoc("## One\n\n```box\nTwo\n```\n\n## Three", { fences });
    expect(doc.headings).toEqual([
      { id: "one", level: 2, text: "One" },
      { id: "two", level: 2, text: "Two" },
      { id: "three", level: 2, text: "Three" },
    ]);
    expect(doc.html).toContain('<div id="two">');
  });

  it("keeps ids unique, and takes the one asked for", () => {
    const doc = renderDoc("## Two\n\n```box\nTwo\n```\n\n```box\nOld\n```", { fences, idPrefix: "x-" });
    expect(doc.headings.map((h) => h.id)).toEqual(["x-two", "x-two-1", "x-old-name"]);
  });
});

describe("reading time", () => {
  it("leaves out what a fence marks as unread", () => {
    const fences = { aside: (code: string, { unread }: { unread: (html: string) => string }) => `<p>seen</p>${unread(`<dialog><p>${code}</p></dialog>`)}` };
    const doc = renderDoc("one two\n\n```aside\nthree four five\n```", { fences });
    expect(doc.words).toBe(3);
    expect(doc.html).toContain("three four five");
  });
});
