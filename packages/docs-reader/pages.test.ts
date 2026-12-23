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

describe("places kept for the next visit", () => {
  const doc = { html: "<p>a</p>" };
  const memory = () => {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  };

  it("gives a new page the place and the opened rows noted before", () => {
    const storage = memory();
    const before = keepPages(() => ({}), storage);
    before.open("story", doc);
    before.leave("story", 300, [1, 4]);
    expect(keepPages(() => ({}), storage).open("story", doc)).toEqual({ page: {}, top: 300, opened: [1, 4] });
  });

  it("forgets them when the document has changed", () => {
    const storage = memory();
    const before = keepPages(() => ({}), storage);
    before.open("story", doc);
    before.leave("story", 300, [1]);
    expect(keepPages(() => ({}), storage).open("story", { html: "<p>longer</p>" }).top).toBe(0);
  });

  it("carries on when storage is shut or holds something else", () => {
    const shut = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    const pages = keepPages(() => ({}), shut);
    expect(pages.open("story", doc).top).toBe(0);
    expect(() => pages.leave("story", 10, [])).not.toThrow();
    expect(keepPages(() => ({}), { getItem: () => "{oops", setItem: () => {} }).open("story", doc).top).toBe(0);
  });
});
