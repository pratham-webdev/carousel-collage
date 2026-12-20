# Carousel Collage Template App: Plan

A personal app for making **seamless, swipeable carousel collages**: one long canvas that spans several Instagram slides and is exported as separate images. It uses the same kind of mechanics as SCRL but is a fresh build with its own templates and look. It does not copy SCRL's assets or branding.

---

## 1. What SCRL does (reference research)

SCRL ("Photo Collage Maker" by Appostrophe AB, iOS) is a freemium app built around these ideas:

| Feature | Notes |
|---|---|
| **Carousel / panorama canvas** | One wide canvas split into N slides. Photos can cross slide boundaries, so swiping looks continuous. |
| **Template library** | Hundreds of curated layouts, with new ones added regularly. The free tier gets only some of them. |
| **Slide count** | Up to 10 slides per project on the free tier, about 20 on paid. |
| **Freeform canvas** | Mix photos, stickers, overlays and text freely, not only in fixed frames. |
| **Media** | Photos and video in frames. Solid and gradient backgrounds. Background removal. |
| **Export** | Export one image per slide, export a panorama video that scrolls by itself, or post straight to Instagram or TikTok. |

**Takeaway for a personal version:** the core value is in three things: (1) a canvas that spans slides, (2) templates with photo frames, (3) export sliced into separate slides. Everything else is extra.

---

## 2. Goals and non-goals

**Goals (v1)**
- Pick a template, fill its frames with photos from the camera roll, adjust each photo (pan, zoom, rotate), add text, and export N full-resolution slide images.
- Make and save my own templates.
- Run on my phone without the App Store.
- Work offline, with all data stored on the device.

**Non-goals (for now)**
- Accounts, a backend, a template marketplace, payments.
- Posting directly to Instagram. Saving to the camera roll and posting by hand is enough. Instagram's API only allows publishing from Business/Creator accounts and needs a server.
- AI features such as background removal (possible later, see §9).

---

## 3. Recommended stack

**Build it as a PWA (installable web app).** It is the fastest way to get an app on my own phone: no Xcode, no developer account, no app review. Add it to the home screen and it behaves like a native app.

| Layer | Choice | Why |
|---|---|---|
| Framework | **React + TypeScript + Vite** | Fast development, large ecosystem |
| Canvas | **Konva.js** via `react-konva` | Built-in drag, transform, clip, layers and hit-testing; exports to canvas |
| State | **Zustand** (+ `zundo` for undo/redo) | Small; undo and redo are essential in an editor |
| Storage | **IndexedDB** via `idb-keyval` or Dexie | Saves projects and photo blobs on the device |
| Gestures | `@use-gesture/react` | Pinch-zoom and pan inside frames on touch screens |
| Export / share | Canvas `toBlob` + **Web Share API** (`navigator.share({ files })`) | On iOS this opens the share sheet, where "Save N images" goes to Photos |
| ZIP fallback | `fflate` | Desktop download of all slides at once |
| Video (later) | `MediaRecorder` on `canvas.captureStream()`, or `ffmpeg.wasm` | Panorama video that scrolls by itself |
| PWA | `vite-plugin-pwa` | Offline use and installation |
| Fonts | **Google Fonts**: a curated set bundled with `@fontsource/*`, plus the full library loaded on demand | Free, open-licensed (OFL/Apache) fonts that work offline. See §5.6 |

**Alternative:** use **Expo (React Native) + `@shopify/react-native-skia`** for a true native app, with better camera-roll access and saving straight to Photos. It costs more setup, and installing on iOS without TestFlight needs a developer account. Start with the PWA and switch only if it gets in the way.

---

## 4. Core concepts and data model

