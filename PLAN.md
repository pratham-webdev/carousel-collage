# Carousel Collage Template App: Plan

A personal app for making **seamless, swipeable carousel collages**: one long canvas that spans several Instagram slides and is exported as separate images. It is an original build with its own templates and look.

**Target devices:** Chrome on Android, plus a desktop browser. iOS/Safari is out of scope.

---

## 1. The format

Carousel collage tools are built around these ideas:

| Feature | Notes |
|---|---|
| **Carousel / panorama canvas** | One wide canvas split into N slides. Photos can cross slide boundaries, so swiping looks continuous. |
| **Template library** | Curated layouts with photo frames and text. |
| **Make your own** | A blank canvas (for example black or white) where you place photos freely and add text, stickers and shapes. |
| **Slide count** | Up to about 20 slides. |
| **Media** | Photos and video. Solid and gradient backgrounds. Background removal. *(This app: photos only.)* |
| **Export** | One image per slide, ready to post in order. |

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

// Any element can also have: added?: true, locked?: boolean, group?: string, opacity?: number   (§5.7)

type FontRef = { family: string; weight: number; style: "normal" | "italic" }; // Google Fonts family

type Element =
  | { kind: "photoFrame"; id: string; box: Box;          // empty slot, filled per project
      shape: "rect" | "rounded" | "circle" | "path";
      cornerRadius?: number; svgPath?: string;            // rpx
      border?: { width: number; color: string };
      shadow?: { blur: number; offsetY: number; color: string };
      look?: PhotoLook, stamp?: true, leak?: number }      // §5.7
  | { kind: "photo"; id: string; box: Box;                // freeform photo, placed directly
      blobId: string;
      fit: { zoom: number; offsetX: number; offsetY: number; rotation: number }; // same as a frame fill: the box is the crop window
      cornerRadius?: number;
      border?: { width: number; color: string };
      shadow?: { blur: number; offsetY: number; color: string };
      look?: PhotoLook, stamp?: true, leak?: number, takenAt?: number }
  | { kind: "text"; id: string; box: Box; text: string;
      font: FontRef; size: number;                        // rpx
      color: string; align: "left" | "center" | "right";
      letterSpacing?: number; lineHeight?: number }       // rpx, multiplier
  | { kind: "sticker"; id: string; box: Box; asset: AssetRef; opacity?: number }
  | { kind: "shape"; id: string; box: Box; shape: "rect" | "ellipse" | "line" | "path";   // cornerRadius on a rect; outline: "arch"
      svgPath?: string;                                   // the outline of a "path", rpx
      fill?: string; stroke?: { width: number; color: string } };
