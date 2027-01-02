/**
 * One saved template as a file, to send to someone else. It is JSON in a .txt,
 * a kind the share sheet takes.
 *
 * Going out it carries the layout, the words and the kept photos, and nothing
 * else: no ids of ours, no dates, only the picture in each photo file.
 *
 * Coming in it is treated as hostile. It is rebuilt field by field from what is
 * allowed here, with every number bounded; a picture's size is read before it is
 * decoded; and nothing is stored until `addTemplate`.
 */
import { findFamily } from "../fonts/loadFonts";
import { slug } from "../lib/slug";
import { MAX_SLIDES, MIN_SLIDES } from "../model/geometry";
import { clampFill, fillPlacement } from "../model/photoFit";
import type { Aspect, Background, Box, Element, PhotoFill, Template } from "../model/types";
import { SCHEMA_VERSION } from "../model/types";
import { imageSize, stripWebp } from "../photos/imageBytes";
import { isPhotoLook } from "../photos/looks";
import { archPath } from "../model/shapes";
import { db } from "./db";
import { newId } from "./projects";
import { saveUserTemplate, USER_TEMPLATE_PREFIX } from "./templates";

const FORMAT = "carousel-collage-template";
/** The newest this app reads. A file says 2 only when it needs it: a photo in a text, which an older app would call damaged. */
const VERSION = 2;
/** Checked before the file is read. */
export const FILE_LIMIT = 25 * 1024 * 1024;
/** The long edge of the copies the app keeps, so of any photo it sends. */
const MAX_EDGE = 2048;
/** All the photos together, decoded: about 400 MB. */
const MAX_PIXELS = 100_000_000;
// For the whole template, so that no file can hold up the phone that opens it. The same
// going out, so that a file that is sent always opens.
const MAX_ELEMENTS = 200;
const MAX_TEXT = 20_000;
/** Outlines drawn by hand, in path characters. A shadow under one costs about ten times as much. */
const MAX_PATHS = 24_000;
const SHADOWED_PATH = 10;
const MAX_SHADOWS = 50;
const MAX_BLUR = 100;
/** Borders and strokes; the app's own are 24 at most. */
const MAX_BORDER = 50;
/** Kept photos with a film look. */
const MAX_LOOKS = 50;
/** Text, outlines, looks and area, each as a share of its limit, together: one picture draws them all. */
const MAX_LOAD = 2;
/** All the boxes together, in square rpx: about two hundred full slides. */
const MAX_AREA = 3e8;
const MAX_NAME = 80;

const MESSAGES = {
  other: "This isn't a template file.",
  newer: "Made by a newer version of the app.",
  damaged: "This file is damaged.",
  big: "This file is too big.",
};

/** Which limit for the whole template was passed. */
export type TooMuch = "items" | "text" | "outlines" | "shadows" | "area" | "looks" | "all";

export class TemplateFileError extends Error {
  constructor(readonly why: keyof typeof MESSAGES, readonly what?: TooMuch) {
    super(MESSAGES[why]);
  }
}

const damaged = (): never => {
  throw new TemplateFileError("damaged");
};

// ----- the allow-list -----

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Raw) : damaged());
const num = (v: unknown, min: number, max: number): number => (typeof v === "number" && v >= min && v <= max ? v : damaged());
const whole = (v: unknown, min: number, max: number) => (Number.isInteger(num(v, min, max)) ? (v as number) : damaged());
const str = (v: unknown, max: number): string => (typeof v === "string" && v.length <= max ? v : damaged());
const oneOf = <T>(v: unknown, list: readonly T[]): T => (list.includes(v as T) ? (v as T) : damaged());
/** The field, checked, when it is there. */
const may = <K extends string, T>(key: K, v: unknown, read: (v: unknown) => T) =>
  (v === undefined ? {} : { [key]: read(v) }) as { [P in K]?: T };

const COLOUR = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(\d|\d?\.\d+)\s*)?\)|transparent)$/i;
const colour = (v: unknown) => (COLOUR.test(str(v, 40)) ? (v as string) : damaged());
/** Path letters and plain numbers: no exponents, no endless runs of digits. */
const path = (v: unknown) => {
  const d = str(v, FILE_LIMIT);
  return /^[MLHVCSQTAZmlhvcsqtaz0-9.,+\- \n]*$/.test(d) && !/\d{13}/.test(d) ? d : damaged();
};

