# Carousel Collage

Make one wide picture, split it into slides, and post it as a seamless Instagram carousel. It's free, with no ads and no account, and your photos never leave your device.

**[Open the app](https://pratham-webdev.github.io/carousel-collage/)** (made for Chrome on Android, and works in desktop browsers)

![Three slides side by side, with photos that run across the gaps between them](public/docs/cover.webp)

## What it does

- **Templates:** 16 layouts for one or several slides. Fill the frames with photos and change the words. You can save your own layouts too.
- **Make your own:** 1 to 20 blank slides for photos, text and shapes, with snapping to edges and centres.
- **Your own touches:** add text, shapes and photos to any template; rectangles, rounded corners, ovals, arches and the letters of a text hold photos.
- **Film looks:** Reel, Bold, Deep, Faded, Flash, Sunburn and Home movie, in film colour with grain, leaks and a date stamp, chosen for each photo.
- **Arrange:** hold and draw a box to select several items, then move, resize, line up or space them together. Group what belongs together, and lock what should stay put. While you drag, lines show when things line up and when the gaps between them are equal.
- **Same look:** copy the style of one item to others with a tap each, and make anything see-through.
- **Layers:** everything on a slide in one list, to pick what is hidden and, in your own layouts, to change the order. A group opens to show its items.
- **Text:** 26 fonts that work offline, and colours picked from your photos or kept from your own picks in that carousel.
- **Export:** all the slides or just some, as JPEGs 2160 or 1080 px wide: separate files, a .zip, or straight to the share sheet.
- **On your device:** projects save by themselves and work without a connection. Back up everything as one .zip.

To install it, open it in Chrome and choose **⋮ → Add to Home screen**.

Read more in the app: [how to use it](https://pratham-webdev.github.io/carousel-collage/#/docs/guide), [how it works](https://pratham-webdev.github.io/carousel-collage/#/how-it-works) and [the development diary](https://pratham-webdev.github.io/carousel-collage/#/docs/story).

## Develop

You need Node 26 (`nvm use` picks it up from `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run typecheck` | Type check |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serves that build on port 4173 |
| `npm run size` | Checks the bundle against its size limits |
| `npm run icons` | Makes the app icons again from the SVG |

These need the preview server running and Playwright with Chromium:

| Command | What it does |
| --- | --- |
| `node scripts/check-tray.cjs` | Checks the editor's menus and their reach |
| `node scripts/check-editing.cjs` | Checks saving, undo, swapping, projects and the picker |
| `node scripts/check-layers.cjs` | Checks the Layers list: selecting, reordering and scrolling by touch |
| `node scripts/check-arrange.cjs` | Checks selecting several items, Align and Lock by touch and mouse |
| `node scripts/check-groups.cjs` | Checks groups, equal gaps, copying a style and opacity by touch |
| `node scripts/check-film.cjs` | Checks the film looks, on screen and in exports (add `1/3`, `2/3` or `3/3` to split it) |
| `node scripts/check-export.cjs` | Checks the export preview, sharing, saving and the edge warnings |
| `node scripts/check-zoom.cjs` | Checks zooming the canvas |
| `node scripts/check-level.cjs` | Checks that photos stay level while pinching |
| `node scripts/check-photos.cjs` | Checks photos in text, and filling many frames at once |
| `node scripts/check-templates.cjs` | Checks your own touches in templates, and photos in shapes |
| `node scripts/shoot-docs.cjs` | Retakes the guide's pictures |
| `node scripts/shoot-featured.cjs` | Redraws the template previews on the home screen |
| `node bench/export-bench.cjs` | Times opening and exporting with 20 large photos |

Run `node scripts/gen-bundled-fonts.mjs` after changing the font list. To see frame rate and memory while editing, turn on **Settings → Performance overlay**.

It's built with React, TypeScript, Vite, Konva, Zustand and Dexie. [PLAN.md](PLAN.md) explains the design and the reasons behind it.

## Where things are

```
src/
  app/        pages: Home, Templates, Make your own
  editor/     the editor page, its menus and autosave
  canvas/     the canvas: elements, selection, snapping
  model/      data types, geometry, checks on stored data
  store/      editor state, undo and redo
  storage/    projects, photos and backups in IndexedDB
  photos/     photo import and preview cache
  workers/    decodes and resizes photos off the main thread
  render/     draws slides to images
  export/     the export preview, edge warnings, JPEGs and .zip
  fonts/      the font list and loading
  docs/       shows the guide and the article
  diagram/    "How it works", drawn with React Flow
  ui/         shared pieces: sheets, theme, haptics
  lib/        small helpers: colour, dates, downloads
  perf/       the performance overlay
templates/    the bundled layouts, as JSON
content/      the guide and the article, in Markdown
packages/     docs-reader, a documentation reader for any web app
scripts/      browser checks, and the tools that make pictures and icons
bench/        the export benchmark and its test project
```

## Deploy your own

1. Fork the repo, then choose **Settings → Pages → Source: GitHub Actions**.
2. Push to `main`. The workflow builds the app and puts it at `https://<your-name>.github.io/<repo>/`.

## Licence

- Code: [MIT](LICENSE)
- The film colour tables in `src/photos/tables/` are **not MIT**: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They are derived from [spektrafilm](https://github.com/andreavolpato/spektrafilm) by Andrea Volpato; see [what was changed](src/photos/tables/NOTICE.md) and [the licence](src/photos/tables/LICENSE.txt). `scripts/bake-film-tables.mjs` makes them.
- [Templates](templates/LICENSE.md), and the [guide and article](content/LICENSE.md): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use and adapt them, with credit.
- Sample photos in the template previews: [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/), by [the people credited here](templates/samples/README.md)
- Fonts: their own licences, the SIL Open Font License or Apache 2.0
