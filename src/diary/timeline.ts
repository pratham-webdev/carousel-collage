/**
 * The diary's timeline, written in content/story.md as one ```timeline block and
 * turned into HTML while building (vite.config.ts). Each `===` line starts an entry:
 *
 *   === lead                      words above the timeline
 *   === day 23 December           a day heading
 *   === big <id> <name>           opens full screen: `title:`, `release:`, `time:`, then
 *                                 slides (`--- <label>`) and, after `+++`, closing facts
 *   === point <id>                unfolds in place: `title:`, `meta:`, then its words
 *   === release <id>              the same, for a release list: left out of the reading time
 *   === first                     where it began
 */
import { escapeHtml, renderDoc, type FenceTools } from "@pratham-webdev/docs-reader/render";

const PICTURE = /<img src="([^"]+)"[^>]*>/g;

/** Covers are wider than the other sketches and their words reach the edges, so their small versions keep the whole picture. */
function thumb(img: string) {
  const src = /src="([^"]+)"/.exec(img)![1];
  const name = src.split("/").at(-1)!;
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(img) ?? [];
  const width = name.startsWith("cover-") ? Math.round((112 * Number(w)) / Number(h)) : 168;
  return `<img src="docs/diary/thumb/${name}" alt="" width="${width}" height="112" loading="lazy" decoding="async">`;
}

const svg = (name: string, path: string) =>
  `<svg class="diary-${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const OPEN = svg("go", "m9 18 6-6-6-6");
const MORE = svg("more", "m6 9 6 6 6-6");
const PREVIOUS = svg("previous", "m15 18-6-6 6-6");
const NEXT = svg("next", "m9 18 6-6-6-6");
const CLOSE = svg("close", "M18 6 6 18M6 6l12 12");

const words = (markdown: string) => renderDoc(markdown).html;

/**
 * The title, with the icon tied to the end of its last word, so a line never starts
 * with it. Only the last few letters are tied: a long word can still break at large text.
 */
function titled(title: string, icon: string) {
  const at = Math.max(title.lastIndexOf(" ") + 1, title.length - 4);
  return `${escapeHtml(title.slice(0, at))}<span class="diary-last">${escapeHtml(title.slice(at))}${icon}</span>`;
}

/** `**bold**` and nothing else, for the short line under a title. */
const meta = (text: string) => escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

/** `key: value` lines up to the first blank one, and the rest. */
function fields(block: string) {
  const lines = block.split("\n");
  const set: Record<string, string> = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const pair = /^(\w+): (.*)$/.exec(lines[i]);
    if (!pair) break;
    set[pair[1]] = pair[2];
  }
  return { set, rest: lines.slice(i).join("\n").trim() };
}

/** A slide: its picture across the screen, what it shows, and what was said about it. */
function slide(label: string, markdown: string) {
  const html = words(markdown);
  const lead = /^<p>(<img [^>]+>)<\/p>\n(?:<p><em>(.*?)<\/em><\/p>\n)?/.exec(html);
  const rest = lead ? html.slice(lead[0].length) : html;
  const name = `<b>${escapeHtml(label)}</b>`;
  // Quotes on their own are shown large; a story section keeps the look of the page.
  const onlyQuotes = !lead && rest.replace(/<blockquote>[\s\S]*?<\/blockquote>\n?/g, "") === "";
  if (onlyQuotes) {
    const long = rest.replace(/<[^>]+>/g, "").length > 130 ? " diary-long" : "";
    return `<div class="diary-say${long}">${rest}</div><p class="diary-label">${name}</p>`;
  }
  const picture = lead ? zoomable(lead[1]) : "";
  const caption = lead?.[2] ? `. ${lead[2]}` : "";
  const quoted = rest.replace(PICTURE, (img) => zoomable(img));
  return `${picture}<div class="diary-words"><p class="diary-label">${name}${caption}</p>${quoted}</div>`;
}

const zoomable = (img: string) =>
  `<button type="button" class="diary-zoom" aria-pressed="false">${img}</button>`;

function big(head: string, body: string, { heading, unread }: FenceTools) {
  const [id, ...rest] = head.split(" ");
  const name = rest.join(" ");
  const [main, closing = ""] = body.split(/^\+\+\+$/m);
  const [top, ...parts] = main.split(/^--- /m);
  const { set } = fields(top.trim());
  const slides = parts.map((part) => {
    const [label, ...lines] = part.split("\n");
    return { label, markdown: lines.join("\n").trim() };
  });

  // The words of the headline, without its quote marks and the sign of a cut.
  const said = set.title.replace(/^[“"…]+|[”"…]+$/g, "");
  const headline = slides.findIndex((s) => s.markdown.split("\n").some((l) => l.startsWith(">") && l.includes(said)));
  if (headline < 0) throw new Error(`diary: no slide of "${name}" holds its headline: ${set.title}`);

  const thumbs = slides.flatMap((s, i) => {
    const img = [...words(s.markdown).matchAll(PICTURE)].at(-1)?.[0];
    return img ? `<span data-slide="${i}">${thumb(img)}</span>` : [];
  });

  const anchor = heading(name, { id });
  const line = `<b>${escapeHtml(name)}</b>, release ${escapeHtml(set.release)}${set.time ? `<br>${escapeHtml(set.time)}` : ""}`;
  const n = slides.length;
  const track = slides.map((s, i) =>
    `<div class="diary-slide" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${n}"><div>` +
    slide(s.label, s.markdown) +
    (i === n - 1 && closing.trim() ? `<div class="diary-closing">${words(closing.trim())}</div>` : "") +
    `</div></div>`);

  return `<div class="diary-point diary-big" id="${anchor}">
<button type="button" class="diary-open" data-slide="${headline}" aria-haspopup="dialog">
<span class="diary-title">${titled(set.title, OPEN)}</span>
<span class="diary-meta">${line}</span>
${thumbs.length ? `<span class="diary-thumbs">${thumbs.join("")}</span>` : ""}
</button>
${unread(`<dialog class="diary-viewer" aria-labelledby="${anchor}-name">
<div class="diary-head"><h2 id="${anchor}-name">${escapeHtml(name)}</h2><span class="diary-count" aria-hidden="true">1/${n}</span></div>
<div class="diary-track" tabindex="0" role="group" aria-label="Slides">${track.join("")}</div>
<p class="diary-status" role="status"></p>
<div class="diary-nav">
<form method="dialog"><button aria-label="Close" autofocus>${CLOSE}</button></form>
<button type="button" data-step="-1" aria-label="Previous">${PREVIOUS}</button>
<span class="diary-dots" aria-hidden="true">${slides.map((_, i) => (i ? "<i></i>" : '<i class="on"></i>')).join("")}</span>
<button type="button" data-step="1" aria-label="Next">${NEXT}</button>
</div>
</dialog>`)}
</div>`;
}

