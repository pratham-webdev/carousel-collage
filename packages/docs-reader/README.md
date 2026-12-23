# docs-reader

A documentation reader you drop in next to an app. Give it Markdown files and it gives you the whole screen: an outline that follows the scroll, your place kept in each document (also over a reload, for as long as the tab lives), callouts, pictures for light and dark mode, reading time, tabs between documents, and a second row of tabs for documents that belong together (`under`).

It is plain JavaScript with one dependency, [marked](https://marked.js.org), so it works in any framework or none.

## Without a build step

Copy this folder and a copy of marked next to your app, then make a page:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="docs-reader/reader.css">
<script type="importmap">{ "imports": { "marked": "./vendor/marked.esm.js" } }</script>
<style>body { margin: 0; font-family: system-ui; }</style>
<div id="docs" style="height: 100dvh"></div>
<script type="module">
  import { createReader } from "./docs-reader/reader.js";
  import { fromUrl } from "./docs-reader/load.js";

  createReader(document.getElementById("docs"), {
    home: { href: "/", label: "Back to the app" },
    docs: [
      { slug: "guide", label: "Guide", title: "How to use it", doc: fromUrl("guide.md") },
      { slug: "faq", label: "FAQ", doc: fromUrl("faq.md") },
    ],
  });
</script>
```

## With Vite

The documents are rendered while building, so the page ships no Markdown parser.

```ts
// vite.config.ts
import { docsReader } from "@pratham-webdev/docs-reader/vite";
export default { plugins: [docsReader()] };
```

```ts
import { createReader } from "@pratham-webdev/docs-reader";
import "@pratham-webdev/docs-reader/reader.css";
import guide from "./guide.md";

createReader(element, { docs: [{ slug: "guide", label: "Guide", doc: guide }] });
```

In React, `<DocsReader docs={DOCS} />` from `@pratham-webdev/docs-reader/react` does the same. For TypeScript, add `/// <reference types="@pratham-webdev/docs-reader/client" />` to any file in the project.

## Fit it to your app

- **Look:** set the `--doc-*` variables at the top of [`reader.css`](reader.css) on the reader or anything around it.
- **Theme:** it follows the device, or `data-theme="light"` or `"dark"` on `<html>`.
- **Routes:** pass `current` and `onNavigate`, and call `show(slug)` when your route changes.
- **Words:** `labels` replaces the reader's own text, to translate it.

All options are in [`reader.d.ts`](reader.d.ts).

## What you can write

Everything in GitHub Flavored Markdown, plus:

- **Callouts:** a quote that starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]`.
- **Light and dark pictures:** `![Alt](shot-*.webp)` loads `shot-light.webp` or `shot-dark.webp`.
- **Picture size:** `![Alt](shot.webp "560x1141")`, so the page doesn't jump as pictures load.
- **Front matter:** `key: value` lines between two `---` at the top end up in `doc.meta`.

The Vite plugin and `fromUrl` take options for the rest: `resolveUrl` rewrites links, `fences` draws a fenced block yourself (for diagrams or math), and `highlight` colours code. They are in [`render.d.ts`](render.d.ts), along with `renderDoc` for using the Markdown side alone.

## Text you didn't write

By default raw HTML shows as text, and links that aren't `http`, `https`, `mailto`, `tel` or relative are dropped. That holds only while `allowHtml` is off and your own `fences` and `highlight` functions escape what they are given. If you need raw HTML from other people, run the result through a sanitizer such as DOMPurify.
