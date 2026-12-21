# Carousel Collage Template App: Plan

A personal app for making **seamless, swipeable carousel collages**: one long canvas that spans several Instagram slides and is exported as separate images. It uses the same kind of mechanics as SCRL but is a fresh build with its own templates and look. It does not copy SCRL's assets or branding.

**Target devices:** Chrome on Android, plus a desktop browser. iOS/Safari is out of scope.

---

## 1. What SCRL does (reference research)

SCRL ("Photo Collage Maker" by Appostrophe AB, iOS) is a freemium app built around these ideas:

| Feature | Notes |
|---|---|
| **Carousel / panorama canvas** | One wide canvas split into N slides. Photos can cross slide boundaries, so swiping looks continuous. |
| **Template library** | Hundreds of curated layouts, with new ones added regularly. |
| **Make your own** | A blank canvas (for example black or white) where you place photos freely and add text, stickers and shapes. |
| **Slide count** | Up to about 20 slides. The free tier is limited to 10. |
| **Media** | Photos and video. Solid and gradient backgrounds. Background removal. *(This app: photos only.)* |
| **Export** | One image per slide, a panorama video that scrolls by itself, or posting straight to Instagram or TikTok. |

**Takeaway for a personal version:** the core is (1) a canvas that spans slides, (2) two ways to fill it: **templates with photo frames** and a **freeform "make your own" canvas**, and (3) export sliced into separate slides.

---

## 2. Goals and non-goals

**Goals (v1)**
- **Templates:** pick a template, fill its frames with photos, adjust each photo (pan, zoom, rotate), and edit the text.
- **Make your own:** start from a blank black, white or coloured canvas. Drop photos anywhere, then move, resize, rotate and crop them. Add text, stickers and shapes.
- Export N slide images at **2× resolution by default** (2160 px wide).
- Make and save my own templates, including turning a freeform project into a template.
- Install on my Android phone as a PWA. Works offline, with all data on the device.

**Non-goals (for now)**
- iOS/Safari support.
- Accounts, a backend, a template marketplace, payments.
- Posting directly to Instagram. The Instagram publishing API needs a Business/Creator account and a server. Sharing or downloading the images and posting by hand is enough.
- Video of any kind: no video in frames and no panorama-video export. Photos only.
- AI features such as background removal (possible later, see §10).

---

## 3. Recommended stack

**Build it as a PWA (installable web app)**, targeting Chrome. On Android, "Install app" puts it on the home screen with no Play Store.

| Layer | Choice | Why |
|---|---|---|
| Framework | **React + TypeScript + Vite** | Fast development, large ecosystem |
| Canvas | **Konva.js** via `react-konva` | Built-in drag, transform (`Transformer`), clip, layers and hit-testing |
| State | **Zustand** (+ `zundo` for undo/redo) | Small. Undo is built into the store from day one |
| Storage | **IndexedDB** via Dexie | Projects, photo blobs, cached font files |
| Gestures | `@use-gesture/react` | Pinch-zoom and pan inside frames on touch screens |
| Export | Canvas `toBlob` → download, and Web Share (`navigator.share({ files })`) | Download saves to the phone's Downloads (visible in Google Photos). Share sends to Instagram or another app |
| ZIP | `fflate` | "Download all as .zip" on desktop, and project backups |
| Workers | Web Workers + `comlink` | Image decoding, preview generation and JPEG encoding off the main thread (§7) |
| PWA | `vite-plugin-pwa` | Offline use and installation |
| Fonts | **Google Fonts** via Fontsource: a bundled set plus the full library, downloaded once when first used | See §5.6 |
| Hosting | GitHub Pages or Cloudflare Pages | Static, free, HTTPS (needed for a PWA) |

**Alternative:** Expo (React Native) + `@shopify/react-native-skia` for a native Android app, if the PWA ever gets in the way.

---

## 4. Core concepts and data model

### Units: one fixed reference size

**All sizes and positions are in reference pixels (rpx) on a slide 1080 rpx wide.** One unit is used for x and y, so a frame with `w == h` really is square and rotation does not distort shapes.

- Slide size in rpx: `1080 × slideHeight` (from the aspect preset below).
- Canvas size in rpx: `slideCount × 1080` by `slideHeight`. **Adding a slide just widens the canvas to the right; nothing moves or stretches.** Removing a slide warns if any element would be cut off.
- Rendering multiplies everything by one scalar: the screen zoom in the editor, `1` for 1× export, `2` for 2× export.
- Changing the aspect ratio later keeps the x positions and offers "keep centred vertically" or "keep top-aligned".