function point(id: string, body: string, folded = (html: string) => html) {
  const { set, rest } = fields(body);
  return `<details class="diary-point" id="${escapeHtml(id)}">
<summary><span class="diary-title">${titled(set.title, MORE)}</span>${set.meta ? `<span class="diary-meta">${meta(set.meta)}</span>` : ""}</summary>
${folded(`<div class="diary-body">${words(rest)}</div>`)}
</details>`;
}

export function timeline(code: string, tools: FenceTools) {
  const entries = code.split(/^=== /m).filter((entry) => entry.trim());
  const html = entries.map((entry) => {
    const [first, ...lines] = entry.split("\n");
    const [kind, ...args] = first.trim().split(" ");
    const head = args.join(" ");
    const body = lines.join("\n").trim();
    if (kind === "lead") return `<div class="diary-lead">${words(body)}</div>`;
    if (kind === "day") return `<h2 class="diary-day">${escapeHtml(head)}</h2>`;
    if (kind === "big") return big(head, body, tools);
    if (kind === "point") return point(head, body);
    if (kind === "release") return point(head, body, tools.unread);
    if (kind === "first") {
      const { set } = fields(body);
      return `<div class="diary-point diary-first"><p class="diary-title">${escapeHtml(set.title)}</p><p class="diary-meta">${meta(set.meta)}</p></div>`;
    }
    throw new Error(`diary: unknown entry "${kind}"`);
  });
  return `<div class="diary">${html.join("\n")}</div>`;
}