### Canvas geometry
- A project has `slideCount` (N) and a `slideAspect` (one slide's shape).
- Total canvas = `N × slideWidth` by `slideHeight`.
- **All template coordinates are normalized** (0–1) against the *whole* canvas. That way a template works at any export resolution.

| Preset | Slide px (export) | Use |
|---|---|---|
| Portrait 4:5 | 1080 × 1350 | Instagram feed (best default) |
| Square 1:1 | 1080 × 1080 | Classic feed |
| Story 9:16 | 1080 × 1920 | Stories/Reels covers |
| Grid 3:4 | 1080 × 1440 | Matches how the current Instagram profile grid crops |

### Template schema (JSON)

```ts
type Template = {
  id: string;
  name: string;
  tags: string[];                 // "travel", "minimal", "3-slide"…
  slideCount: number;             // 1–20
  aspect: "4:5" | "1:1" | "9:16" | "3:4";
  background: Background;
  elements: Element[];            // drawn in array order (z-index)
  thumbnail?: string;             // generated data URL
};

type Background =
  | { type: "solid"; color: string }
  | { type: "gradient"; stops: { offset: number; color: string }[]; angle: number }
  | { type: "image"; src: string; fit: "cover" | "contain" };

type Rect = { x: number; y: number; w: number; h: number; rotation: number }; // normalized to whole canvas

type Element =
  | { kind: "photoFrame"; id: string; rect: Rect;
      shape: "rect" | "rounded" | "circle" | "path";
      cornerRadius?: number; svgPath?: string;
      border?: { width: number; color: string };
      shadow?: { blur: number; offsetY: number; color: string };
      placeholderLabel?: string }
  | { kind: "text"; id: string; rect: Rect; text: string;
      font: FontRef; size: number; color: string; align: "left" | "center" | "right";
      letterSpacing?: number; lineHeight?: number }
  | { kind: "sticker" | "shape"; id: string; rect: Rect; src: string; opacity?: number };

// Google Fonts family, stored by name so templates stay portable
type FontRef = {
  family: string;               // e.g. "Playfair Display"
  weight: number;               // 100–900
  style: "normal" | "italic";
};
```

### Project (a filled template)

```ts
type Project = {
  id: string;
  templateId: string | null;     // null = blank/freeform
  template: Template;            // a copy, so later template edits don't break the project
  fills: Record<string /*frameId*/, PhotoFill>;
  updatedAt: number;
};

type PhotoFill = {
  photoId: string;               // key of the blob in IndexedDB
  // the photo's transform *inside* its frame:
  scale: number;                 // ≥ cover scale
  offsetX: number; offsetY: number;
  rotation: number;
  filter?: { brightness: number; contrast: number; saturation: number };
};
```

---

## 5. Screens and features

### 5.1 Home
- "New from template", "Blank canvas", plus a grid of recent projects (thumbnails from IndexedDB).

### 5.2 Template picker
- Filter by slide count (1–10) and aspect ratio. Search by tag.
- Live thumbnail preview, swipeable as a carousel to show how it will look on Instagram.

### 5.3 Editor (main screen)
- Horizontally scrollable canvas with **slide divider guides** (dashed lines) and slide numbers.
- **Seam warning:** highlight text that crosses a slide boundary, because a cut through a face or a word looks bad.
- Tap an empty frame → photo picker (`<input type="file" accept="image/*" multiple>`). Auto-fill: pick N photos and they fill the frames in order.
- Inside a frame: drag to pan, pinch to zoom, two-finger rotate, double-tap to reset. Swap photos between frames by long-press dragging.
- Add or edit text, stickers, background (solid, gradient, image).
- Add or remove slides. Elements keep their absolute position, and the canvas grows to the right.
- Undo/redo, plus a layer list (bring forward, send back, lock).
- **Preview mode:** a mock Instagram post with swipe and dot indicators.

### 5.4 Template editor (my own templates)
- Same canvas, but drop in empty **photo frames** instead of photos.
- Snap-to-grid, snap to slide edges and centers, smart guides, alignment and distribute tools.
- Save as a template. Export or import template JSON, so I can keep templates in this repo under `/templates/*.json` and they ship with the app.
- "Turn project into template": remove the photos and keep the layout.

### 5.5 Export
- Choose a resolution: 1080 px wide (Instagram native) or 2160 px (archive).
- Output: N JPEGs (quality 0.92) named `project-01.jpg … project-N.jpg`, shared through the share sheet, plus an optional full panorama PNG.
- Later: panorama video (MP4/WebM) that pans across the canvas, 1–2 s per slide.

### 5.6 Fonts (Google Fonts)

All text fonts come from the [Google Fonts](https://fonts.google.com) library. They are free and open-licensed (OFL or Apache 2.0), so they can be bundled in the app and used in exported images.

**Two tiers:**

1. **Bundled set (~25 families, works offline).** Installed from npm as `@fontsource/<family>` packages, which are the same Google Fonts files, self-hosted. Only the Latin subset and the weights I actually use (e.g. 400/700) are included, to keep the app small. Starter picks:
   - *Sans:* Inter, Montserrat, Poppins, DM Sans, Space Grotesk, Archivo
   - *Serif:* Playfair Display, DM Serif Display, Cormorant Garamond, Fraunces, Lora
   - *Display:* Bebas Neue, Anton, Abril Fatface, Syne, Unbounded
   - *Script and handwriting:* Caveat, Dancing Script, Pacifico, Homemade Apple, Satisfy
   - *Mono:* Space Mono, JetBrains Mono
2. **Full library (on demand, needs a network connection the first time).** A "More fonts" search in the font picker loads any family from the Google Fonts CSS2 API (`https://fonts.googleapis.com/css2?family=...&display=swap`). The service worker caches `fonts.googleapis.com` (CSS, stale-while-revalidate) and `fonts.gstatic.com` (font files, cache-first, 1 year), so after one use the font works offline too.
   - The family list for search comes from a JSON file in the repo (`src/fonts/google-fonts.json`: family, category, weights). A small script (`scripts/update-font-list.ts`) regenerates it from the Google Fonts Developer API. That API needs a free API key, used only at build time and kept out of the repo (`GOOGLE_FONTS_API_KEY` env var).

**Font picker UI:** each name is shown in its own typeface. Filter by category (sans, serif, display, handwriting, mono). Recently used fonts stay at the top. Weight and italic toggles show only what the family offers.

**Templates:** a template stores the family name, weight and style (`FontRef`). When a template or project opens, missing fonts are loaded first. If a font can't be loaded (offline and never cached), show a fallback font and a small warning on the text.

---

## 6. Key technical problems (and solutions)

1. **Canvas size limits on iOS Safari.** iOS limits a canvas to about **16.7 megapixels** in total and caps overall canvas memory. 10 slides × 1080×1350 = 14.6 MP, right at the edge, and 2× export breaks it.
   → **Render each slide separately at export time.** Use a Konva stage the size of one slide, offset by `-i × slideWidth`, render, `toBlob`, then release the canvas (set width and height to 0). Never build one giant canvas.

2. **Loading photos (EXIF, HEIC, size).**
   → Decode with `createImageBitmap(file, { imageOrientation: "from-image" })`. Safari decodes HEIC natively, so other browsers need `heic2any` only as a fallback.
   → Store the original blob for export, and use a downscaled preview (~2048 px long edge) while editing to keep it smooth.

3. **"Cover" fit and limits on pan and zoom inside a frame.** Minimum scale = `max(frameW / imgW, frameH / imgH)`. Clamp offsets so the frame never shows an empty edge. A rotated photo needs the bounding-box version of the same math.

4. **Clipping frame shapes.** Use a Konva `Group` with a `clipFunc` for rect, rounded, circle and SVG path. Draw borders as a separate stroke node above the clip.

5. **Seams.** Use full-precision float coordinates and render every slide from the same scene. Then the pixel columns at a slide boundary line up exactly across slides, so the swipe looks seamless.

6. **Same look on screen and in export.** The editor and the exporter share one render function `renderScene(project, scale)`. Fonts must be loaded before drawing, or Konva draws text in a fallback font and does not redraw it later. Before rendering, call `document.fonts.load(`${weight} ${style} 40px "${family}"`)` for every `FontRef` in the project, then redraw the layer. Do the same before export.

7. **Saving to Photos from the web.** `navigator.share({ files: [...] })` with `File` objects (JPEG) shows "Save N Images" on iOS. Keep it under 10 files per share call to be safe. Desktop falls back to a ZIP download.

8. **Storage.** IndexedDB can be evicted on iOS if the PWA goes unused. Call `navigator.storage.persist()`, and offer "Export project (.zip with JSON + photos)" as a backup.

---

## 7. Project structure

```
scrl-template-app/
├─ public/
│  └─ stickers/
├─ templates/                # built-in template JSON (version-controlled)
│  ├─ 3-slide-film-strip.json
│  └─ …
├─ src/
│  ├─ app/                   # routes: Home, Picker, Editor, TemplateEditor, Export
│  ├─ canvas/
│  │  ├─ renderScene.tsx     # shared by editor + exporter
│  │  ├─ PhotoFrame.tsx      # clip + pan/zoom/rotate
│  │  ├─ TextNode.tsx
│  │  ├─ SlideGuides.tsx
│  │  └─ snapping.ts
│  ├─ model/                 # types, schema validation (zod), migrations
│  ├─ store/                 # zustand stores + undo/redo
│  ├─ storage/               # IndexedDB: projects, photos, templates
│  ├─ export/                # slice → blobs, share, zip, video
│  ├─ fonts/                 # bundled @fontsource imports, google-fonts.json, loader + picker
│  └─ lib/                   # image decode/resize, math (cover fit, clamp)
├─ scripts/
│  └─ update-font-list.ts    # regenerates google-fonts.json (build-time API key)
├─ index.html
├─ vite.config.ts
└─ PLAN.md
```

---

## 8. Milestones

| # | Milestone | Done when |
|---|---|---|
| **M0** | Scaffolding | Vite + React + TS + Konva + PWA plugin. Deployed to GitHub Pages or Cloudflare Pages. Installable on my phone. |
| **M1** | Static canvas | Load a hard-coded 3-slide template. Show slide guides. Horizontal scroll. |
| **M2** | Photo frames | Pick photos, fill frames, pan, zoom and rotate with clamping. Rect, rounded and circle shapes. |
| **M3** | Export | Per-slide rendering at 1080 px. Share sheet on iOS, ZIP on desktop. Seams checked on Instagram. **First usable version.** |
| **M4** | Persistence | Projects and photos in IndexedDB. Home screen with recent projects. Undo/redo. |
| **M5** | Text and backgrounds | Text tool with the bundled Google Fonts set and the font picker. Solid and gradient backgrounds, stickers. |
| **M5b** | Full Google Fonts library | "More fonts" search, on-demand loading, service-worker caching, font list script. |
| **M6** | Template editor | Make, snap and save templates. Import and export JSON. Template picker with filters. |
| **M7** | Template library | Design 15–20 of my own templates (1, 2, 3, 4, 5, 10 slides; 4:5 and 1:1). |
| **M8** | Polish | Instagram preview mode, seam warnings, photo filters, auto-fill, project backup. |
| **M9** | Extras | Panorama video export, video in frames, background removal. |

---

## 9. Future ideas
- **Background removal** in the browser: `@imgly/background-removal` (WASM/ONNX). No server needed.
- **Video frames:** a `<video>` element as the Konva image source, exported with `ffmpeg.wasm`.
- **Smart auto-layout:** given N photos, generate a layout that balances portrait and landscape shots.
- **Profile-grid preview:** see how the first slide looks in the 3:4 profile grid.
- **Native app:** move the render core to Expo + Skia if the PWA limits get in the way.

---

## 10. Starter template ideas (originals to design)
1. **Film strip:** 3 slides, a run of equal frames with a black border and sprocket-hole stickers.
2. **Hero spill:** 2 slides, one large photo crossing the seam plus 2 small photos on slide 2.
3. **Staggered polaroids:** 4 slides, rotated white-bordered frames placed across each seam.
4. **Panorama + caption:** 3 slides, one full-bleed photo with a title in the middle of slide 1.
5. **Grid diary:** 5 slides, a 2×3 grid on each slide with date text.
6. **Circle spotlight:** 2 slides, a big circular frame centered on the seam.

---

## Sources
- [SCRL: Photo Collage Maker, App Store](https://apps.apple.com/us/app/scrl/id1289057196)
- [SCRL on screensdesign showcase](https://screensdesign.com/showcase/scrl-photo-collage-maker)
- [SCRL overview, itechguides](https://www.itechguides.com/products/scrl/)
- [Google Fonts](https://fonts.google.com) · [CSS2 API](https://developers.google.com/fonts/docs/css2) · [Developer API](https://developers.google.com/fonts/docs/developer_api) · [Fontsource](https://fontsource.org)
- [SCRL overview, positioniseverything](https://www.positioniseverything.net/tools/scrl/)
