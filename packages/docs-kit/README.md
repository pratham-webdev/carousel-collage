# docs-kit

Turns Markdown into documentation: heading ids, an outline that follows the scroll, callouts, pictures with a light and a dark version, reading time and front matter. It has one dependency, [marked](https://marked.js.org), and needs no framework or build step.

| File | What it does | Needs |
| --- | --- | --- |
| `render.js` | Markdown in, HTML and headings out | marked |
| `vite.js` | `import doc from "./guide.md"`, rendered at build time | Vite |
| `outline.js` | tells you which section is being read | a browser |
| `react.js` | the same, as a hook | React |
| `docs.css` | styles, themed with `--doc-*` variables | |

## Use it with Vite

```ts
// vite.config.ts
import { docsKit } from "@pratham-webdev/docs-kit/vite";
export default { plugins: [docsKit()] };
```

```tsx
import "@pratham-webdev/docs-kit/docs.css";
import guide from "./guide.md";

<article className="doc" dangerouslySetInnerHTML={{ __html: guide.html }} />
```

For TypeScript, add `/// <reference types="@pratham-webdev/docs-kit/client" />` to any file in the project.

## Use it without a build step

Copy this folder and a copy of marked into the project, then map the name:

```html
<link rel="stylesheet" href="docs-kit/docs.css">
<script type="importmap">{ "imports": { "marked": "./vendor/marked.esm.js" } }</script>
<main id="scroller"><article id="out" class="doc"></article></main>
<script type="module">
  import { renderDoc } from "./docs-kit/render.js";
  import { trackHeadings } from "./docs-kit/outline.js";

  const doc = renderDoc(await (await fetch("guide.md")).text());
  document.getElementById("out").innerHTML = doc.html;
  trackHeadings(document.getElementById("scroller"), doc.headings, (i) => console.log(doc.headings[i]?.text));
</script>
```

## What you can write

Everything in GitHub Flavored Markdown, plus:

- **Callouts:** a quote that starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]`.
- **Light and dark pictures:** `![Alt](shot-*.webp)` loads `shot-light.webp` or `shot-dark.webp`.
- **Picture size:** `![Alt](shot.webp "560x1141")`, so the page doesn't jump as pictures load.
- **Front matter:** `key: value` lines between two `---` at the top end up in `doc.meta`.

## Options

`renderDoc(markdown, options)` and `docsKit(options)` take the same ones. They are described in [`render.d.ts`](render.d.ts).

- `resolveUrl` rewrites links and picture addresses.
- `fences` draws a fenced block yourself, for diagrams or math.
- `highlight` colours code.
- `allowHtml` keeps raw HTML.

## Text you didn't write

By default raw HTML shows as text, and links that aren't `http`, `https`, `mailto`, `tel` or relative are dropped. That holds only while `allowHtml` is off and your own `fences` and `highlight` functions escape what they are given. If you need raw HTML from other people, run the result through a sanitizer such as DOMPurify.