const box = (v: unknown): Box => {
  const b = obj(v);
  return { x: num(b.x, -100_000, 100_000), y: num(b.y, -100_000, 100_000), w: num(b.w, 0, 25_000), h: num(b.h, 0, 25_000), rotation: num(b.rotation, -36_000, 36_000) };
};
const border = (v: unknown) => {
  const b = obj(v);
  return { width: num(b.width, 0, MAX_BORDER), color: colour(b.color) };
};
const shadow = (v: unknown) => {
  const s = obj(v);
  return { blur: num(s.blur, 0, MAX_BLUR), offsetY: num(s.offsetY, -500, 500), color: colour(s.color) };
};
const radius = (v: unknown) => num(v, 0, 25_000);

/** The parts a shape and a frame share. */
function outlined(e: Raw, at: Box) {
  // An arch is drawn from its box, so it costs nothing, whatever the file says.
  const arch = e.outline === "arch" && e.svgPath !== undefined;
  return {
    ...may("cornerRadius", e.cornerRadius, radius),
    ...may("svgPath", arch ? archPath(at.w, at.h) : e.svgPath, path),
    ...may("outline", e.outline, (v) => oneOf(v, ["arch"] as const)),
    ...may("shadow", e.shadow, shadow),
  };
}

function looks(e: Raw) {
  // A look this version doesn't have is a newer one's.
  if (e.look !== undefined && !isPhotoLook(e.look)) throw new TemplateFileError("newer");
  return { ...(isPhotoLook(e.look) && { look: e.look }), ...may("leak", e.leak, (l) => whole(l, 0, 1_000_000)) };
}

function element(v: unknown): Element {
  const e = obj(v);
  const id = str(e.id, 100);
  const at = { id, box: box(e.box), ...may("opacity", e.opacity, (o) => num(o, 0, 1)) };
  switch (e.kind) {
    case "photoFrame": {
      const shape = oneOf(e.shape, ["rect", "rounded", "circle", "path"] as const);
      if (shape === "path" && e.svgPath === undefined) damaged();
      return {
        kind: "photoFrame", ...at, shape, ...outlined(e, at.box),
        ...may("border", e.border, border),
        ...looks(e),
        ...may("stamp", e.stamp, (s) => oneOf(s, [true, false])),
      };
    }
    case "text": {
      const f = obj(e.font);
      const family = findFamily(str(f.family, 60)) ?? damaged();
      return {
        kind: "text", ...at,
        text: str(e.text, FILE_LIMIT),
        font: { family: family.family, weight: num(f.weight, 100, 1000), style: oneOf(f.style, ["normal", "italic"] as const) },
        size: num(e.size, 1, 5000),
        color: colour(e.color),
        align: oneOf(e.align, ["left", "center", "right"] as const),
        ...may("letterSpacing", e.letterSpacing, (s) => num(s, -500, 4000)),
        ...may("lineHeight", e.lineHeight, (h) => num(h, 0.1, 5)),
        ...looks(e),
      };
    }
    case "shape": {
      const shape = oneOf(e.shape, ["rect", "ellipse", "line", "path"] as const);
      if (shape === "path" && e.svgPath === undefined) damaged();
      return { kind: "shape", ...at, shape, ...outlined(e, at.box), ...may("fill", e.fill, colour), ...may("stroke", e.stroke, border) };
    }
    default:
      return damaged();
  }
}

function background(v: unknown): Background {
  const b = obj(v);
  if (b.type === "solid") return { type: "solid", color: colour(b.color) };
  if (b.type !== "gradient" || !Array.isArray(b.stops) || b.stops.length < 2 || b.stops.length > 10) return damaged();
  const stops = b.stops.map((s) => ({ offset: num(obj(s).offset, 0, 1), color: colour(obj(s).color) }));
  return { type: "gradient", angle: num(b.angle, -36_000, 36_000), stops };
}

const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g;
const nameOf = (v: unknown) => (typeof v === "string" ? v.replace(UNPRINTABLE, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NAME).replace(/[\ud800-\udbff]$/, "") : "") || "My template";

type Layout = Pick<Template, "name" | "slideCount" | "aspect" | "background" | "elements"> & {
  /** By frame or text id; `blobId` is the file's name for the photo, or ours before sending. */
  kept: Map<string, PhotoFill>;
};

const tooMuch = (what: TooMuch): never => {
  throw new TemplateFileError("big", what);
};

