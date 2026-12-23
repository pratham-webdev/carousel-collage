import { Marked } from "marked";

/**
 * Markdown to documentation. No DOM, no framework: the same function runs in a
 * build, in Node and in the browser. Options are described in render.d.ts.
 */

const CALLOUTS = { note: "Note", tip: "Tip", important: "Important", warning: "Warning", caution: "Caution" };
const MARKER = /^<p>\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|(?=<\/p>))/i;
const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const SIZE = /^(\d+)x(\d+)$/;
const SAFE_SCHEMES = new Set(["http", "https", "mailto", "tel"]);

/** @param {string} s */
export const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The words of rendered inline HTML, without tags or entities. @param {string} html */
const plainText = (html) =>
  html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** @param {string} html */
const countWords = (html) => plainText(html.replace(/></g, "> <")).split(/\s+/).filter(Boolean).length;

/** Relative addresses and a few known schemes; anything else (javascript:, data:) is refused. @param {string} url */
export function isSafeUrl(url) {
  // Browsers ignore control characters and spaces inside a scheme.
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.replace(/[\u0000-\u0020]/g, ""))?.[1];
  return scheme === undefined || SAFE_SCHEMES.has(scheme.toLowerCase());
}

/** GitHub-style id, with a number added when a heading repeats. @param {string} text @param {Set<string>} used */
function slugify(text, used) {
  const base = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s+/g, "-") || "section";
  let slug = base;
  for (let n = 1; used.has(slug); n++) slug = `${base}-${n}`;
  used.add(slug);
  return slug;
}

/** `key: value` lines between two `---`. Values are strings. @param {string} markdown */
function splitFrontMatter(markdown) {
  const block = FRONT_MATTER.exec(markdown);
  /** @type {Record<string, string>} */
  const meta = {};
  if (!block) return { meta, body: markdown };
  for (const line of block[1].split(/\r?\n/)) {
    const pair = /^([\w-]+):\s*(.*)$/.exec(line);
    if (pair) meta[pair[1]] = pair[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return { meta, body: markdown.slice(block[0].length) };
}

/** @type {typeof import("./render.js").renderDoc} */
export function renderDoc(markdown, options = {}) {
  const { allowHtml = false, idPrefix = "", resolveUrl = (url) => url, fences = {}, highlight, wordsPerMinute = 220 } = options;
  const { meta, body } = splitFrontMatter(markdown);
  /** @type {import("./render.js").Heading[]} */
  const headings = [];
  /** @type {Set<string>} */
  const used = new Set();
  let title = meta.title ?? "";
  let sawTitle = false;

  /** Put a heading in the outline and give back its id. */
  const addHeading = (/** @type {string} */ text, /** @type {{ level?: number, id?: string }} */ { level = 2, id } = {}) => {
    const unique = idPrefix + (id ? slugify(id, used) : slugify(text, used));
    headings.push({ id: unique, level, text });
    return unique;
  };

  let unreadWords = 0;
  /** Keep a fence's text out of the reading time. */
  const unread = (/** @type {string} */ html) => {
    unreadWords += countWords(html);
    return html;
  };

  const marked = new Marked({
    gfm: true,
    renderer: {
      html({ text }) {
        return allowHtml ? text : escapeHtml(text);
      },
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const text = plainText(html);
        // The first h1 names the document; it isn't a section of it.
        if (depth === 1 && !sawTitle) {
          sawTitle = true;
          title ||= text;
          return `<h1>${html}</h1>\n`;
        }
        const id = addHeading(text, { level: depth });
        return `<h${depth} id="${escapeHtml(id)}">${html}</h${depth}>\n`;
      },
      blockquote({ tokens }) {
        const html = this.parser.parse(tokens);
        const type = MARKER.exec(html)?.[1]?.toLowerCase();
        if (!type) return `<blockquote>\n${html}</blockquote>\n`;
        const rest = html.replace(MARKER, "<p>").replace(/^<p><\/p>\n?/, "");
        return `<div class="doc-callout doc-callout-${type}" role="note"><p class="doc-callout-title">${CALLOUTS[/** @type {keyof typeof CALLOUTS} */ (type)]}</p>${rest}</div>\n`;
      },
      code({ text, lang }) {
        const name = /^[\w+#.-]+/.exec(lang ?? "")?.[0] ?? "";
        if (Object.hasOwn(fences, name)) return fences[name](text, { heading: addHeading, unread });
        const inner = (name && highlight?.(text, name)) || escapeHtml(text);
        return `<pre tabindex="0"><code${name ? ` class="language-${escapeHtml(name)}"` : ""}>${inner}\n</code></pre>\n`;
      },
      table(token) {
        // Marked's own table, in a box that scrolls sideways on a phone.
        const row = (/** @type {typeof token.header} */ cells, /** @type {string} */ tag) =>
          `<tr>${cells.map((c, i) => {
            const align = token.align[i] ? ` style="text-align:${token.align[i]}"` : "";
            return `<${tag}${align}>${this.parser.parseInline(c.tokens)}</${tag}>`;
          }).join("")}</tr>\n`;
        return `<div class="doc-table" tabindex="0"><table><thead>${row(token.header, "th")}</thead><tbody>${token.rows.map((r) => row(r, "td")).join("")}</tbody></table></div>\n`;
      },
      link({ href, title: tip, tokens }) {
        const html = this.parser.parseInline(tokens);
        const url = resolveUrl(href, "link");
        if (!isSafeUrl(url)) return html;
        const outside = /^https?:/i.test(url) ? ' rel="noopener noreferrer"' : "";
        return `<a href="${escapeHtml(url)}"${tip ? ` title="${escapeHtml(tip)}"` : ""}${outside}>${html}</a>`;
      },
      image({ href, text, title: tip }) {
        const url = resolveUrl(href, "image");
        if (!isSafeUrl(url)) return escapeHtml(text);
        const size = SIZE.exec(tip ?? "");
        const extra = size ? ` width="${size[1]}" height="${size[2]}"` : tip ? ` title="${escapeHtml(tip)}"` : "";
        const img = (/** @type {string} */ src, cls = "") =>
          `<img${cls} src="${escapeHtml(src)}" alt="${escapeHtml(text)}"${extra} loading="lazy" decoding="async">`;
        if (!url.includes("*")) return img(url);
        return img(url.replace("*", "light"), ' class="doc-light"') + img(url.replace("*", "dark"), ' class="doc-dark"');
      },
    },
  });

  const html = /** @type {string} */ (marked.parse(body, { async: false }));
  const words = countWords(html) - unreadWords;
  return { title, meta, html, headings, words, minutes: Math.max(1, Math.round(words / wordsPerMinute)) };
}
