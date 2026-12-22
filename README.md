# Carousel Collage

A personal PWA for making seamless, swipeable Instagram carousel collages: one long canvas split into slides, exported as separate images. See [PLAN.md](PLAN.md) for the full plan.

**Open the app: <https://pratham-webdev.github.io/carousel-collage/>** (made for Chrome on Android)

**Status:** M0–M8 are built: scaffolding, the carousel canvas, photos with autosave, export, "Make your own", text with 23 bundled Google Fonts, a template picker (13 templates, 7 of them single slides in 4:5, 1:1 and 9:16, plus your own, via ⋮ → Save as template), and a light and dark look that follows your phone (or pick one in the ⋯ menu), with every editing control in thumb reach: undo and redo sit by the dock, menus grow up out of the button that opened them, and the dock never holds more than five tools. You can start a project from the demo template, fill its frames with photos (auto-fill, then pan, pinch-zoom, rotate, double-tap to reset), and everything saves on the device. The home screen lists recent projects and can back up and restore everything as a .zip. **Export** renders every slide at 2160 px (2×) or 1080 px, then downloads them (one file per slide, or a .zip) or opens the Android share sheet. **Make your own** starts from 1–20 blank slides (black, white, cream, colours or gradients): add photos, then move, resize, rotate, crop, add borders, shadows and shapes, with snapping to slide edges, centres and other elements. **Text**: tap Text (or double-tap any text, including template titles) to type; open Font for the typeface, weight and italic, Style for size, line height, letter spacing and alignment (drag a slider or tap its number to type an exact value; the box widens by itself when bigger spacing or size would add a line), or Colour for the palette, colours taken from your photos, recent colours or any colour from the picker. Crop shows the whole photo dimmed outside the crop window, with shape presets and zoom/straighten sliders. Fonts are bundled and work offline; run `node scripts/gen-bundled-fonts.mjs` after changing the font list.

## Develop

Needs Node 26 (the version is in `.nvmrc`; `nvm use` picks it up).

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run typecheck
npm run build      # production build in dist/
npm run size       # bundle size budgets (PLAN.md §7.1)
npm run preview    # serve the production build
```

Lighthouse (mobile, throttled): `npx @lhci/cli@0.15 autorun` after `npm run build`. Set `CHROME_PATH` if Chrome isn't found.

Benchmark (PLAN.md §7.7): with the preview server running, `node bench/export-bench.cjs` imports 20 × 48 MP photos into a 10-slide project and times opening and exporting. Browser test hooks load only with `?debug` in the URL.

In the editor, the **FPS** button toggles the performance overlay: frame rate, worst frame time, layer draws per second, JS heap, and time to open.

## Deploy (GitHub Pages)

1. In the repository on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push or merge to `main`. The `Deploy to GitHub Pages` workflow builds with the right base path and publishes to <https://pratham-webdev.github.io/carousel-collage/>. In a fork, the address uses your own user and repository names.
3. On the Android phone, open that URL in Chrome, then **⋮ → Add to home screen / Install app**.

## Layout

```
src/
  app/        routes (Home is eager, the editor is lazy-loaded)
  canvas/     Konva stage, element rendering, slide guides, viewport math
  editor/     editor page (toolbar, shortcuts)
  docs/       the guide and article, shown with packages/docs-reader
  diagram/    "How this app works": the app's flows, drawn with React Flow
  model/      types (rpx units), geometry, schema migration
  store/      Zustand store with undo/redo (zundo)
  storage/    IndexedDB (Dexie): projects, photos, backup/restore
  photos/     photo import, preview cache
  workers/    image worker (decode, resize, encode)
  render/     render a slide to an image (thumbnails, export)
  perf/       dev performance overlay
  export/     export sheet, per-slide export, zip
templates/    bundled template JSON
content/      the guide and the article, in Markdown 
packages/     docs-reader: the documentation reader, made to drop into any app
bench/        export benchmark and its 10-slide fixture
scripts/      icon generation
```

## Licence

- Code: [MIT](LICENSE).
- Templates in [`templates/`](templates/): [CC BY 4.0](templates/LICENSE.md). Use and adapt them freely, with credit.
- The guide and article in [`content/`](content/): [CC BY 4.0](content/LICENSE.md).
- Bundled fonts keep their own licences (SIL Open Font License), as shipped in their Fontsource packages.