/** What costs the phone that draws it: none of it may add up to more than it can bear. */
function weigh(elements: Element[], kept: Map<string, PhotoFill>) {
  let text = 0;
  let paths = 0;
  let shadows = 0;
  let area = 0;
  let looks = 0;
  for (const e of elements) {
    if (e.kind === "text") {
      text += e.text.length;
      // Cutting letters out of a photo costs about as much as a look.
      if (kept.has(e.id)) looks++;
    }
    else if (e.kind === "shape" || e.kind === "photoFrame") {
      if (e.outline !== "arch") paths += (e.svgPath?.length ?? 0) * (e.shadow ? SHADOWED_PATH : 1);
      if (e.shadow) shadows++;
      if (e.kind === "photoFrame" && e.look && kept.has(e.id)) looks++;
    }
    area += e.box.w * e.box.h;
  }
  if (text > MAX_TEXT) tooMuch("text");
  if (paths > MAX_PATHS) tooMuch("outlines");
  if (shadows > MAX_SHADOWS) tooMuch("shadows");
  if (area > MAX_AREA) tooMuch("area");
  if (looks > MAX_LOOKS) tooMuch("looks");
  if (text / MAX_TEXT + paths / MAX_PATHS + looks / MAX_LOOKS + area / MAX_AREA > MAX_LOAD) tooMuch("all");
}

function layout(v: unknown): Layout {
  const t = obj(v);
  if (!Array.isArray(t.elements)) damaged();
  if ((t.elements as unknown[]).length > MAX_ELEMENTS) tooMuch("items");
  const elements = (t.elements as unknown[]).map(element);
  const byId = new Map(elements.map((e) => [e.id, e]));
  if (byId.size !== elements.length) damaged();
  const kept = new Map<string, PhotoFill>();
  for (const [id, raw] of t.kept === undefined ? [] : Object.entries(obj(t.kept))) {
    if (!["photoFrame", "text"].includes(byId.get(id)?.kind ?? "")) damaged();
    const f = obj(raw);
    kept.set(id, {
      blobId: str(f.blobId, 100),
      zoom: num(f.zoom, 0.01, 100),
      offsetX: num(f.offsetX, -100, 100),
      offsetY: num(f.offsetY, -100, 100),
      rotation: num(f.rotation, -36_000, 36_000),
    });
  }
  weigh(elements, kept);
  return {
    name: nameOf(t.name),
    slideCount: whole(t.slideCount, MIN_SLIDES, MAX_SLIDES),
    aspect: oneOf<Aspect>(t.aspect, ["4:5", "3:4", "1:1", "9:16"]),
    background: background(t.background),
    elements,
    kept,
  };
}

// ----- sending -----

/** What a file made from this template would carry besides its layout. */
export function goesAlong(t: Template) {
  const kept = Object.entries(t.kept ?? {});
  return {
    photos: new Set(kept.map(([, f]) => f.blobId)).size,
    texts: t.elements.filter((e) => e.kind === "text" && e.text.trim()).length,
    /** A date stamp on a kept photo can't go: the date stays here. */
    stamps: t.elements.some((e) => e.kind === "photoFrame" && !!e.stamp && !!t.kept?.[e.id]),
  };
}

/** A photo as JPEG, drawn afresh: for the rare browser whose kept copy isn't a WebP. */
async function redrawn(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
}

async function pictureOnly(photo: Blob): Promise<Uint8Array> {
  const clean = stripWebp(new Uint8Array(await photo.arrayBuffer()));
  return clean ?? new Uint8Array(await (await redrawn(photo).catch(damaged)).arrayBuffer());
}

function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

type Size = { width: number; height: number };

/** A picture's size, from its header: one that is too big for the other phone is refused. */
function checkedSize(bytes: Uint8Array) {
  const size = imageSize(bytes) ?? damaged();
  if (Math.max(size.width, size.height) > MAX_EDGE) throw new TemplateFileError("big");
  return size;
}

/** Whether a frame shows only part of its photo. The file holds all of it. */
function isCropped(el: Element, fill: PhotoFill, { width, height }: Size): boolean {
  const { w, h } = el.box;
  if (el.kind === "text" || (el.kind === "photoFrame" && (el.shape === "circle" || el.shape === "path"))) return true;
  const { scale } = fillPlacement(clampFill(fill, w, h, width, height), w, h, width, height);
  return (w * h) / (width * height * scale * scale) < 0.99;
}

/**
 * The template as a file to send, and whether a photo in it has parts cropped off.
 * `photoOf` gives the copy of a photo the editor uses.
 */
