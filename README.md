# scrl-template-app

A personal PWA for making seamless, swipeable Instagram carousel collages: one long canvas split into slides, exported as separate images. See [PLAN.md](PLAN.md) for the full plan.

**Status:** M0 (scaffolding) and M1 (canvas and model) are built. The first deploy to GitHub Pages is still pending (see Deploy below). You can open the demo 3-slide template, scroll across the slides, drag elements, undo and redo, and add or remove slides. Photos arrive in M2.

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
  perf/       dev performance overlay
templates/    bundled template JSON
scripts/      icon generation
```
