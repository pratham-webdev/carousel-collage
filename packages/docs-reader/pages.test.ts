import { describe, expect, it } from "vitest";
import { keepPages } from "./pages.js";

describe("kept pages", () => {
  const doc = { html: "a" };
  const other = { html: "b" };

  it("makes a page once and gives it back with the place it was left at", () => {
    let made = 0;
    const pages = keepPages(() => ({ n: ++made }));
    const first = pages.open("guide", doc);
    expect(first.top).toBe(0);
    pages.leave("guide", 420);
    expect(pages.open("story", other).page).toEqual({ n: 2 });
    expect(pages.open("guide", doc)).toEqual({ page: first.page, top: 420 });
    expect(made).toBe(2);
  });

  it("starts again when the document has changed", () => {
    let made = 0;
    const pages = keepPages(() => ({ n: ++made }));
    pages.open("guide", doc);
    pages.leave("guide", 50);
    expect(pages.open("guide", other)).toEqual({ page: { n: 2 }, top: 0 });
  });
});