| Preset | Slide (rpx = 1×) | 2× export (default) | Use |
|---|---|---|---|
| Portrait 4:5 | 1080 × 1350 | 2160 × 2700 | Instagram feed (best default) |
| Grid 3:4 | 1080 × 1440 | 2160 × 2880 | Matches the current profile-grid crop |
| Square 1:1 | 1080 × 1080 | 2160 × 2160 | Classic feed |
| Story 9:16 | 1080 × 1920 | 2160 × 3840 | Stories/Reels covers |

Instagram downsizes uploads to about 1080 px wide. 2× gives sharper results after its compression and leaves a high-resolution archive copy. 1× is an export option.

**Slide count: 1–20 everywhere** (Instagram's carousel limit), in the schema, the picker filter and export.

### Template schema (JSON)

```ts
type Template = {
  schemaVersion: 1;
  id: string;
  name: string;
  tags: string[];                     // "travel", "minimal", "3-slide"…
  slideCount: number;                 // 1–20
  aspect: "4:5" | "3:4" | "1:1" | "9:16";
  background: Background;
  elements: Element[];                // drawn in array order (z-index)
  // no embedded thumbnail: generated at runtime and cached in IndexedDB
};

type Background =
  | { type: "solid"; color: string }  // black/white presets for "make your own"
  | { type: "gradient"; stops: { offset: number; color: string }[]; angle: number }
  | { type: "image"; asset: AssetRef; fit: "cover" | "contain" };

// Bundled file (in the repo) or user blob (in IndexedDB)
type AssetRef = { kind: "bundled"; path: string } | { kind: "blob"; blobId: string };

type Box = { x: number; y: number; w: number; h: number; rotation: number }; // rpx, degrees

type FontRef = { family: string; weight: number; style: "normal" | "italic" }; // Google Fonts family

type Element =
  | { kind: "photoFrame"; id: string; box: Box;          // empty slot, filled per project
      shape: "rect" | "rounded" | "circle" | "path";
      cornerRadius?: number; svgPath?: string;            // rpx
      border?: { width: number; color: string };
      shadow?: { blur: number; offsetY: number; color: string } }
  | { kind: "photo"; id: string; box: Box;                // freeform photo, placed directly
      blobId: string;
      fit: { zoom: number; offsetX: number; offsetY: number; rotation: number }; // same as a frame fill: the box is the crop window
      cornerRadius?: number;
      border?: { width: number; color: string };
      shadow?: { blur: number; offsetY: number; color: string } }
  | { kind: "text"; id: string; box: Box; text: string;
      font: FontRef; size: number;                        // rpx
      color: string; align: "left" | "center" | "right";
      letterSpacing?: number; lineHeight?: number }       // rpx, multiplier
  | { kind: "sticker"; id: string; box: Box; asset: AssetRef; opacity?: number }
  | { kind: "shape"; id: string; box: Box; shape: "rect" | "ellipse" | "line";
      fill?: string; stroke?: { width: number; color: string } };
```

A `photo` element is only used in projects. Saving a project as a template turns each `photo` into an empty `photoFrame` with the same box.

### Project

```ts
type Project = {
  schemaVersion: 1;
  id: string;
  mode: "template" | "freeform";
  templateId: string | null;          // null for freeform
  doc: Template;                      // the project's own copy of the layout, freely editable
  fills: Record<string /*frameId*/, PhotoFill>;
  updatedAt: number;
};

type PhotoFill = {
  blobId: string;
  zoom: number;                       // multiplier on the minimum "cover" scale, ≥ 1
  offsetX: number; offsetY: number;   // fractions of the frame size
  rotation: number;                   // degrees
  filter?: { brightness: number; contrast: number; saturation: number };
};
```

Templates and projects are loaded through `migrate(json)`, which upgrades older `schemaVersion`s.

---

## 5. Screens and features

### 5.1 Home
- **"Templates"**, **"Make your own"** and a grid of recent projects (thumbnails from IndexedDB).

### 5.2 Template picker
- Filter by slide count and aspect ratio. Search by tag.
- Thumbnail preview, swipeable like an Instagram carousel.

### 5.3 Editor (shared by both modes)
- **Large-stage pattern:** the Konva stage is the size of the screen, and scrolling moves the scene. The stage is never as wide as the whole canvas. `Konva.pixelRatio` is capped at 2, which keeps memory in check on mid-range Android phones.
- **Slide divider guides** (dashed lines) and slide numbers.
- **Seam warning:** highlight text, and faces in photos (later), that a slide boundary cuts through. Photos and frames crossing seams are expected and not flagged.
- **Template mode:** tap an empty frame to pick a photo. Auto-fill: pick N photos and they fill the frames in order. Inside a frame: drag to pan, pinch to zoom, two-finger rotate, double-tap to reset. Long-press and drag to swap photos between frames.
- **Freeform mode ("make your own"):**
  - Start: choose slide count, aspect, and background (**Black**, **White**, any colour, gradient or image).
  - "Add photos": pick several, and they land side by side across the slides at a sensible size.
  - Each photo: move, resize, rotate (Konva `Transformer`), crop, border, shadow, duplicate, delete. Crop mode reuses the frame gesture code: the box is the crop window, and you pan, pinch or scroll the photo inside it (double-click or the Crop button to enter, Done or Esc to leave).
  - Add text, stickers and shapes (lines, rectangles, ellipses).
  - Snap to slide edges and centres, and to other elements' edges.
- Both modes: layer list (forward, back, lock), add or remove slides, change background.
- **Phone first:** a bottom bar of icon-over-label tools (Lucide icons, 56 px tall, thumb-reachable), a compact top bar with a ⋮ menu (slides, Save as template, performance overlay). Resizing **keeps the aspect ratio by default** (corner handles only); a Ratio lock toggle frees it. Two-finger pinch on the selected element resizes and rotates it. Handles have 44 px touch targets. While typing, the page shrinks above the keyboard (`interactive-widget=resizes-content`) and the canvas zooms to the text.
- **Drop-up panels** rise from the bottom bar and keep the edited element in view above them: **Colour** (recent colours, a 28-colour palette, hex field, system picker), **Text style** (font, weight, italic, size, line height, letter spacing, alignment) and **Crop** (shape presets Original/1:1/4:5/3:4/16:9/9:16, zoom and straighten sliders). While cropping, the whole photo shows dimmed outside the crop window and the view zooms to the photo. Each slider drag is one undo step.
- **Undo/redo:** one step per gesture (a whole pinch or drag is one step, not one per frame). Undo history stores blob IDs only, never photo data.
- **Preview mode:** a mock Instagram post with swipe and dot indicators.

### 5.4 Template editor
- Same canvas, placing empty **photo frames** plus text, stickers and shapes. Snap to slide edges, centres and a grid.
- Save as template. Import and export template JSON, so templates live in this repo under `/templates/*.json` and ship with the app.
- "Save as template" from any project, including freeform: photos become empty frames.

### 5.5 Export
- **Resolution: 2× (2160 px wide) by default**, or 1× (1080 px).
- **Two steps.** Web Share only works straight after a tap, and rendering takes time:
  1. **"Render"** renders the slides one at a time into JPEG blobs (quality 0.92), with a progress bar.
  2. Then pick one:
     - **"Download all":** saves `name-01.jpg … name-NN.jpg` to Downloads, where they appear in Google Photos and Gallery. On desktop, a single .zip.
     - **"Share":** `navigator.share({ files })` opens the Android share sheet, for example to Instagram. Check that `navigator.canShare({ files })` is true first. If one share fails, send batches of up to 10.
- Files are zero-padded and numbered, so they sort in slide order when picked in Instagram.
- Optional (not built yet): the full panorama as one PNG.

### 5.6 Fonts (Google Fonts)

All text fonts come from the [Google Fonts](https://fonts.google.com) library, through [Fontsource](https://fontsource.org), which repackages Google Fonts for self-hosting. Almost all are OFL or Apache 2.0. A few, such as Ubuntu, use the Ubuntu Font Licence. All of them can be used in images you post.

**Two tiers:**

1. **Bundled set (23 families, works offline from the first launch).** `@fontsource-variable/<family>` where a variable version exists (one file covers every weight), otherwise `@fontsource/<family>`; Latin subset only. `scripts/gen-bundled-fonts.mjs` generates `src/fonts/bundled.ts` from the installed packages. The 49 files add about 1.2 MB to the service-worker precache (2.1 MB in all) but load into a page only when a text element uses them. Each family includes **every weight it offers, up to a cap** (for example 300–900 for variable fonts), so the weight picker matches what is really there. Starter picks:
   - *Sans:* Inter, Montserrat, Poppins, DM Sans, Space Grotesk, Archivo
   - *Serif:* Playfair Display, DM Serif Display, Cormorant Garamond, Fraunces, Lora
   - *Display:* Bebas Neue, Anton, Abril Fatface, Syne, Unbounded
   - *Script and handwriting:* Caveat, Dancing Script, Pacifico, Homemade Apple, Satisfy
   - *Mono:* Space Mono, JetBrains Mono
2. **Full library (downloaded once, the first time it is used).**
   - The family list (name, category, weights) comes from the **Fontsource API** (`api.fontsource.org/v1/fonts`), which **needs no API key**. A script (`scripts/update-font-list.ts`) saves it to `src/fonts/font-list.json` at build time, so search works offline.
   - When a font is first picked, the app downloads its woff2 files (Latin subset, the chosen weight) from Fontsource's CDN, **stores them in IndexedDB**, and registers them with the `FontFace` API. From then on it always works offline, and no further requests are made for that font.
   - This avoids relying on a service-worker cache that can be cleared, and avoids loading Google's CSS2 stylesheet. The font CDN only sees one request per font.

**Loading rules:**
- Before rendering a project (editor or export), load every `FontRef` in it, then check with `document.fonts.check(...)`. `document.fonts.load()` resolves with an empty array, not an error, when a font is missing, so its result can't be trusted on its own.
- If a font is unavailable (offline and never downloaded), draw a fallback font and show a warning icon on the text node.

**Font picker UI:** each name is shown in its own typeface, loaded as its row scrolls into view (the bundled files are local, so no preview images are needed). Filter by category. Recently used fonts stay at the top. Weight and italic toggles show only what the family offers.

### 5.7 Visual design: "Studio" (M7)

The app is a pocket photo studio for making carousels on a phone. The photos are the colour; the interface is the quiet, expensive room they hang in. Today's UI (near-black panels, one hot-pink accent, system font, full-width bars) works but looks like every dark editor. M7 gives it its own identity.

**Direction.** A neutral graphite studio wall, the 18 % grey photographers judge colour against, so the user's photos read true. The controls float over the canvas as frosted islands instead of bars bolted to the screen edges. One champagne accent, used like the light catching a camera's metal, only for what is selected or what saves work.

**Colour tokens**

| Token | Hex | Role |
|---|---|---|
| `studio` | `#2F2E33` | The wall around the canvas (neutral graphite, not black) |
| `glass` | `rgba(40,39,44,0.74)` + `blur(24px)` | Floating dock, drop-ups, top bar. Graphite rather than a white tint: white glass washed out over light slides and lost contrast. |
| `paper` | `#F5F3EF` | Primary text and icons |
| `pencil` | `#ABA69E` | Secondary text, disabled at 40 % |
| `champagne` | `#E7CF9F` | The one accent: selection, active tool, primary action (dark `#1F1C17` text on it) |
| `signal` | `#FF6B5E` | Delete and errors only |

Selection handles and snap guides switch from blue to champagne so the canvas and the chrome speak one language.

**Type.** Two families from Google Fonts, self-hosted through Fontsource like the text fonts (§5.6):
- **Instrument Sans** (variable, with width axis) for all UI. Tabular figures for slider values instead of the current monospace. Tight tracking at 20 px and above, normal below.
- **Instrument Serif** for exactly three things: the app name on Home, screen titles, and empty states. Never for buttons or labels.
- Sentence case everywhere. No all-caps labels (today's "RECENT" and font-group headings go), no middle-dot meta strings ("3 slides · 4:5" becomes small chips).

Scale (px): 12 / 14 / 16 / 20 / 28 / 40, line height 1.3 for UI, 1.1 for serif titles.

**Layout (phone first)**

```
 Editor                               Home
┌──────────────────────────────┐    ┌──────────────────────────────┐
│ ‹  My carousel   ↶ ↷  ⋯ [⇪] │    │ Carousel Collage   (serif)   │
│    saved                     │    │                              │
│                              │    │ ┌──────────────────────────┐ │
│   ░░░░ canvas on graphite ░░ │    │ │ recent carousel, whole   │ │ ← swipeable strip,
│   ░░░░ (edge to edge)    ░░░ │    │ │ strip, all slides  ⇠ ⇢   │ │   not just slide 1
│                              │    │ └──────────────────────────┘ │
│  ╭────────────────────────╮  │    │ ┌──────────┐ ┌──────────┐   │
│  │ ⊕   T   ◇   ◐   ⧉   …  │  │    │ │ template │ │ make own │   │
│  ╰────────────────────────╯  │    │ └──────────┘ └──────────┘   │
└──────────────────────────────┘    │                    ( + New ) │
   floating dock, 12 px inset,       └──────────────────────────────┘
   28 px radius, frosted glass
```

- The canvas runs edge to edge behind the top bar and dock; both float on glass, so the work fills the phone.
- Drop-ups (colour, text style, crop) become sheets with a grab handle: swipe down to close, they snap to half and full height, and the canvas keeps the edited item above them (already done in the editor focus logic).
- Content is left-aligned; only the dock is centred.
- Radii carry hierarchy: dock and sheets 28 px, chips full pill, swatches circles, thumbnails 12 px. Not one radius for everything.
- Touch targets stay at least 48 px; the dock's main tools sit in the thumb zone.

**Motion.** Motion answers what the user did and never decorates:
- Sheets rise on a short spring (about 260 ms) and follow the finger when dragged.
- Tools compress slightly when pressed; the selected tool's champagne fill slides between tools.
- Android haptics (`navigator.vibrate(8)`) when an element snaps to a guide, when the ratio lock changes, and on export done.
- The one signature moment: when export finishes, the slides fan out in a quick swipe preview, the way they will appear on Instagram, before the share buttons.
- Everything respects `prefers-reduced-motion` (sheets fade, no fan-out).

**Components to restyle:** top bar, dock (action bar), tools, drop-up sheets, sliders (thin track, champagne thumb with value bubble while dragging), chips, swatches, toasts (pill at the top, out of the thumb's way), Home cards and project strips, template cards, export sheet, empty states with a one-line serif prompt ("Nothing here yet. Start with a template.").

**Checked against generic defaults.** The first idea, a deeper near-black with a brighter pink, was the stock "dark editor plus one loud accent" look, so it was dropped for graphite and a metallic accent tied to photography. A warm cream UI with a serif was also rejected: it is the current generated-design cliché, and the app's own templates already use cream, so the chrome would compete with the work. Frosted glass stays because it earns its place: it lets the canvas fill the screen behind the controls.

**Done when:** every screen uses the tokens (no stray hex values in components), the two UI fonts are precached and the home bundle stays under budget, contrast is at least 4.5:1 for text, keyboard focus is visible, reduced motion is respected, and screenshots on a Pixel-sized screen of Home, the editor (nothing selected, photo selected, text style open, crop), the template picker and export are reviewed side by side with the old UI.

---

## 6. Key technical problems (and solutions)

1. **Memory during export.** Even on desktop, one giant canvas (20 slides × 2160 × 2700 = 117 MP) is a bad idea.
   → **Render one slide at a time:** a Konva stage the size of one slide, with the scene offset by `-i × slideWidth`. Render, `toBlob`, then release the canvas (width and height set to 0).

2. **Full-size photos.** Phone photos are 12–50 MP, which is 50–200 MB each once decoded.
   → On import: store the original blob and make a **preview of about 2048 px** for editing.
   → At export: for each slide, decode only the photos that **overlap that slide**, using `createImageBitmap(blob, { resizeWidth, resizeHeight, resizeQuality: "high" })` at the size that slide needs. Call `bitmap.close()` afterwards.
   → Read EXIF orientation with `imageOrientation: "from-image"`. HEIC: Chrome can't decode it, so lazy-load `heic2any` only when a HEIC file arrives (some Samsung and Pixel settings produce them).

3. **Cover fit inside a frame (with rotation).** For frame `fw×fh`, image `iw×ih` and rotation θ, the minimum scale is
   `s_min = max((fw·|cosθ| + fh·|sinθ|) / iw, (fw·|sinθ| + fh·|cosθ|) / ih)`.
   To clamp the offsets, move the frame's four corners into the image's local (unrotated) space and limit the offset so all four stay inside the image. Circle frames use the same rectangle check, which is slightly stricter than needed and fine.

4. **Clipping frame shapes.** A Konva `Group` with `clipFunc` handles rect, rounded, circle and path. **`clipFunc` also clips shadows**, so draw the shadow as a separate shape **behind** the clipped group, and the border as a stroke **above** it.

5. **Exact seams.** The slide width at export is an integer (1080 or 2160 px) and slide *i* is drawn with offset `-i × slideWidth` from the same scene. The pixel columns on either side of a boundary then come from one continuous image. **Test:** export, stitch the slides back together, and compare with a single panorama render.

6. **Same look on screen and in export.**
   - One render function, `renderScene(doc, fills, scale)`, is shared by the editor and the exporter.
   - **Text wraps once:** line breaks are worked out once at reference size (rpx) and stored. At other scales the text node is scaled, not re-wrapped, because canvas text measurement doesn't scale perfectly and a word could jump to the next line only in the export.
   - **Test:** an editor snapshot vs export, at 1× and 2×.

7. **Colour.** Many Android phones capture in Display P3, but the canvas renders in sRGB, so very saturated photos may look slightly flatter. Check this early with a vivid photo. Chrome supports `getContext("2d", { colorSpace: "display-p3" })`, but Konva may need a small patch to use it. If the difference is minor, accept sRGB.

8. **Storage and backups.**
   - Call `navigator.storage.persist()`. Installed PWAs are usually granted it on Chrome.
   - Chrome can still clear data under storage pressure, and clearing site data or uninstalling deletes everything.
   - So **"Back up all" (a .zip of JSON and photo blobs) and "Restore" arrive with persistence (M2), not at the end.**
   - **Photo cleanup:** when the home screen opens (no editor open, so no undo history can still need a photo), photos that no project refers to are deleted. Deleting a project does the same. This mark-and-sweep is simpler than reference counts and just as safe.

---

## 7. Performance

The app should feel instant on a **mid-range Android phone** (Pixel 6a / Galaxy A54 class), not just on a desktop. Performance is planned in from M0, with budgets that are measured, not hoped for.

### 7.1 Budgets

| Area | Target (mid-range Android, Chrome) |
|---|---|
| First load (cold, 4G) | Interactive in **< 2.5 s**. Repeat launches (installed, cached) **< 1 s** |
| Initial JS | **< 150 KB gzipped** for Home. The editor chunk **< 250 KB** gzipped |
| Editor interaction | Drag, pinch and scroll at **60 fps** (frame time < 16 ms), with 20 photos on a 10-slide canvas |
| Tap response | Any tap shows feedback in **< 100 ms** |
| Photo import | Preview visible **< 500 ms** per photo, even for 50 MP originals. UI never freezes |
| Export, 10 slides at 2× | **< 10 s** total, with the progress bar updating smoothly |
| Opening a project | **< 1 s** from tap to first frame |
| Peak memory | **< 600 MB** during export, **< 300 MB** while editing |

### 7.2 Loading

- **Code splitting by route:** Home is tiny. The editor, template editor, export, font picker and template picker are each lazy-loaded chunks.
- **Load heavy libraries only when needed:** `heic2any` (only for HEIC files), `fflate` (only for zip or backup), the full font list JSON (only when "More fonts" opens), background removal (later).
- **Fonts:**
  - Don't load all bundled fonts at startup. Each `@fontsource` font is imported on demand when a project or the picker needs it.
  - The picker shows **pre-rendered preview images** of font names (one sprite per category, generated at build time), so scrolling the list doesn't load dozens of fonts.
- **Service worker** precaches the app shell and bundled assets, so repeat launches don't touch the network.
- **Template thumbnails** are rendered in idle time (`requestIdleCallback`) and cached in IndexedDB, not rendered all at once when the picker opens.

### 7.3 Images

- **Three sizes per photo:**

  | Size | Long edge | Used for |
  |---|---|---|
  | Thumbnail | 256 px | Home grid, layer list, photo tray |
  | Preview | ~2048 px (or displayed size × 2, whichever is smaller) | Editor |
  | Original | Full size | Export only |
- **All decoding and resizing runs in a Web Worker** (`createImageBitmap` + `OffscreenCanvas`), so importing 20 photos never blocks touch input. Photos appear one by one as they're ready.
- **Decoded previews are kept in an LRU cache** with a memory cap. Photos far outside the viewport are released (`ImageBitmap.close()`) and re-decoded when they come back into view.
- Object URLs are always revoked after use.

### 7.4 Editor rendering (Konva)

- **Layers by update frequency:** background (rarely redrawn), content (photos, text, shapes), and UI (slide guides, selection, `Transformer`). A drag only redraws the layers it touches. The dragged node moves to the UI layer while dragging.
- **Viewport culling:** nodes that don't intersect the visible area are set `visible(false)`, so a 20-slide canvas costs about the same as a 2-slide one.
- **No React re-render per pointer move.** Gestures update Konva nodes directly. The result is committed to the Zustand store **once, at gesture end**, which is also the single undo step. Components subscribe with narrow selectors (per element), so editing one element doesn't re-render the rest.
- **Cheap drawing settings:** `listening(false)` on non-interactive nodes (guides, backgrounds), `perfectDrawEnabled(false)`, `shadowForStrokeEnabled(false)`, `batchDraw()` instead of `draw()`.
- **Caching:** nodes with shadows or complex clip paths are `cache()`d into a bitmap and re-cached only when they change.
- **Photo filters** (brightness, contrast, saturation) use the canvas 2D `ctx.filter` (CSS filters, fast in Chrome), not Konva's pixel-by-pixel JavaScript filters.
- **Pixel ratio:** capped at 2 (§5.3). During pinch-zoom of the whole canvas, render at pixel ratio 1 and sharpen when the gesture ends.

### 7.5 Export

- Slides are rendered one at a time (§6.1). Between slides the app **yields to the browser** (`scheduler.yield()` or `setTimeout(0)`), so the progress bar and Cancel button stay responsive.
- **JPEG encoding off the main thread:** `canvas.toBlob()` already encodes on a background thread in Chrome, so no extra worker is needed. (Changed during M3: a worker hand-off would only add copies.)
- For each slide, only photos that overlap it are decoded (§6.2), at the size that slide needs.
- **The 2048 px preview is used instead of the original when it is already big enough** for the size the photo is drawn at (typical at 1×). Photos that cross into the next slide stay decoded for it instead of being decoded twice.
- **Measured** (`bench/export-bench.cjs`, 20 × 48 MP photos on 10 slides, desktop Chromium as a Pixel 7): export 3.6 s at 2× and 0.9 s at 1×, open 35 ms, import about 450 ms per photo. Still to measure on a real mid-range phone.

### 7.6 Saving

- **Autosave is debounced** (about 1 s after the last change, but **at least every 2 s** while changes keep coming) and writes **only the project JSON**, as a single write. Photo blobs are written once, at import, and never re-saved. Thumbnails live in their own table, so a save never needs a read first.
- A save is also started when the page is hidden. Found in M3 testing: a save started during a hard reload may not finish, so up to about 2 s of edits can be lost if the app is killed abruptly. Switching apps hides the page first, while it is still alive, so the save completes there.
- IndexedDB writes are batched in one transaction. The editor never waits on a save to respond.
- Backup zip creation runs in a worker (`fflate` supports this).

### 7.7 Measuring

- **Test device:** a real mid-range Android phone, profiled through Chrome DevTools remote debugging (Performance and Memory panels).
- **Bundle budget in CI:** `size-limit` fails the build if a chunk goes over its budget (§7.1).
- **Load budget in CI:** Lighthouse CI on the deployed preview, with mobile throttling.
- **Dev FPS and memory overlay:** a toggle in the editor showing frame time, Konva draw count and `performance.memory`.
- **Timings:** `performance.mark()` / `measure()` around import, project open and export, logged in dev builds.
- **Benchmark fixture:** a 10-slide project with 20 large (48 MP) photos, kept in the repo. A Playwright script times opening and exporting it, so regressions show up.
- **Every milestone ends with a performance check** against §7.1 on the test phone.

---

## 8. Project structure

```
scrl-template-app/
├─ public/
│  └─ stickers/
├─ templates/                # built-in template JSON (version-controlled)
├─ bench/                   # benchmark fixture project + Playwright timing script
├─ scripts/
│  ├─ update-font-list.ts    # fetches the Fontsource font list (no key)
│  └─ font-previews.ts       # builds font-name preview sprites for the picker
├─ src/
│  ├─ app/                   # routes: Home, Picker, Editor, TemplateEditor, Export
│  ├─ canvas/
│  │  ├─ renderScene.tsx     # shared by editor + exporter
│  │  ├─ PhotoFrame.tsx      # clip + pan/zoom/rotate (template mode)
│  │  ├─ snapping.ts         # snap lines for freeform moves
│  │  ├─ TextNode.tsx        # wraps once at reference size
│  │  ├─ SlideGuides.tsx
│  │  └─ snapping.ts
│  ├─ model/                 # types, migrate(), cover-fit + clamp math
│  ├─ store/                 # zustand + undo (one step per gesture)
│  ├─ storage/               # Dexie: projects, blobs (ref-counted), fonts, backup/restore
│  ├─ export/                # per-slide render, download, share, zip
│  ├─ fonts/                 # bundled imports, font-list.json, loader, picker
│  ├─ workers/               # image decode/resize, JPEG encode, zip (comlink)
│  ├─ perf/                  # dev FPS/memory overlay, timing marks
│  └─ lib/                   # image decode/resize, HEIC fallback
├─ index.html
├─ vite.config.ts
└─ PLAN.md
```

---

## 9. Milestones

**Progress:** M1–M7 are done. M0 is done except the first deploy and install on the phone, which needs GitHub Pages turned on and a merge to `main` (see README.md).

| # | Milestone | Done when |
|---|---|---|
| **M0** ✅ (deploy pending) | Scaffolding | Vite + React + TS + Konva + PWA plugin, deployed to Pages, installed on my Android phone. Route code splitting, `size-limit` and Lighthouse CI set up. |
| **M1** ✅ | Canvas and model | rpx model, large-stage editor with slide guides, a hard-coded 3-slide template rendered. Store with undo built in. Layered stage, viewport culling, dev FPS overlay. |
| **M2** ✅ | Photos and persistence | Fill frames (pan, zoom, rotate with clamping). Photo pipeline in a worker (thumbnail, preview, original). **Autosave** (debounced) to IndexedDB. Backup and restore. |
| **M3** ✅ | Export | Per-slide render at 2× and 1×, download and share, seam test passes, checked on Instagram (still to do by hand). JPEG encoding off the main thread. Benchmark fixture meets the export budget. **First usable version.** |
| **M4** ✅ | Make your own | Freeform mode: black/white/colour background, free photos (move, resize, rotate, crop), shapes, snapping. |
| **M5** ✅ | Text | Text tool, the bundled Google Fonts set (loaded on demand), font picker (names in their own face), wrap-once text. |
| **M6** ✅ | Templates | Hand-write 5 templates in JSON. Picker with filters. "Save as template" (photos become frames). |
| **M7** ✅ | Design refresh: "Studio" | The visual language in §5.7: graphite wall, frosted floating dock and sheets, champagne accent, Instrument Sans and Serif, swipe-to-close sheets, haptics, the export fan-out. Old and new screenshots reviewed side by side. |
| **M8** | Template editor and full font library | Place frames with snapping. Import/export JSON. Fontsource search with fonts downloaded to IndexedDB on first use. |
| **M9** | Polish | Instagram preview mode, seam warnings, photo filters, auto-fill, gradients and stickers. Grow the library to 15–20 templates. |
| **M10** | Extras | Background removal, smart auto-layout. |

Every milestone ends with a performance check against the budgets in §7.1, on the test phone.

---

## 10. Future ideas
- **Background removal** in the browser: `@imgly/background-removal` (WASM/ONNX). No server needed.
- **Smart auto-layout:** given N photos, generate a freeform layout that balances portrait and landscape shots.
- **Face-aware seam warning:** flag faces that a slide boundary cuts through (the browser's FaceDetector API or a small model).
- **Profile-grid preview:** how slide 1 looks in the 3:4 profile grid.

---

## 11. Starter template ideas (originals to design)
1. **Film strip:** 3 slides, a run of equal frames with a black border and sprocket-hole stickers.
2. **Hero spill:** 2 slides, one large photo crossing the seam plus 2 small photos on slide 2.
3. **Staggered polaroids:** 4 slides, rotated white-bordered frames placed across each seam.
4. **Panorama + caption:** 3 slides, one full-bleed photo with a title in the middle of slide 1.
5. **Grid diary:** 5 slides, a 2×3 grid on each slide with date text.
6. **Circle spotlight:** 2 slides, a big circular frame centred on the seam.
7. **Gallery wall (freeform starter):** white background, 4 slides, a few loose photos with thin black borders, to edit freely.

---

## 12. Changes after the adversarial review

| Review finding | Change |
|---|---|
| Coordinates normalized to the whole canvas broke when slides were added, and distorted shapes | One uniform unit (rpx on a 1080-wide slide). Adding a slide just widens the canvas (§4) |
| The editor stage could exhaust memory | Large-stage pattern, `pixelRatio` cap of 2 (§5.3) |
| Decoding full-size photos at export could crash | Decode per slide, only overlapping photos, at the needed size, then `close()` (§6.2) |
| Share fails after a long render | Two-step export: Render, then Download or Share (§5.5) |
| No saving until M4 risked losing work | Autosave, backup and undo moved to M1–M2 (§9) |
| The rotated cover clamp was underspecified | Formula and corner-based clamp (§6.3) |
| Text could wrap differently in the export | Wrap once at reference size, then scale (§6.6) |
| `clipFunc` clips shadows | Shadow drawn behind the clip group (§6.4) |
| Font load failures went undetected, and the service-worker cache was fragile | `document.fonts.check`, font files stored in IndexedDB (§5.6) |
| The font list needed a Google API key | Fontsource API, no key (§5.6) |
| No schema versioning | `schemaVersion` + `migrate()` (§4) |
| ffmpeg.wasm needs special server headers | Video dropped from scope entirely |
| Slide-count limits disagreed (1–20, 1–10, ≤10) | 1–20 everywhere; share batches of 10 are only a fallback (§4, §5.5) |
| Overbuilt for one user | Templates hand-written first; template editor trimmed and moved later (§9) |
| iOS-specific items (canvas cap, Safari storage, HEIC via file input) | Dropped: target is Android Chrome and desktop |

---

## Sources
- [SCRL: Photo Collage Maker, App Store](https://apps.apple.com/us/app/scrl/id1289057196)
- [SCRL on screensdesign showcase](https://screensdesign.com/showcase/scrl-photo-collage-maker)
- [SCRL overview, itechguides](https://www.itechguides.com/products/scrl/)
- [SCRL overview, positioniseverything](https://www.positioniseverything.net/tools/scrl/)
- [Google Fonts](https://fonts.google.com) · [Fontsource](https://fontsource.org) · [Fontsource API](https://fontsource.org/docs/api/introduction)
