/**
 * What the "How this app works" page draws: one overview and six flows, each a
 * slide on one wide canvas. `flows.test.ts` checks that every arrow has two
 * ends and every file named here still exists.
 */

/** Where a part keeps its data, shown by colour. */
export type PartKind = "code" | "memory" | "stored" | "outside";

export type PartId =
  | "home" | "newProject" | "templates" | "editor" | "tray" | "canvas" | "scene" | "store" | "undo"
  | "import" | "worker" | "cache" | "photos" | "projects" | "thumbs" | "db"
  | "autosave" | "thumbnail" | "sheet" | "exporter" | "renderer" | "backup" | "zip" | "phone";

export type Part = {
  name: string;
  /** A few words under the name. */
  sub: string;
  kind: PartKind;
  /** Shown when the part is tapped. */
  about: string;
  /** Source files, from the repository root. */
  files: string[];
};

/** Column 0 is left, 1 is right; rows go down from 0 to 3. */
export type Cell = readonly [col: 0 | 1, row: 0 | 1 | 2 | 3];

export type Arrow = {
  from: PartId;
  to: PartId;
  label: string;
  /** Data goes both ways. */
  both?: boolean;
};

export type Flow = {
  id: "overview" | "start" | "photo" | "edit" | "save" | "export" | "backup";
  /** One word, for the dock. */
  tab: string;
  title: string;
  note: string;
  /** Arrows are numbered when they happen in order. */
  ordered: boolean;
  cells: Partial<Record<PartId, Cell>>;
  arrows: Arrow[];
};

export const KIND_NAMES: Record<PartKind, string> = {
  code: "Code",
  memory: "In memory",
  stored: "Saved on the phone",
  outside: "Leaves the app",
};

