import { describe, expect, it } from "vitest";
import { renderDoc } from "@pratham-webdev/docs-reader/render";
import { timeline } from "./timeline";

const render = (text: string) => renderDoc("```timeline\n" + text + "\n```", { fences: { timeline } });

const BIG = `=== day 22 December

=== big the-bars The bars
title: “Why <lines>?”
release: 18
time: 7 rounds

--- Asked
> “Move them”

--- Round 1
![Bars](docs/diary/bar-1.webp "900x488")

*A caption.*

> “…Why <lines>? Really”

+++
What stayed.`;

describe("diary timeline", () => {
  it("lists only the big points in the contents", () => {
    const doc = render(BIG + "\n\n=== point what-broke\ntitle: What broke\nmeta: And what caught it\n\nIt wasn't smooth.");
    expect(doc.headings).toEqual([{ id: "the-bars", level: 2, text: "The bars" }]);
    expect(doc.html).toContain('<details class="diary-point" id="what-broke">');
  });

  it("opens a big point on the slide holding its headline", () => {
    const { html } = render(BIG);
    expect(html).toContain('class="diary-open" data-slide="1"');
    expect(html).toContain("<b>The bars</b>, release 18<br>7 rounds");
    expect(html.match(/class="diary-slide"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="2 of 2"');
  });

  it("shows a small picture that opens its own slide, and the whole one inside", () => {
    const { html } = render(BIG);
    expect(html).toContain('<span data-slide="1"><img src="docs/diary/thumb/bar-1.webp" alt=""');
    expect(html).toContain('src="docs/diary/bar-1.webp"');
    expect(html).toContain('width="900" height="488"');
    expect(html).toContain("<b>Round 1</b>. A caption.");
  });

  it("puts the closing facts on the last slide", () => {
    const { html } = render(BIG);
    expect(html.indexOf("What stayed.")).toBeGreaterThan(html.indexOf('aria-label="2 of 2"'));
  });

  it("escapes what is in the titles", () => {
    expect(render(BIG).html).not.toContain("<lines>");
  });

  it("keeps the arrow with the end of the last word", () => {
    expect(render(BIG).html).toMatch(/&lt;line<span class="diary-last">s&gt;\?”<svg/);
  });

  it("refuses a headline that no slide holds, and a kind it doesn't know", () => {
    expect(() => render(BIG.replace("title: “Why <lines>?”", "title: “Not said”"))).toThrow(/Not said/);
    expect(() => render("=== huge thing")).toThrow(/huge/);
  });
});
