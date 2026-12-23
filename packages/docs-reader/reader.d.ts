import type { Doc } from "./render.js";

export type ReaderDoc = {
  /** Its name in addresses. */
  slug: string;
  /** One word or two, for the bar at the bottom. */
  label: string;
  /** The full name, for the bar at the top. Defaults to `label`. */
  title?: string;
  /** SVG markup, from your own code. See `icons`. */
  icon?: string;
  /** For a page inside another document: it gets no tab, and the back button leads to that document. */
  under?: { slug: string; href: string; label: string };
  /** A finished document, or a function that fetches one when it is opened (see `fromUrl`). */
  doc: Doc | (() => Doc | Promise<Doc>);
};

export type ReaderLink = { label: string; href: string; title?: string; icon?: string };

export type ReaderOptions = {
  docs: ReaderDoc[];
  /** The slug to open first. Defaults to the first document, also when it isn't found. */
  current?: string;
  /** Called when someone picks a document. Change your route, then call `show`. Without it the reader switches by itself. */
  onNavigate?: (slug: string) => void;
  /** Where the back button leads, except on a page `under` another. */
  home?: { href: string; label: string };
  /** Other pages to list next to the documents. */
  links?: ReaderLink[];
  /** The browser tab's title while a document is open. */
  pageTitle?: (doc: Doc) => string;
  /** The reader's own words, to translate them. */
  labels?: Partial<Record<"contents" | "minutes" | "loading" | "failed" | "retry", string>>;
};

export type Reader = {
  show: (slug: string) => Promise<void>;
  /** Empty the element and put the tab's title back. */
  destroy: () => void;
};

/** Fill `root` with a reader. `root` needs a size: give it a height, or put it in a sized parent. */
export function createReader(root: HTMLElement, options: ReaderOptions): Reader;

export const icons: Record<"back" | "contents" | "page" | "book" | "diagram" | "link", string>;
