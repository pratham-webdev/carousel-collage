import { scrollToHeading, trackHeadings } from "./outline.js";
import { keepPages } from "./pages.js";

/**
 * The reader: a whole screen for reading documents, in plain DOM. Give it an
 * element and a list of documents. Options are described in reader.d.ts.
 */

const svg = (/** @type {string} */ paths) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const icons = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  contents: svg('<path d="M4 6h16M8 12h12M8 18h12M4 12h.01M4 18h.01"/>'),
  page: svg('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'),
  book: svg('<path d="M12 6v14M12 6c-2-1.6-5-2-9-2v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2z"/>'),
  diagram: svg('<path d="M4 4h6v6H4zM14 14h6v6h-6zM7 10v4a3 3 0 0 0 3 3h4"/>'),
  link: svg('<path d="M9 7H5v12h12v-4M13 5h6v6M19 5l-9 9"/>'),
};

/**
 * @template {keyof HTMLElementTagNameMap} T
 * @param {T} tag @param {string} [className] @param {string} [text]
 */
function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** @param {HTMLElement} el @param {string} icon @param {string} label @param {string} [name] */
function tool(el, icon, label, name = label) {
  el.className = "doc-tool";
  el.innerHTML = icon; // from the app's own code, never from a document
  el.append(make("span", "", label));
  el.setAttribute("aria-label", name);
  return el;
}

/** Scroll `box`, and nothing around it, so that `item` shows with some of its neighbours. @param {HTMLElement} box @param {HTMLElement} [item] */
function keepInView(box, item) {
  if (!item) return;
  const outer = box.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  const space = Math.min(60, outer.height / 4);
  if (inner.top < outer.top + space) box.scrollTop += inner.top - outer.top - space;
  else if (inner.bottom > outer.bottom - space) box.scrollTop += inner.bottom - outer.bottom + space;
}