export const PARTS: Record<PartId, Part> = {
  home: {
    name: "Home", sub: "Projects, templates", kind: "code",
    about: "Lists recent projects and starts new ones. It is the only screen in the first download; every other screen loads when you open it.",
    files: ["src/app/HomePage.tsx", "src/app/featured.ts", "src/app/TemplatesPage.tsx", "src/app/App.tsx"],
  },
  newProject: {
    name: "New project", sub: "Copies the layout", kind: "code",
    about: "Makes a full copy of the template, or an empty canvas for Make your own. It is saved at your first change, so just looking leaves nothing behind. Changing a template later never touches projects made from it.",
    files: ["src/app/NewProjectPage.tsx", "src/app/MakePage.tsx", "src/storage/drafts.ts", "src/storage/projects.ts"],
  },
  templates: {
    name: "Templates", sub: "Built in, and yours", kind: "stored",
    about: "12 layouts ship with the app as JSON files. Ones you save go in IndexedDB, with every photo turned back into an empty frame.",
    files: ["src/templates.ts", "src/storage/templates.ts"],
  },
  editor: {
    name: "Editor screen", sub: "Loads and picks", kind: "code",
    about: "Opens the project, brings older versions up to date, and owns the photo picker. Files are imported one at a time to keep memory low.",
    files: ["src/editor/EditorPage.tsx", "src/model/migrate.ts"],
  },
  tray: {
    name: "Tray and menus", sub: "Style, colour, crop", kind: "code",
    about: "Undo, the tools and every menu, all within thumb reach. A slider updates the canvas as it moves, but the whole drag counts as one edit.",
    files: ["src/editor/ActionBar.tsx", "src/editor/DropUp.tsx", "src/editor/liveEdit.ts"],
  },
  canvas: {
    name: "Canvas", sub: "Drag, pinch, crop", kind: "code",
    about: "A Konva stage the size of the screen. Panning moves the scene underneath it, and anything off screen isn't drawn.",
    files: ["src/canvas/EditorStage.tsx", "src/canvas/viewport.ts", "src/canvas/snapping.ts"],
  },
  scene: {
    name: "Scene", sub: "Draws each part", kind: "code",
    about: "The components that draw photos, text and shapes. The editor and the export share them, so a slide comes out looking like the canvas.",
    files: ["src/canvas/SceneContent.tsx", "src/canvas/ElementNode.tsx", "src/canvas/PhotoFrameNode.tsx"],
  },
  store: {
    name: "Editor store", sub: "Layout, photo ids", kind: "memory",
    about: "The open project, in Zustand. It holds where things are and which photo goes where, never the photos themselves.",
    files: ["src/store/editorStore.ts"],
  },
  undo: {
    name: "Undo history", sub: "Last 100 steps", kind: "memory",
    about: "Earlier versions of the layout. Selections and open menus aren't recorded, so undo only ever changes the work.",
    files: ["src/store/editorStore.ts", "src/editor/liveEdit.ts"],
  },
  import: {
    name: "Photo import", sub: "One at a time", kind: "code",
    about: "Sends each file to the worker, stores the result and hands back an id. HEIC photos are converted first, with a converter that loads only when it's needed.",
    files: ["src/photos/importPhoto.ts"],
  },
  worker: {
    name: "Image worker", sub: "Off the main thread", kind: "code",
    about: "Decodes the original, turns it the right way up and makes a 2048 px preview and a 256 px thumbnail, without freezing the editor.",
    files: ["src/workers/image.worker.ts", "src/photos/imageWorker.ts"],
  },
  cache: {
    name: "Preview cache", sub: "Ready to draw", kind: "memory",
    about: "Decoded previews, so the canvas never waits on a file. Past 256 MB, photos no longer in the project are freed, oldest first.",
    files: ["src/photos/photoCache.ts", "src/canvas/PhotoSource.tsx"],
  },
  photos: {
    name: "Photos", sub: "IndexedDB", kind: "stored",
    about: "The untouched original, the preview and the thumbnail. After import, only export and backup read the original.",
    files: ["src/storage/db.ts"],
  },
  projects: {
    name: "Projects", sub: "IndexedDB", kind: "stored",
    about: "Each project's layout and photo ids. A save is a single write, so it can finish even as the page closes.",
    files: ["src/storage/projects.ts", "src/storage/db.ts"],
  },
  thumbs: {
    name: "Card pictures", sub: "IndexedDB", kind: "stored",
    about: "A small JPEG strip for each project, kept apart from the project so saving stays quick.",
    files: ["src/storage/db.ts"],
  },
  db: {
    name: "IndexedDB", sub: "Projects and photos", kind: "stored",
    about: "The browser's own database, through Dexie. Everything you make stays in it, on this device.",
    files: ["src/storage/db.ts", "src/storage/projects.ts"],
  },
  autosave: {
    name: "Autosave", sub: "Watches the store", kind: "code",
    about: "Saves straight after each change. While you drag a slider or a colour it waits for a pause, but never longer than two seconds.",
    files: ["src/editor/useAutosave.ts"],
  },
  thumbnail: {
    name: "Thumbnail", sub: "First 6 slides", kind: "code",
    about: "Draws the start of the carousel as one strip, from the previews already in memory.",
    files: ["src/render/thumbnail.ts", "src/render/renderSlide.tsx"],
  },
  sheet: {
    name: "Export preview", sub: "Swipe, then share or save", kind: "code",
    about: "Shows the post as it will swipe and starts drawing the slides at once, 2160 px wide or 1080 px. Android only opens the share sheet right after a tap, so a tap that had to wait too long is asked for again.",
    files: ["src/export/ExportScreen.tsx"],
  },
  exporter: {
    name: "Slide exporter", sub: "One slide at a time", kind: "code",
    about: "Decodes only the photos on the current slide, at the size it needs. A photo that crosses the seam is kept for the next slide.",
    files: ["src/export/exportSlides.ts"],
  },
  renderer: {
    name: "Slide renderer", sub: "Off-screen canvas", kind: "code",
    about: "Draws the whole scene shifted along by one slide, so neighbouring slides line up exactly at the seam.",
    files: ["src/render/renderSlide.tsx"],
  },
  backup: {
    name: "Backup", sub: "Loads when tapped", kind: "code",
    about: "Packs everything into one file, or puts it back. A restore keeps the other projects already on the phone.",
    files: ["src/storage/backup.ts"],
  },
  zip: {
    name: "One .zip file", sub: "In Downloads", kind: "outside",
    about: "Projects, your templates and full-size photos. Nothing is uploaded: where the file goes next is up to you.",
    files: ["src/storage/backup.ts", "src/lib/download.ts"],
  },
  phone: {
    name: "Your phone", sub: "Share or download", kind: "outside",
    about: "JPEGs go to the Android share sheet, or to Downloads one by one or as a zip.",
    files: ["src/lib/download.ts", "src/export/zipFiles.ts"],
  },
};

