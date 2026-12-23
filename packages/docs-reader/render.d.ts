export type Heading = { id: string; level: number; text: string };

export type Doc = {
  /** `title` from the front matter, else the first `#` heading, else "". */
  title: string;
  /** `key: value` lines from the front matter. */
  meta: Record<string, string>;
  html: string;
  /** Every heading after the title, in order. */
  headings: Heading[];
  words: number;
  /** Reading time, at least 1. */
  minutes: number;
};

export type FenceTools = {
  /** Add an outline entry and get its id, for the element it points at. Level 2 unless said. */
  heading: (text: string, at?: { level?: number; id?: string }) => string;
  /** Returns the HTML as it is and leaves its words out of the reading time: for what may never be opened. */
  unread: (html: string) => string;
};

export type RenderOptions = {
  /**
   * Keep raw HTML in the Markdown. Off by default: tags show as text. Turn it on
   * only for files you wrote, because it lets the text run scripts.
   */
  allowHtml?: boolean;
  /** Put before every heading id, when two documents share a page. */
  idPrefix?: string;
  /** Rewrite addresses, for example to turn `other.md` into a route. */
  resolveUrl?: (url: string, kind: "link" | "image") => string;
  /**
   * Draw a fenced block yourself, by language: `{ mermaid: (code) => html }`.
   * The result is used as it is, so escape anything that came from the text.
   * A block can put entries of its own in the outline with `tools.heading`.
   */
  fences?: Record<string, (code: string, tools: FenceTools) => string>;
  /** Colour a code block. Return HTML, or undefined to leave it plain. */
  highlight?: (code: string, lang: string) => string | undefined;
  /** Default 220. */
  wordsPerMinute?: number;
};

export function renderDoc(markdown: string, options?: RenderOptions): Doc;
export function escapeHtml(text: string): string;
/** True for relative addresses, http(s), mailto and tel. */
export function isSafeUrl(url: string): boolean;