```

A `photo` element is only used in projects. Saving a project as a template turns each `photo` into an empty `photoFrame` with the same box, as does a shape that holds one; a shape with no photo stays the shape it is. The photos you choose to keep are listed by frame in `kept`. Nothing saved keeps `added`: it is all the template's own.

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
- Opens on templates: three real ones in a strip that runs off the screen, and **All 16** for the rest. Then **Make your own**, and your projects two across (thumbnails from IndexedDB). The **⋯** on a project renames, duplicates or deletes it.
- One quiet list at the end: back up (with the date of the last one), restore, "How it works" and the development diary. The guide is linked at the top.

- **"How this app works"** (`/how-it-works`, loaded only when opened): an overview and six flows drawn with React Flow, laid out as a carousel, one slide per flow. It uses the editor's tray, tools, menu and colours. The content is in `src/diagram/flows.ts`; a test fails if a file it names is moved or an arrow loses an end.
- **Guide and article** (`/docs/guide`, `/docs/story`): written in Markdown in `content/`, turned into HTML at build time by `packages/docs-reader` (made to be reused in other projects), and shown in its reader, with callouts and an outline that follows the scroll. The story page is the **development diary**. A row of tabs above the bar switches between the story, the timeline (`content/timeline.md`, every sketch and change of mind) and the changelog (`content/changelog.md`). All of it is plain Markdown; the sketches are in `public/docs/diary/`. `scripts/shoot-docs.cjs` retakes the pictures.

### 5.2 Template picker
- Each card shows the whole carousel, with slide breaks as ticks below it, and opens on a tap. One-slide templates sit two across.
- **Yours** comes first, under its own heading: your saved templates, with dashed slide lines. **⋯** on one renames it, sends it as a file or deletes it (asked first), and **Open a template file** takes one in.
- One row of filters: slide count, Film, Yours. Search (behind its icon) finds names, tags and shapes.
- The home screen shows three of them as ready-made pictures (`src/app/featured/`, redrawn by `scripts/shoot-featured.cjs`), so it never loads the canvas code.
- A saved carousel too long to show whole keeps a readable height and scrolls sideways.

### 5.3 Editor (shared by both modes)
- **Large-stage pattern:** the Konva stage is the size of the screen, and scrolling moves the scene. The stage is never as wide as the whole canvas. `Konva.pixelRatio` is capped at 2, which keeps memory in check on mid-range Android phones.
- **Slide divider guides** (dashed lines) and slide numbers.
- **Seam warning:** highlight text, and faces in photos (later), that a slide boundary cuts through. Photos and frames crossing seams are expected and not flagged.
- **Template mode:** tap an empty frame to pick a photo. Auto-fill: pick N photos from any empty frame and they fill it, then the empty frames after it, then round from the start (`fillOrder` in `src/model/shapes.ts`). Started from a shape, your other shapes count too, but not one with something on it. Each photo's place is chosen when it is ready, so one you put in meanwhile stays. Inside a frame: drag to pan, pinch to zoom, two-finger rotate. **Reset** is in Crop. **Swap** in the tray, then a tap on another frame, exchanges two photos or moves one to an empty frame.
- **Freeform mode ("make your own"):**
  - Start: choose slide count, aspect, and background (**Black**, **White**, any colour, gradient or image).
  - "Add photos": pick several, and they land one per slide from the slide on screen, at a sensible size. A single photo is selected; several are not.
  - Each photo: move, resize, rotate (Konva `Transformer`), crop, border, shadow, duplicate, delete. Crop mode reuses the frame gesture code: the box is the crop window, and you pan, pinch or scroll the photo inside it (double-click or the Crop button to enter, Done or Esc to leave).
  - Add text, stickers and shapes (lines, rectangles, rounded rectangles, ovals, arches).
  - Snap to slide edges and centres, and to other elements' edges.
- Both modes: forward and back (past the next item it overlaps), add or remove slides, change background.
- **Phone first:** a bottom bar of icon-over-label tools (Lucide icons, 56 px tall, thumb-reachable), with undo, zoom and Done above it and Slides, Settings and Export below. Resizing **keeps the aspect ratio by default** (corner handles only); a Ratio lock toggle frees it. Two-finger pinch on the selected element resizes and rotates it. Handles have 44 px touch targets. While typing, the page shrinks above the keyboard (`interactive-widget=resizes-content`) and the canvas moves just enough to keep the text in view.
- **Drop-up panels** rise from the bottom bar and keep the edited element in view above them. Your zoom and place stay as they are while you style or type text; the canvas moves only when the text would be covered, and goes back afterwards: **Colour** (seven greys, six solid colours, the colours you picked in this project, colours from the photos; **+** opens a picker inside the menu, with recent colours and a hex field, so the canvas stays in view; the bar's Done keeps the colour, Cancel puts the old one back and pressing the tool again returns to the swatches), **Text style** (font, weight, italic, size, line height, letter spacing, alignment) and **Crop** (shape presets Original/1:1/4:5/3:4/16:9/9:16, zoom and straighten sliders). While cropping, the whole photo shows dimmed outside the crop window and the view zooms to the photo. Each slider drag is one undo step.
- **Canvas zoom:** 100% (the fitted slide) to 300%, about the detail of a 2× export. **The selection decides what a pinch does:** with something selected it edits that, wherever the fingers are (something you added to a template: only with a finger on it); otherwise it zooms and moves the canvas. A **Zoom / Fit** button in the tray goes to the selection and back, and **Done** lets go of it. Ctrl + scroll on desktop. The zoom is kept through selecting, editing, undo, panels and typing, and resets when a project opens.
- **Staying level** (`src/canvas/turning.ts`): a pinch does not rotate anything until the fingers have turned 6°. After that a grid and the angle show, and it catches with a buzz within 3° of level or a quarter turn. The same for photos in frames, crop mode and whole items. The Straighten slider catches within 1°; arrow keys and typed numbers do not catch. `scripts/check-level.cjs` checks it with real touches.
- **Undo/redo:** one step per gesture (a whole pinch or drag is one step, not one per frame), and one for photos picked together. Undo history stores blob IDs only, never photo data.
- **Preview mode:** a mock Instagram post with swipe and dot indicators.

### 5.4 Template editor
- Same canvas, placing empty **photo frames** plus text, stickers and shapes. Snap to slide edges, centres and a grid.
- Save as template. Import and export template JSON, so templates live in this repo under `/templates/*.json` and ship with the app.
- "Save as template" from any project, including freeform: a sheet shows the carousel with your photos faint, and tapping one keeps it. The name is filled in. From a carousel made with one of your templates, **Save as new** comes first and **Replace** second.
- Kept photos are ordinary stored photos. The clean-up counts them, in a transaction that includes the templates, and backups hold them.
- **Template files** (`src/storage/templateFile.ts`, version 1, or 2 when a text in it holds a photo, which an older app can't read): JSON with the kept photos inside, named `.txt` and typed `text/plain`, because Android's share sheet turns `.json` away. It leaves out when a photo was taken, its date stamp, and all hidden data in the picture (`src/photos/imageBytes.ts`). An opened file is treated as hostile: its size is checked before it is read, each picture's size before it is decoded, only known fields with bounded values are copied, everything gets new ids, and nothing is stored until **Add to Templates**. Limits for the whole template keep a phone from stalling on it (200 items, 20k characters of text, 24k of drawn outlines, 50 shadows, 50 film looks on kept photos, borders of 50, and a sum of these); the same ones are applied before sending.

### 5.5 Export
- **Export opens a preview**, full screen: the slides swipe in a plain post frame of our own, with a counter and dots. Drawing the slides starts at once (never before), one at a time into JPEG blobs (quality 0.92).
- **Share and Save are one tap.** The row above them picks the slides: all, the one on screen, or a chosen few. File names keep each slide's own number.
  - **Share:** `navigator.share({ files })` opens the Android share sheet. Without file sharing there is no Share button. More than 10 slides go in batches of 10 (`SHARE_LIMIT`, from a search excerpt, not checked on a phone), and Save is then the main button.
  - **Save:** `name-01.jpg … name-NN.jpg` to Downloads, where they appear in Google Photos and Gallery. Options has a single .zip.
- **A tap before the slides are ready** shows "Preparing 2/3" and runs when they are. Web Share only works a few seconds after a tap, so if that has passed the button reads "Share now".
- **Resolution: 2× (2160 px wide) by default**, or 1× (1080 px), under Options and remembered.
- One save runs at a time, counted on the button. Closing the preview lets it finish.
- Finished slides are kept until the project is edited or the editor is left, so reopening is instant. Closing the preview stops the drawing.
- **Edge warnings**, one at a time, with **Fix** (back to the item, with the warning shown again) and **Keep it** (saved with the project; moving the item brings it back). They never block Share or Save. In slide units (1080 wide): a word cut by a seam by more than 4 on both sides; a text line under 16 from a slide edge; a level shape or photo poking 1–24 over a seam; a photo stopping 1–15 short of an edge, on a side of its outline that is straight (never an oval, nor an arch's rounded top). Text of size 300 or more is lettering, and exempt. No bundled template warns.
- File names carry the project name and the time of the download, so they never repeat (Chrome on Android stops on a repeated name). They are zero-padded and numbered, so they sort in slide order when picked in Instagram.
- Optional (not built yet): the full panorama as one PNG.

### 5.6 Fonts (Google Fonts)

All text fonts come from the [Google Fonts](https://fonts.google.com) library, through [Fontsource](https://fontsource.org), which repackages Google Fonts for self-hosting. Almost all are OFL or Apache 2.0. A few, such as Ubuntu, use the Ubuntu Font Licence. All of them can be used in images you post.

**Two tiers:**

1. **Bundled set (26 families, works offline from the first launch).** `@fontsource-variable/<family>` where a variable version exists (one file covers every weight), otherwise `@fontsource/<family>`; Latin subset only. `scripts/gen-bundled-fonts.mjs` generates `src/fonts/bundled.ts` from the installed packages. The 49 files add about 1.2 MB to the service-worker precache (2.1 MB in all) but load into a page only when a text element uses them. Each family includes **every weight it offers, up to a cap** (for example 300–900 for variable fonts), so the weight picker matches what is really there. Starter picks:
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

**Font picker UI:** two rows of tiles that scroll sideways as one, each just the font's name in its own typeface and as wide as the name. Widths come from `src/fonts/nameWidths.ts` (made by `scripts/measure-font-names.cjs`; run it after adding a font), so no tile moves when a face arrives, and faces load only as tiles come near view. Filter by category. Under All, recently used fonts come first; the chosen one starts in view. A screen under 500 px tall (a sideways phone) gets one row, and a mouse wheel scrolls the rows sideways. Weight and italic toggles show only what the family offers.

### 5.7 Visual design: light and dark, one tray (M8)

M7's "Studio" look (graphite wall, frosted floating bars, champagne accent) was replaced in M8. On the phone its menus were hard to reach: tall drop-ups with a title and close button at the top, undo, redo and Export at the top of the screen, and a dock that scrolled sideways with up to nine tools. M8 keeps the live editor (every change shows on the canvas as you make it) and moves everything you edit with into thumb reach. The sketches are in the "Carousel Collage: menus within thumb reach" design canvas.

**Colour roles.** One set of roles, two values each, picked with CSS `light-dark()`. The app follows the phone's setting; Settings has Auto, Light and Dark.

| Role | Light | Dark | Used for |
|---|---|---|---|
| `table` | `#E9ECF0` | `#121418` | Around the slides: a cool lightbox grey |
| `surface` | `#FFFFFF` | `#22252B` | Top bar, tray, menus, sheets |
| `well` | `#F1F3F6` | `#1A1D22` | Segmented controls, recessed areas |
| `raised` | `#FFFFFF` | `#434954` | The chosen option in a pair |
| `ink` | `#15181D` | `#EEF0F3` | Text and icons |
| `muted` | `#5D6470` | `#9AA1AC` | Secondary text (4.5:1 on its surface) |
| `accent` | `#2747FF` | `#8EA2FF` | Selection, what is switched on, primary actions. An open tool and a plain one stay in ink |
| `danger` | `#C9302A` | `#FF6B61` | Delete and errors only |

The canvas draws selection and seam markers in one cobalt (`#3D5AFE`) in both modes, since they sit on the slides, not on the UI.

**Type.** Hanken Grotesk for everything, self-hosted. Font names in the Font menu are shown in their own face. Sentence case, no all-caps labels, no menu titles.

**The tray.** The editor is a top bar, the canvas, and the tray:

```
[‹ Film reel                       ]   top: Back and the title only
[          live canvas             ]   lifts so the selection stays above an open menu
[ menu (only when open)            ]   no title, no X; ≤ 30 % of the screen
[ ↶ ↷ ⌕                     ✓ Done ]   history, zoom, Layers, and Done while something is selected
[ Edit  Font [Style] Colour  More  ]   the dock: never more than 5 tools, never scrolls
[ Slides 1/3  |  Settings  | Export]   the project: always the same, always here
```

- Three bars with one job each, on one surface with thin inset lines between them, about 160 px in all. The dock button whose menu is open keeps a grey background. Tap it again, or swipe the handle down, to close.
- Template photos: Crop (with Reset), Film, Replace, Swap, Remove. Film opens the looks, the date stamp and "Use on all".
- While a tool's menu (or cropping) is open the project bar is hidden and the other two bars slide down; it stays for Slides, Settings and Layers. The canvas doesn't move for it. A second tap on the same spot within 400 ms of the bars moving (for a menu or the keyboard) is ignored (`src/editor/strayTap.ts`).
- Text boxes under 64 px tall on screen drop their corner handles; the side and turn handles stay (`src/canvas/textHandles.ts`).
- Text: Edit, Font, Style, Colour, More. Font has two rows of names with a ring on the chosen one, and the weights as a segmented control plus italic. Style has size, line height, spacing and alignment. Colour has two rows of colours ending in a picker for any other, then colours taken from the project's photos, then recent ones.
- Photos: Crop, Film, Ratio, Border, More (a photo added to a template has Replace there, and Ratio in More). Shapes: Photo, Colour, Ratio, More (a line: Colour, More). Filled shapes: Crop, Film, Replace, Border, More. More holds the rarer actions, in rows of five when there are more than five (of four past ten): Shadow, Rounded, Border, Swap, Remove, Align, Copy style, Lock, Forward, Back, Select more, Duplicate, Delete, as they apply. Over them is Opacity (`opacity` on an item, left out when it is full), one undo step a drag.
- **A photo in text**: first in the text's More. It sits in `fills` under the text's id, so the words, font and size stay editable. The bar then has Photo in place of Colour: Crop, Film, Replace, Take out. There is no date stamp, which the letters would cut. The letters are cut out of the photo last, over its film (`src/canvas/PhotoFrameNode.tsx`), with room around the box for letters that reach out of it (`photoArea`). While typing, the words show their own colour. `scripts/check-photos.cjs` checks it, and that the canvas and the export match.
- **Additions to templates** (`src/model/shapes.ts`): `added: true` on an element marks what you put into a template. `isFree` (mode "freeform", or `added`) decides whether an item moves. A template's own frames and shapes never do. Its lettering can be restyled, and dragged once selected (`isMovable`): the first move marks it `added` in the same undo step, so from then on it is yours, and a message says so once per opening. In a template an addition is draggable only while selected, so a swipe over it scrolls. With nothing selected the tools are Photos (with the number of empty frames), Text, Shape, Background; Photos fills empty frames in reading order, then puts the rest on top of the slide on screen: smaller (454 wide, 0.42 of its height at most), each 56 further on, five to a slide before the next, and a full slide starts the next five elsewhere. Tapping an empty shape you added selects it; its Photo tool fills it. An empty frame opens the picker. A selected one can be dragged from behind a template piece, and only a pinch with a finger on it resizes it; elsewhere it zooms. A moved or resized box keeps its middle on the canvas (both modes). A date stamp keeps inside the photo's border.
- **Photos in shapes:** a rect, rounded rect, oval or arch with a photo is a `photoFrame` of that outline in either mode, remembering the shape's colour in `paint`; taking the photo out turns it back. An arch stores `outline: "arch"` and its `svgPath` is drawn again when resized. All these fields are optional; older builds ignore them (additions look fixed there, and an empty rounded shape square).
- **Slides** has small pictures of every slide: tap one to go to it, add one at the end, or remove the last. **Settings** has light or dark, Save as template and the performance overlay. Both, and Export, wait while you type or swap (cropping hides them); while typing on a phone the bar makes room for the keyboard, and the canvas keeps its place.
- **Done** is one button in one corner. It ends typing, then the crop, then the selection. It is a quiet tint, at least 8 px clear of the tools below it (Remove is one of them). Only Back and the title are at the top.
- **Layers** (`src/editor/LayersPanel.tsx`), an icon beside Zoom: a drop-up listing what is on one slide, front first, with a small picture and a name. Tap a row to select, even an item hidden under another. In your own layouts, drag a row's grip, or use the arrows on the selected row (or the arrow keys on a grip); a move is one undo step. There is no hide or duplicate; a locked row has a lock that unlocks it. In a template the button appears once something is added or a text is moved; the list holds those and the frames, not lettering that hasn't moved, and only additions can be reordered (`canReorder` in `src/editor/layers.ts`). They can go between the template's own pieces; moved to the front of the list, over all of them.
  - The slide listed is pinned when the panel opens and changes only when you swipe the canvas. The canvas moves only to bring a chosen item out from under the panel, and a fitted view goes back when it closes, unless you have moved or zoomed it yourself since. Selecting and editing never move the view on their own.
  - The order is one list for the whole canvas, so only the moved item changes place: just in front of the row it passed going forward, just behind going back. No other pair changes, on any slide.
  - The panel sits beside the tray rather than in it, so it survives the tray changing with the selection. Opening a dock menu closes it, and the reverse; it steps aside while typing, cropping or swapping. `scripts/check-layers.cjs` checks it with real touches.
- **Selecting several** (`picked` in the store; `selectedId` is then null, so the two can never disagree). Hold still for 0.4 s on the canvas and draw a box, hold an item or a row in Layers, or use Select more in an item's More. Then a tap adds or takes out, and a finger can slide down the ticks in Layers. Done, a tap on nothing, or Back ends it. With a mouse, Shift and a click or a drag do the same. A box takes what is at least half inside it, so a backdrop behind isn't taken.
  - What is picked moves, snaps, resizes, is copied, locked and deleted as one, each in one undo step (`commitBoxes`, `commitElements` and the rest in the store). The corner handles hold one empty box that the items follow (`src/canvas/PickedItems.tsx`), because Konva would end each node as its own change.
  - **Align** (`src/model/arrange.ts`, `src/editor/AlignMenu.tsx`): to each other, or each to its own slide; then even gaps across or down, or an exact gap. It goes by what you see of a turned item. In a template its frames can be picked too: they stay, and the others line up with them.
  - **Lock** (`locked` on an item): it can't be moved or changed, and taps and swipes go through it. Saving as a template drops it. `scripts/check-arrange.cjs` checks all of this with real touches.
- **Groups** (`group`, an id shared by the items; `src/model/groups.ts`): Group and Ungroup are in the bar for several items. A group is one level deep, and its items are always next to each other in drawing order: grouping brings them together where the front one is. A tap on any of it selects it whole (`groupId` in the store, with its items in `picked`), a double tap goes to one item, and a tap on another item of it then goes to that. It is picked, moved, resized, locked, copied and deleted whole; a copy is a group of its own, and a group of one dissolves. Saving as a template drops groups.
  - In Layers it is one row, `rowsOf` in `src/editor/layers.ts`, which opens to show its items further in. Dragging the row moves the block, past other groups whole. An item dropped between a group's items joins it, and one dragged past its ends leaves (`moveRow`).
- **Equal gaps** (`src/canvas/snapping.ts`): besides edges and centres, a dragged item stops midway between its two neighbours, or as far from one as that is from the next, and each equal gap shows its size. What there is to snap to is worked out once a drag.
- **Copy style** (`src/model/copyStyle.ts`, in More): then each tap on an item gives it the style, one undo step each, until Done. It copies what both have: colour, font, size, spacing, film, border, shadow, corners and opacity. Never the words, the photo, or the place. In a template its own frames and shapes keep their form.
- **Opacity** is drawn by the item's group on the canvas, as one picture when the item has several parts (`hasParts` in `src/canvas/ElementNode.tsx`), so a fill or a shadow doesn't show through a border. That costs more than plain fading, so a plain item goes without. `scripts/check-groups.cjs` checks these four.
- **Back and Escape** close the open menu, crop or typing before anything else (`src/ui/useCloseRequest.ts`, CloseWatcher).
- Reach is tested: `scripts/check-tray.cjs` asserts in a real browser that every control in every menu, and the bottom bar, sit in the bottom 45 % of a Pixel 7 screen, in both themes, along with undo, the Slides menu, the slide indicator, Done and the theme switch.

**Motion and feel.** Menus rise on a short spring and follow the finger when dragged down. A light haptic tick on every dock tap and when an element snaps to a guide. Everything respects `prefers-reduced-motion`.

**Looks, not an editor.** The menu offers Off, Reel, Bold, Deep, Faded, Flash, Sunburn and Home movie (it scrolls sideways), chosen from live thumbnails in the Film drop-up. A project stores only a look's name. **A name draws the same for ever** and a new version of a look gets a new name. Stored now: the menu's seven (`reel`, `bold`, `deep`, `faded`, `flash`, `sunburn`, `movie`) and `film`, the first Reel, the one look released before these. Bold, Deep and Faded are film colour pushed past the film, with fine grain and nothing else; the amounts are in `tables/NOTICE.md`. `film` still draws as it did (`src/photos/film.test.ts` and `oldLooks.test.ts` hold its pixels) and shows as Reel; tapping Reel moves the photo to `reel`, one undo step. A name this version doesn't know draws the plain photo. The names are listed once, in `src/photos/looks.ts`. A look belongs to the frame, so resetting or replacing a photo keeps it, and the stored photo never changes. **Date stamp** is a separate switch (`stamp: true`) in our own segment digits; **Use on all**, shown when other photos differ, copies the look and stamp to every photo in one undo step. There are no sliders.

- **Pixels** (image worker, once per photo and look, cached beside the preview): sharpen or soften and a slight fringe; a little halation, in linear light, from the brightest parts only and in red more than green; then the colour from a 17-point table derived from a model of real film (`src/photos/tableLook.ts`, `src/photos/tables/`, CC BY-SA 4.0, made by `scripts/bake-film-tables.mjs`). Tables are fetched when a look is first used and precached for offline. `film` keeps its own curves (`film.ts`).
- **Over the frame** (`src/canvas/overlays.ts`, in rpx, so preview and export match): grain in soft coloured clumps with the "overlay" blend, which weights the mid tones and leaves pure black and white alone; Flash's oval fall-off with "soft light"; light leaks seeded by element id, photo id and `leak`; the gate, not on circles or drawn outlines; and the stamp, which these looks put under their grain, as film would (`film` has it on top). The stamp never crosses a cut between slides: it takes the nearest free spot on either side, then gets smaller, and is left off a frame with no room for readable digits (under 18 rpx); the Film drop-up then says so, and the choice is kept. A look not made yet, or one that failed, draws none of this but the stamp: the photo stays plain. On circles and drawn outlines it sits inside the shape near the lower edge.
- **The date** (`takenAt`) is the EXIF capture date, else the file's date, else today. `src/photos/exifDate.ts` is a small bounds-checked reader of that one field; nothing else in EXIF is read or kept. It holds clock time as if it were UTC, so the date never moves with the time zone.
- **Panning:** a frame with a look or a stamp is kept as one bitmap while nothing about it changes, on the slide in view and its neighbours (`src/canvas/useFrameCache.ts`), and made again when the stage's scale settles. A kept bitmap is resampled, so frames with fine grain (Reel, Bold, Deep, Faded) use one only while the canvas moves, and are drawn exactly at rest.
- **Making looks** (`src/photos/photoCache.ts`): one at a time, the slide in view first; one that nothing shows any more is dropped, and a failed one is tried again when tapped. Previews are freed only after the step that stopped using them.

`scripts/check-film.cjs` checks the drop-up, undo, the date, that the editor and the export match across a seam, and the template previews in a real browser.

**Other photo editing is out of scope.** Instagram's own editor and its Edits app already cover filters, adjustments and colour grading for carousels, for free. This app does the part they don't: layouts that run across the seams, templates, and text, with no ads and the photos never leaving the phone.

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
   - So **"Back up everything" (a .zip of JSON and photo blobs) and "Restore a backup" arrive with persistence (M2), not at the end.**
   - **Photo cleanup:** when the home screen opens, and after deleting a project, photos that no project, draft or saved template refers to are deleted. Open editors (whose undo history may still need a photo) and running imports hold a shared Web Lock, in any tab, and cleanup is skipped while one does. This mark-and-sweep is simpler than reference counts and just as safe.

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
  - The font list loads each face as its row scrolls into view. The files are local, so no preview images are needed (§5.6).
- **Service worker** precaches the app shell and bundled assets, so repeat launches don't touch the network.
- **Home's first picture** is preloaded, and its three template previews are ready-made files of 30 to 50 KB (`scripts/shoot-featured.cjs`). Drawing them live would need the canvas code and miss the load budget.
- **Template thumbnails** in the picker are rendered in idle time (`requestIdleCallback`) as their cards come near the screen, and kept in memory.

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
- **Film looks** are coloured once per photo in the image worker and cached. The blend modes drawn over them are slow to repeat on every step of a swipe, so finished frames are kept as bitmaps (§5.7).
- **Pixel ratio:** capped at 2 (§5.3). A canvas pinch moves the stage directly and tells React once, when it ends; hit testing is off meanwhile.

### 7.5 Export

- Slides are rendered one at a time (§6.1). Between slides the app **yields to the browser** (`scheduler.yield()` or `setTimeout(0)`), so the progress bar and Cancel button stay responsive.
- **JPEG encoding off the main thread:** `canvas.toBlob()` already encodes on a background thread in Chrome, so no extra worker is needed. (Changed during M3: a worker hand-off would only add copies.)
- For each slide, only photos that overlap it are decoded (§6.2), at the size that slide needs.
- **The 2048 px preview is used instead of the original when it is already big enough** for the size the photo is drawn at (typical at 1×). Photos that cross into the next slide stay decoded for it instead of being decoded twice.
- **Measured** (`bench/export-bench.cjs`, 20 × 48 MP photos on 10 slides, desktop Chromium as a Pixel 7): export 3.6 s at 2× and 0.9 s at 1×, open 35 ms, import about 450 ms per photo. Still to measure on a real mid-range phone.

### 7.6 Saving

- **Autosave** runs straight after each change (a write started while the page unloads may not finish). During a slider or colour drag it waits for a 1 s pause, but saves **at least every 2 s**. A new project is a draft (`src/storage/drafts.ts`) until its first change. Each save is **only the project JSON**, as a single write. Photo blobs are written once, at import, and never re-saved. Thumbnails live in their own table, so a save never needs a read first.
- A save is also started when the page is hidden. A save started during a hard reload may not finish, so the end of a slider or colour drag, up to about 2 s, can be lost if the app is killed abruptly. Switching apps hides the page first, while it is still alive, so the save completes there.
- IndexedDB writes are batched in one transaction. The editor never waits on a save to respond.
- Backup zip creation runs in a worker (`fflate` supports this).

### 7.7 Measuring

- **Test device:** a real mid-range Android phone, profiled through Chrome DevTools remote debugging (Performance and Memory panels).
- **Bundle budget in CI:** `size-limit` fails the build if a chunk goes over its budget (§7.1).
- **Load budget in CI:** Lighthouse CI on the production build, with mobile throttling.
- **Dev FPS and memory overlay:** a toggle in the editor showing frame time, Konva draw count and `performance.memory`.
- **Timings:** `performance.mark()` / `measure()` around import, project open and export, logged in dev builds.
- **Benchmark fixture:** a 10-slide project with 20 large (48 MP) photos, kept in the repo. A Playwright script times opening and exporting it, so regressions show up.
- **Every milestone ends with a performance check** against §7.1 on the test phone.

---

## 8. Project structure

The README's [Where things are](README.md#where-things-are) lists the folders and what each is for.

---

## 9. Milestones

**Progress:** M0–M8 are done. Every merge to `main` deploys to GitHub Pages.

**Since M8:** the guide, article and "How this app works"; canvas zoom and staying level; 12 new templates and the film look; and a design audit that brought drafts, immediate saving, rename, duplicate, swap, and the current home page and picker.

| # | Milestone | Done when |
|---|---|---|
| **M0** ✅ | Scaffolding | Vite + React + TS + Konva + PWA plugin, deployed to Pages, installed on my Android phone. Route code splitting, `size-limit` and Lighthouse CI set up. |
| **M1** ✅ | Canvas and model | rpx model, large-stage editor with slide guides, a hard-coded 3-slide template rendered. Store with undo built in. Layered stage, viewport culling, dev FPS overlay. |
| **M2** ✅ | Photos and persistence | Fill frames (pan, zoom, rotate with clamping). Photo pipeline in a worker (thumbnail, preview, original). **Autosave** (debounced) to IndexedDB. Backup and restore. |
| **M3** ✅ | Export | Per-slide render at 2× and 1×, download and share, seam test passes, checked on Instagram (still to do by hand). JPEG encoding off the main thread. Benchmark fixture meets the export budget. **First usable version.** |
| **M4** ✅ | Make your own | Freeform mode: black/white/colour background, free photos (move, resize, rotate, crop), shapes, snapping. |
| **M5** ✅ | Text | Text tool, the bundled Google Fonts set (loaded on demand), font picker (names in their own face), wrap-once text. |
| **M6** ✅ | Templates | Hand-write 5 templates in JSON. Picker with filters. "Save as template" (photos become frames). |
| **M7** ✅ | Design refresh: "Studio" | The first visual language (replaced in M8): graphite wall, frosted floating dock and sheets, champagne accent, Instrument Sans and Serif, swipe-to-close sheets, haptics, the export fan-out (since replaced by the preview). Old and new screenshots reviewed side by side. |
| **M8** ✅ | Menus in thumb reach, light and dark | §5.7: the tray (undo, slide indicator, a five-tool dock), menus joined to their tab with no title bars, Font, Style, Colour and More reworked, colours from your photos, Hanken Grotesk, light and dark themes following the phone with a manual switch. A browser check covers reach, tabs, menus and both themes. |
| **M9** | Template editor and full font library | Place frames with snapping. Import/export JSON. Fontsource search with fonts downloaded to IndexedDB on first use. |
| **M10** | Polish | Instagram preview mode, seam warnings, custom gradients and stickers. Grow the library to 15–20 templates. (Photo filters dropped: see the end of §5.7.) |
| **M11** | Extras | Background removal, smart auto-layout. |

Every milestone ends with a performance check against the budgets in §7.1, on the test phone.

---

## 10. Future ideas
- **Background removal** in the browser: `@imgly/background-removal` (WASM/ONNX). No server needed.
- **Smart auto-layout:** given N photos, generate a freeform layout that balances portrait and landscape shots.
- **Face-aware seam warning:** flag faces that a slide boundary cuts through (the browser's FaceDetector API or a small model).
- **Profile-grid preview:** how slide 1 looks in the 3:4 profile grid.

---

## 11. Starter template ideas (originals to design)

These were the first ideas. The library was redone in December 2026 around the photos themselves (16 layouts, four of them on film), with sample photos in the picker (`src/render/samplePhotos.ts`, credits in `templates/samples/README.md` and at the end of the guide).

1. **Film strip:** 3 slides, a run of equal frames with a black border and sprocket-hole stickers.
2. **Hero spill:** 2 slides, one large photo crossing the seam plus 2 small photos on slide 2.
3. **Staggered instant prints:** 4 slides, rotated white-bordered frames placed across each seam.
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
| Share fails after a long render | Drawing starts with the preview; a tap that has aged asks for one more (§5.5) |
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
- [Google Fonts](https://fonts.google.com) · [Fontsource](https://fontsource.org) · [Fontsource API](https://fontsource.org/docs/api/introduction)