export const FLOWS: Flow[] = [
  {
    id: "overview", tab: "Overview", title: "How this app works", ordered: false,
    note: "The main parts and what passes between them. Tap one to see what it does.",
    cells: {
      home: [0, 0], editor: [1, 0], import: [0, 1], store: [1, 1],
      db: [0, 2], autosave: [1, 2], sheet: [0, 3], phone: [1, 3],
    },
    arrows: [
      { from: "home", to: "editor", label: "opens a project" },
      { from: "editor", to: "store", label: "edits in, redraws out", both: true },
      { from: "import", to: "store", label: "photo id" },
      { from: "import", to: "db", label: "original and two copies" },
      { from: "store", to: "autosave", label: "changes" },
      { from: "autosave", to: "db", label: "each change" },
      { from: "db", to: "sheet", label: "full-size photos" },
      { from: "sheet", to: "phone", label: "JPEGs" },
    ],
  },
  {
    id: "start", tab: "Start", title: "Start a project", ordered: true,
    note: "Every project is a copy, so the template never changes.",
    cells: { home: [0, 0], newProject: [0, 1], templates: [1, 1], projects: [0, 2], editor: [1, 2], store: [1, 3], canvas: [0, 3] },
    arrows: [
      { from: "home", to: "newProject", label: "a template or a blank canvas" },
      { from: "templates", to: "newProject", label: "layout" },
      { from: "newProject", to: "projects", label: "saved at first change" },
      { from: "projects", to: "editor", label: "opened by id" },
      { from: "editor", to: "store", label: "loads it, undo empty" },
      { from: "store", to: "canvas", label: "what to draw" },
    ],
  },
  {
    id: "photo", tab: "Photo", title: "Add a photo", ordered: true,
    note: "The full-size original is put away. You edit with a lighter copy.",
    cells: { editor: [1, 0], store: [0, 0], import: [1, 1], worker: [0, 1], photos: [1, 2], cache: [0, 2], canvas: [0, 3] },
    arrows: [
      { from: "editor", to: "import", label: "picked files" },
      { from: "import", to: "worker", label: "original in, copies out", both: true },
      { from: "import", to: "photos", label: "all three" },
      { from: "import", to: "cache", label: "decoded preview" },
      { from: "editor", to: "store", label: "photo id" },
      { from: "cache", to: "canvas", label: "picture to draw" },
    ],
  },
  {
    id: "edit", tab: "Edit", title: "Edit and undo", ordered: false,
    note: "However long the drag, it's one undo step.",
    cells: { tray: [0, 0], store: [0, 1], canvas: [1, 1], undo: [0, 2] },
    arrows: [
      { from: "tray", to: "store", label: "values, live as a slider moves" },
      { from: "canvas", to: "store", label: "position on release", both: true },
      { from: "store", to: "undo", label: "one step per gesture; undo puts it back", both: true },
    ],
  },
  {
    id: "save", tab: "Save", title: "Autosave", ordered: true,
    note: "Only the layout is written. Photos were stored when you added them.",
    cells: { store: [0, 0], autosave: [1, 0], projects: [1, 1], thumbnail: [0, 1], thumbs: [0, 2], home: [1, 2] },
    arrows: [
      { from: "store", to: "autosave", label: "something changed" },
      { from: "autosave", to: "projects", label: "each change" },
      { from: "autosave", to: "thumbnail", label: "at most every 5 s" },
      { from: "thumbnail", to: "thumbs", label: "small JPEG strip" },
      { from: "projects", to: "home", label: "recent list" },
      { from: "thumbs", to: "home", label: "pictures" },
    ],
  },
  {
    id: "export", tab: "Export", title: "Export the slides", ordered: true,
    note: "Slides are drawn one at a time, by the same code as the canvas.",
    cells: { photos: [1, 0], sheet: [0, 1], exporter: [1, 1], phone: [0, 2], renderer: [1, 2], scene: [1, 3] },
    arrows: [
      { from: "sheet", to: "exporter", label: "start; progress back", both: true },
      { from: "photos", to: "exporter", label: "this slide's photos" },
      { from: "exporter", to: "renderer", label: "slide in, pixels out", both: true },
      { from: "scene", to: "renderer", label: "how to draw it" },
      { from: "sheet", to: "phone", label: "finished JPEGs" },
    ],
  },
  {
    id: "backup", tab: "Backup", title: "Back up and restore", ordered: false,
    note: "Nothing is uploaded. Clearing Chrome's data deletes your projects, so keep a copy.",
    cells: { home: [0, 0], backup: [0, 1], db: [1, 1], zip: [0, 2] },
    arrows: [
      { from: "home", to: "backup", label: "Back up or Restore" },
      { from: "backup", to: "db", label: "reads all, or puts back", both: true },
      { from: "backup", to: "zip", label: "saves it, or reads it back", both: true },
    ],
  },
];
