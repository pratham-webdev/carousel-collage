# scrl-template-app

A personal PWA for making seamless, swipeable Instagram carousel collages: one long canvas split into slides, exported as separate images. See [PLAN.md](PLAN.md) for the full plan.

**Status:** M0–M2 are built: scaffolding, the carousel canvas, and photos with autosave. The first deploy to GitHub Pages is still pending (see Deploy below). You can start a project from the demo template, fill its frames with photos (auto-fill, then pan, pinch-zoom, rotate, double-tap to reset), and everything saves on the device. The home screen lists recent projects and can back up and restore everything as a .zip. Export arrives in M3.

## Develop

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

In the editor, the **FPS** button toggles the performance overlay: frame rate, worst frame time, layer draws per second, JS heap, and time to open.

## Deploy (GitHub Pages)

1. In the repository on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push or merge to `main`. The `Deploy to GitHub Pages` workflow builds with the right base path and publishes to `https://<user>.github.io/scrl-template-app/`.
3. On the Android phone, open that URL in Chrome, then **⋮ → Add to home screen / Install app**.

## Layout

```
src/
  app/        routes (Home is eager, the editor is lazy-loaded)
  canvas/     Konva stage, element rendering, slide guides, viewport math
  editor/     editor page (toolbar, shortcuts)
  model/      types (rpx units), geometry, schema migration
  store/      Zustand store with undo/redo (zundo)
  storage/    IndexedDB (Dexie): projects, photos, backup/restore
  photos/     photo import, preview cache
  workers/    image worker (decode, resize, encode)
  render/     render a slide to an image (thumbnails, export)
  perf/       dev performance overlay
templates/    bundled template JSON
scripts/      icon generation
```
