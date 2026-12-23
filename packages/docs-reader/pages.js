/**
 * Keeps each document's page while another one is read: its element, with whatever
 * was opened in it, and how far down it was.
 * @type {typeof import("./pages.js").keepPages}
 */
export function keepPages(make) {
  /** @type {Map<string, { doc: unknown, page: any, top: number }>} */
  const pages = new Map();
  return {
    open(slug, doc) {
      let kept = pages.get(slug);
      if (kept?.doc !== doc) pages.set(slug, (kept = { doc, page: make(doc), top: 0 }));
      return { page: kept.page, top: kept.top };
    },
    leave(slug, top) {
      const kept = pages.get(slug);
      if (kept) kept.top = top;
    },
  };
}
