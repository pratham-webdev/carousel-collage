/**
 * Data model. All sizes and positions are in reference pixels (rpx):
 * one slide is always 1080 rpx wide, and x and y use the same unit.
 * See PLAN.md §4.
 */
import type { PhotoLook } from "../photos/looks";

export type Aspect = "4:5" | "3:4" | "1:1" | "9:16";

export type Background =
  | { type: "solid"; color: string }
  | { type: "gradient"; stops: { offset: number; color: string }[]; angle: number }
  | { type: "image"; asset: AssetRef; fit: "cover" | "contain" };

/** A bundled file (in the repo) or a user blob (in IndexedDB). */
export type AssetRef = { kind: "bundled"; path: string } | { kind: "blob"; blobId: string };

/**
 * x and y are the top-left corner of the unrotated box.
 * Rotation (degrees) is applied around the box centre.
 */
export type Box = { x: number; y: number; w: number; h: number; rotation: number };

/** A Google Fonts family, stored by name so templates stay portable. */
export type FontRef = { family: string; weight: number; style: "normal" | "italic" };

export type Border = { width: number; color: string };
export type Shadow = { blur: number; offsetY: number; color: string };
/** A look applied when a photo is drawn. The stored photo never changes. */
export type { PhotoLook };

type Added = {
  /** Yours in a template, so it can be moved there: what you put in, and words of its own that you moved. */
  added?: boolean;
  /** Stays as it is and lets taps through, until it is unlocked in Layers. */
  locked?: boolean;
  /** The group it is in (model/groups.ts). */
  group?: string;
  /** How much of it shows, 0 to 1; all of it when left out. */
  opacity?: number;
};

/** What a photo in a frame or a freeform photo can have drawn on it. */
type Looked = {
  look?: PhotoLook;
  /** The date the photo was taken, stamped in the corner. */
  stamp?: boolean;
  /** Which light leak Sunburn shows: the first when left out. */
  leak?: number;
};

export type PhotoFrameElement = {
  kind: "photoFrame";
  id: string;
  box: Box;
  shape: "rect" | "rounded" | "circle" | "path";
  cornerRadius?: number;
  svgPath?: string;
  /** A named outline, whose svgPath is drawn again when the size changes. */
  outline?: "arch";
  border?: Border;
  shadow?: Shadow;
  /** The colour of the shape this frame was made from. Taking the photo out brings it back. */
  paint?: string;
} & Looked &
  Added;

/**
 * A freeform photo (make-your-own mode). It works like a rectangular frame
 * with its own photo: `fit` says how the photo sits in the box (pan/zoom = crop),
 * so the box can be resized to any shape without stretching the photo.
 */
export type PhotoElement = {
  kind: "photo";
  id: string;
  box: Box;
  blobId: string;
  fit: PhotoFit;
  cornerRadius?: number;
  border?: Border;
  shadow?: Shadow;
  /** When the photo was taken, ms. */
  takenAt?: number;
} & Looked &
  Added;

export type TextElement = {
  kind: "text";
  id: string;
  box: Box;
  text: string;
  font: FontRef;
  size: number;
  color: string;
  align: "left" | "center" | "right";
  letterSpacing?: number;
  lineHeight?: number;
  /** For the photo in its letters, if it has one (in the project's `fills`). The date stamp isn't for text: the letters would cut it. */
} & Omit<Looked, "stamp"> &
  Added;

export type StickerElement = {
  kind: "sticker";
  id: string;
  box: Box;
  asset: AssetRef;
} & Added;

export type ShapeElement = {
  kind: "shape";
  id: string;
  box: Box;
  shape: "rect" | "ellipse" | "line" | "path";
  /** The outline of a "path", in rpx from the box's top-left corner. */
  svgPath?: string;
  fill?: string;
  stroke?: Border;
  /** Corner radius of a "rect". */
  cornerRadius?: number;
  outline?: "arch";
  shadow?: Shadow;
} & Added;

export type Element =
  | PhotoFrameElement
  | PhotoElement
  | TextElement
  | StickerElement
  | ShapeElement;

/** What can show a photo. A frame and a text may have none. */
export type PhotoHolder = PhotoElement | PhotoFrameElement | TextElement;

export const SCHEMA_VERSION = 1 as const;

export type Template = {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  tags: string[];
  /** 1–20 */
  slideCount: number;
  aspect: Aspect;
  background: Background;
  /** Drawn in array order (z-index). */
  elements: Element[];
  /** Saved templates only: the photos kept in them, by frame or text id. A new project starts with them. */
  kept?: Record<string, PhotoFill>;
};

/** How a photo sits inside a frame or photo box. Resolution-independent. */
export type PhotoFit = {
  /** Multiplier on the minimum "cover" scale, ≥ 1. */
  zoom: number;
  /** Photo centre offset from the frame centre, as fractions of the frame size. */
  offsetX: number;
  offsetY: number;
  /** Photo rotation inside the frame, degrees. */
  rotation: number;
};

/** A photo placed in a photo frame or in the letters of a text. */
export type PhotoFill = PhotoFit & {
  blobId: string;
  /** When the photo was taken, ms. */
  takenAt?: number;
};

export type ProjectMode = "template" | "freeform";

export type Project = {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  mode: ProjectMode;
  templateId: string | null;
  /** The project's own copy of the layout. */
  doc: Template;
  /** Photos placed in photo frames and in texts, keyed by element id. */
  fills: Record<string, PhotoFill>;
  /** Edge warnings answered "Keep it" (export/edgeCheck.ts). */
  okEdges?: string[];
  /** Colours picked with + in this project, newest first. */
  colours?: string[];
  /** The template this was last saved as, which saving again can replace. */
  savedTemplateId?: string;
  createdAt: number;
  updatedAt: number;
};