export async function makeTemplateFile(t: Template, photoOf: (blobId: string) => Promise<Blob | undefined>): Promise<{ file: File; cropped: boolean }> {
  const { kept, ...own } = layout(t);
  const names = new Map<string, string>();
  const photos: Record<string, { data: string }> = {};
  const sizes = new Map<string, Size>();
  let size = 0;
  let pixels = 0;
  for (const fill of kept.values()) {
    if (names.has(fill.blobId)) continue;
    const photo = (await photoOf(fill.blobId)) ?? damaged();
    const name = `p${names.size + 1}`;
    names.set(fill.blobId, name);
    const picture = await pictureOnly(photo);
    const dims = checkedSize(picture);
    pixels += dims.width * dims.height;
    if (pixels > MAX_PIXELS) throw new TemplateFileError("big");
    sizes.set(fill.blobId, dims);
    photos[name] = { data: base64(picture) };
    size += photos[name].data.length;
    if (size > FILE_LIMIT) throw new TemplateFileError("big");
  }
  const elements = own.elements.map((e) => {
    if (e.kind !== "photoFrame" || !kept.has(e.id)) return e;
    const { stamp: _, ...rest } = e;
    return rest;
  });
  const template = {
    ...own,
    elements,
    ...(kept.size && { kept: Object.fromEntries([...kept].map(([id, f]) => [id, { ...f, blobId: names.get(f.blobId)! }])) }),
  };
  const file = new File([JSON.stringify({ format: FORMAT, version: own.elements.some((e) => e.kind === "text" && kept.has(e.id)) ? VERSION : 1, template, photos })], `${slug(own.name)}-template.txt`, { type: "text/plain" });
  if (file.size > FILE_LIMIT) throw new TemplateFileError("big");
  const cropped = own.elements.some((e) => kept.has(e.id) && isCropped(e, kept.get(e.id)!, sizes.get(kept.get(e.id)!.blobId)!));
  return { file, cropped };
}

// ----- opening -----

export type MadePhoto = { width: number; height: number; preview: Blob; thumb: Blob };
export type ReadTemplate = { template: Template; photos: Map<string, MadePhoto> };

function parse(text: string): Raw {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    // One of ours that was cut short, or something else altogether.
    throw new TemplateFileError(text.slice(0, 200).includes(FORMAT) ? "damaged" : "other");
  }
  if (typeof json !== "object" || json === null || (json as Raw).format !== FORMAT) throw new TemplateFileError("other");
  const version = (json as Raw).version;
  if (typeof version === "number" && version > VERSION) throw new TemplateFileError("newer");
  if (version !== 1 && version !== VERSION) damaged();
  return json as Raw;
}

function pictureBytes(data: unknown): { bytes: Uint8Array<ArrayBuffer>; type: string; pixels: number } {
  if (typeof data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return damaged();
  let binary: string;
  try {
    binary = atob(data);
  } catch {
    return damaged();
  }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const size = checkedSize(bytes);
  return { bytes, type: size.type, pixels: size.width * size.height };
}

/**
 * Read a file someone sent. `process` decodes a picture and draws it afresh
 * with its small copy (the image worker). Nothing is stored.
 */
export async function readTemplateFile(file: Blob, process: (photo: Blob) => Promise<MadePhoto>): Promise<ReadTemplate> {
  if (file.size > FILE_LIMIT) throw new TemplateFileError("big");
  const json = parse(await file.text());
  const { kept, ...own } = layout(json.template);
  const inFile = new Map(kept.size ? Object.entries(obj(json.photos)) : []);

  // Every size is checked before any picture is decoded.
  const pictures = new Map<string, ReturnType<typeof pictureBytes>>();
  let pixels = 0;
  for (const { blobId } of kept.values()) {
    if (pictures.has(blobId)) continue;
    const picture = pictureBytes(obj(inFile.get(blobId)).data);
    pixels += picture.pixels;
    if (pixels > MAX_PIXELS) throw new TemplateFileError("big");
    pictures.set(blobId, picture);
  }

  const photos = new Map<string, MadePhoto>();
  const ours = new Map<string, string>();
  for (const [name, { bytes, type }] of pictures) {
    const made = await process(new Blob([bytes], { type })).catch(damaged);
    if (Math.max(made.width, made.height) > MAX_EDGE) throw new TemplateFileError("big");
    const id = newId();
    ours.set(name, id);
    photos.set(id, made);
  }

  const ids = new Map(own.elements.map((e) => [e.id, newId()]));
  const template: Template = {
    schemaVersion: SCHEMA_VERSION,
    id: USER_TEMPLATE_PREFIX + newId(),
    ...own,
    tags: ["mine", `${own.slideCount}-slide`],
    elements: own.elements.map((e) => ({ ...e, id: ids.get(e.id)! })),
    ...(kept.size && { kept: Object.fromEntries([...kept].map(([id, f]) => [ids.get(id)!, { ...f, blobId: ours.get(f.blobId)! }])) }),
  };
  return { template, photos };
}

/** Keep what was read: the template and its photos, both or neither. Twice adds it once. */
export async function addTemplate({ template, photos }: ReadTemplate): Promise<void> {
  await db.transaction("rw", db.templates, db.photos, async () => {
    if (await db.templates.get(template.id)) return;
    const createdAt = Date.now();
    await db.photos.bulkPut(
      [...photos].map(([id, { preview, thumb, width, height }]) => ({ id, original: preview, preview, thumb, width, height, createdAt })),
    );
    await saveUserTemplate(template);
  });
}
