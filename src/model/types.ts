/**
 * Data model. All sizes and positions are in reference pixels (rpx):
 * one slide is always 1080 rpx wide, and x and y use the same unit.
 * See PLAN.md §4.
 */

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

export type PhotoFrameElement = {
  kind: "photoFrame";
  id: string;
  box: Box;
  shape: "rect" | "rounded" | "circle" | "path";
  cornerRadius?: number;
  svgPath?: string;
  border?: Border;
  shadow?: Shadow;
};

export type PhotoElement = {
  kind: "photo";
  id: string;
  box: Box;
  blobId: string;
  /** Fractions of the source image. */
  crop: { x: number; y: number; w: number; h: number };
  border?: Border;
  shadow?: Shadow;
};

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
};

export type StickerElement = {
  kind: "sticker";
  id: string;
  box: Box;
  asset: AssetRef;
  opacity?: number;
};

export type ShapeElement = {
  kind: "shape";
  id: string;
  box: Box;
  shape: "rect" | "ellipse" | "line";
  fill?: string;
  stroke?: Border;
};

export type Element =
  | PhotoFrameElement
  | PhotoElement
  | TextElement
  | StickerElement
  | ShapeElement;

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
};