/** @type {typeof import("./reader.js").createReader} */
export function createReader(root, options) {
  const { docs, links = [], home, onNavigate, pageTitle } = options;
  const text = { contents: "Contents", minutes: "min read", loading: "Loading…", failed: "This page couldn't be loaded.", retry: "Try again", ...options.labels };
  const titleBefore = document.title;

  const bar = make("header", "doc-bar");
  const heading = make("span", "doc-bar-title");
  const back = make("a", "doc-back");
  back.innerHTML = icons.back;
  const barMinutes = make("span", "doc-where-time");
  bar.append(back, heading, barMinutes);
  back.hidden = !home;
  if (home) {
    back.href = home.href;
    back.setAttribute("aria-label", home.label);
  }

  const side = make("nav", "doc-side");
  side.setAttribute("aria-label", text.contents);
  const scroller = make("main", "doc-scroll");
  scroller.tabIndex = -1;
  const body = make("div", "doc-body");
  body.append(side, scroller);

  const tray = make("footer", "doc-tray");
  const menu = make("nav", "doc-menu");
  menu.setAttribute("aria-label", text.contents);
  menu.hidden = true;
  const where = make("div", "doc-where");
  const section = make("span", "doc-where-section");
  const minutes = make("span", "doc-where-time");
  where.append(section, minutes);
  const dock = make("nav", "doc-dock");
  dock.setAttribute("aria-label", "Documents");
  const contents = tool(make("button"), icons.contents, text.contents);
  contents.classList.add("doc-tool-contents");
  dock.append(contents);
  const go = (/** @type {string} */ slug) => (onNavigate ? onNavigate(slug) : void show(slug));
  const parts = make("nav", "doc-parts");
  /** The documents that share a tab: the one it is named after, then those under it. @param {string} slug */
  const partsOf = (slug) => docs.filter((d) => d.slug === slug || d.under === slug);
  const tabs = new Map(docs.filter((d) => !d.under).map((d) => {
    const tab = tool(make("button"), d.icon ?? icons.page, d.label, d.title);
    tab.addEventListener("click", () => go(d.slug));
    dock.append(tab);
    return [d.slug, tab];
  }));
  for (const l of links) {
    const a = make("a");
    a.href = l.href;
    dock.append(tool(a, l.icon ?? icons.link, l.label, l.title));
  }
  tray.append(menu, where, parts, dock);

  /** @param {boolean} open */
  const setMenu = (open) => {
    menu.hidden = !open;
    contents.setAttribute("aria-expanded", String(open));
    if (open) menu.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  };
  setMenu(false);
  contents.addEventListener("click", () => setMenu(menu.hidden));
  scroller.addEventListener("pointerdown", () => setMenu(false));
  /** @param {KeyboardEvent} e */
  const onKey = (e) => {
    if (e.key !== "Escape" || menu.hidden) return;
    setMenu(false);
    contents.focus();
  };
  root.addEventListener("keydown", onKey);

  let stopTracking = () => {};
  let turn = 0;
  // Kept for the tab's life. The path keeps two apps on one site apart.
  const noteKey = (/** @type {string} */ slug) => `docs-reader:${location.pathname}:${slug}`;
  const pages = keepPages(
    (/** @type {import("./render.js").Doc} */ doc) => {
      const article = make("article", "doc");
      article.innerHTML = doc.html;
      return article;
    },
    {
      getItem: (slug) => sessionStorage.getItem(noteKey(slug)),
      setItem: (slug, value) => sessionStorage.setItem(noteKey(slug), value),
    },
  );
  /** The document on screen, if one is. */
  let reading = "";
  // Followed as it scrolls: once the reader is off the page it can't be asked.
  let top = 0;
  scroller.addEventListener("scroll", () => {
    top = scroller.scrollTop;
  }, { passive: true });

  /** Note how far down the page is. */
  const note = () => {
    if (reading) pages.leave(reading, scroller.isConnected ? scroller.scrollTop : top);
  };
  addEventListener("pagehide", note); // a reload, or leaving the site

  /** @param {string} slug @param {import("./render.js").Doc} doc */
  const render = (slug, doc) => {
    const kept = pages.open(slug, doc);
    scroller.replaceChildren(kept.page);
    scroller.scrollTop = top = kept.top;
    reading = slug;
    if (pageTitle) document.title = pageTitle(doc);
    minutes.textContent = barMinutes.textContent = `${doc.minutes} ${text.minutes}`;
    contents.toggleAttribute("disabled", doc.headings.length === 0);

    const lists = [side, menu].map((holder) => {
      const list = make("ol", "doc-outline");
      list.append(...doc.headings.map((h) => {
        const li = make("li");
        li.dataset.level = String(h.level);
        const button = make("button", "", h.text);
        button.addEventListener("click", () => {
          setMenu(false);
          scrollToHeading(h.id);
        });
        li.append(button);
        return li;
      }));
      holder.replaceChildren(list);
      return [...list.querySelectorAll("button")];
    });
    stopTracking = trackHeadings(scroller, doc.headings, (active) => {
      // Above the first section it is still the page itself.
      section.textContent = doc.headings[active]?.text ?? heading.textContent;
      for (const buttons of lists) {
        buttons.forEach((b, i) => (i === active ? b.setAttribute("aria-current", "location") : b.removeAttribute("aria-current")));
      }
      // Above the first section, the outline goes back to its start.
      keepInView(side, lists[0][Math.max(active, 0)]);
    });
  };

  /**
   * The row that switches between the documents under one tab, in place of the line
   * that names the section. Kept while moving inside it, so focus stays on it.
   * @param {import("./reader.js").ReaderDoc} main @param {string} slug
   */
  const showParts = (main, slug) => {
    const list = partsOf(main.slug);
    const several = list.length > 1;
    parts.hidden = barMinutes.hidden = !several;
    where.hidden = several;
    if (parts.dataset.of !== main.slug) {
      parts.dataset.of = main.slug;
      parts.setAttribute("aria-label", main.title ?? main.label);
      parts.replaceChildren(...list.map((d) => {
        const button = make("button", "", d.part ?? d.label);
        button.addEventListener("click", () => go(d.slug));
        return button;
      }));
    }
    list.forEach((d, i) => {
      if (d.slug === slug) parts.children[i].setAttribute("aria-current", "page");
      else parts.children[i].removeAttribute("aria-current");
    });
  };

  /** @type {import("./reader.js").Reader["show"]} */
  const show = async (slug) => {
    const entry = docs.find((d) => d.slug === slug) ?? docs[0];
    if (!entry) return;
    const mine = ++turn;
    stopTracking();
    stopTracking = () => {};
    setMenu(false);
    note();
    reading = "";
    const main = docs.find((d) => d.slug === entry.under) ?? entry;
    heading.textContent = main.title ?? main.label;
    showParts(main, entry.slug);
    for (const [s, tab] of tabs) {
      if (s === (main.slug)) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    if (typeof entry.doc !== "function") return render(entry.slug, entry.doc);

    section.textContent = minutes.textContent = barMinutes.textContent = "";
    side.replaceChildren();
    menu.replaceChildren();
    scroller.replaceChildren(make("p", "doc-status", text.loading));
    try {
      const doc = await entry.doc();
      if (mine === turn) render(entry.slug, doc);
    } catch (err) {
      console.error(err);
      if (mine !== turn) return; // another document was opened meanwhile
      const status = make("div", "doc-status", text.failed);
      status.setAttribute("role", "alert");
      const retry = make("button", "", text.retry);
      retry.addEventListener("click", () => void show(slug));
      status.append(retry);
      scroller.replaceChildren(status);
    }
  };

  root.classList.add("doc-reader");
  root.replaceChildren(bar, body, tray);
  void show(options.current ?? docs[0]?.slug ?? "");

  return {
    show,
    destroy() {
      note();
      removeEventListener("pagehide", note);
      turn++;
      stopTracking();
      root.removeEventListener("keydown", onKey);
      root.replaceChildren();
      root.classList.remove("doc-reader");
      document.title = titleBefore;
    },
  };
}
