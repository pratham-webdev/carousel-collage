/**
 * Keeps each document's page while another one is read: its element, with whatever
 * was opened in it, and how far down it was. With a `storage` (sessionStorage) the
 * place and the opened rows outlast the reader, so a reload lands there too.
 * @type {typeof import("./pages.js").keepPages}
 */
export function keepPages(make, storage) {
  /** @type {Map<string, { doc: any, page: any, top: number }>} */
  const pages = new Map();

  /** What was noted for this document, if it hasn't changed since. @returns {{ top: number, opened: number[] } | undefined} */
  const recall = (/** @type {string} */ slug, /** @type {any} */ doc) => {
    try {
      const note = JSON.parse(storage?.getItem(slug) ?? "null");
      if (note?.size === doc.html.length) return note;
    } catch {
      // Storage is shut, or holds something else: start at the top.
    }
  };

  return {
    open(slug, doc) {
      let kept = pages.get(slug);
      if (kept?.doc === doc) return { page: kept.page, top: kept.top };
      // A changed document starts again; one not seen before may have a note.
      const note = kept ? undefined : recall(slug, doc);
      pages.set(slug, (kept = { doc, page: make(doc), top: note?.top ?? 0 }));
      return { page: kept.page, top: kept.top, ...(note ? { opened: note.opened } : {}) };
    },
    leave(slug, top, opened = []) {
      const kept = pages.get(slug);
      if (!kept) return;
      kept.top = top;
      try {
        storage?.setItem(slug, JSON.stringify({ size: kept.doc.html.length, top, opened }));
      } catch {
        // Full or shut: the place lasts only as long as this reader.
      }
    },
  };
}
