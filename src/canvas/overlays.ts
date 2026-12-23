/**
 * What a look draws over the frame: grain, dust, light leaks, the projector
 * gate, the film strip's edge and the date stamp. Plain canvas functions in
 * frame coordinates (rpx), shared by the editor, the export and the thumbnails,
 * so it turns with a rotated frame, keeps its size when the photo is zoomed and
 * runs on across a seam.
 */
import { SLIDE_W } from "../model/geometry";
import type { Box, PhotoFrameElement } from "../model/types";
import type { PhotoLook } from "../photos/looks";

type Shape = PhotoFrameElement["shape"];
type Ctx = CanvasRenderingContext2D;

/** Repeatable random numbers in 0–1, so dust stays put and exports match the editor. */
function randomFrom(seed: string) {
  let r = 2166136261;
  for (const c of seed) r = Math.imul(r ^ c.charCodeAt(0), 16777619);
  r = r || 1;
  return () => {
    r ^= r << 13;
    r ^= r >>> 17;
    r ^= r << 5;
    return (r >>> 0) / 4294967296;
  };
}

/** The same, warmed up so that seeds that start alike don't draw alike. */
function seeded(seed: string) {
  const random = randomFrom(seed);
  for (let i = 0; i < 8; i++) random();
  return random;
}

function canvas(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

function fromPixels(data: Uint8ClampedArray<ArrayBuffer>, width: number, height: number) {
  const c = canvas(width, height);
  c.getContext("2d")?.putImageData(new ImageData(data, width, height), 0, 0);
  return c;
}

// ----- Reel: drawn in the editor by FilmOverlay.tsx, here for the thumbnails -----

export const REEL_VIGNETTE = [0, "rgba(0,0,0,0)", 0.5, "rgba(0,0,0,0.02)", 1, "rgba(0,0,0,0.16)"] as const;
export const REEL_DUST = "rgba(255,248,236,0.5)";

const GRAIN_SIZE = 256;
let reelGrain: HTMLCanvasElement | null = null;

/** Reel's tile of grain: light and dark specks with a hint of colour. */
export function reelGrainTile(): HTMLCanvasElement {
  if (reelGrain) return reelGrain;
  const data = new Uint8ClampedArray(GRAIN_SIZE * GRAIN_SIZE * 4);
  const random = randomFrom("grain");
  for (let i = 0; i < data.length; i += 4) {
    const v = random() + random() - 1;
    const tint = (random() - 0.5) * 110;
    const level = v > 0 ? 200 : 55;
    data[i] = level + tint;
    data[i + 1] = level;
    data[i + 2] = level - tint;
    data[i + 3] = Math.abs(v) * 62;
  }
  reelGrain = fromPixels(data, GRAIN_SIZE, GRAIN_SIZE);
  return reelGrain;
}

/** Short hairs and specks as one path, more of them on a bigger frame. */
export function dustPath(seed: string, w: number, h: number): string {
  const random = randomFrom(seed);
  const n = Math.min(24, Math.max(4, Math.round((w * h) / 60000)));
  let d = "";
  for (let i = 0; i < n; i++) {
    const x = random() * w;
    const y = random() * h;
    const angle = random() * Math.PI * 2;
    const length = i % 5 === 0 ? 26 : 4;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(8 * Math.cos(angle)).toFixed(1)} 3 ${(length * Math.cos(angle)).toFixed(1)} ${(length * Math.sin(angle)).toFixed(1)}`;
  }
  return d;
}

// ----- grain for the other looks -----

/**
 * A seamless tile of grain around mid grey. Drawn with the "overlay" blend, which
 * shows it most in the mid tones and not at all in pure black or white. It comes
 * in soft clumps, and each colour has a little grain of its own.
 */
export function grainPixels(): Uint8ClampedArray<ArrayBuffer> {
  const n = GRAIN_SIZE;
  const random = seeded("clumps");
  const field = () => {
    let f = Float32Array.from({ length: n * n }, () => random() - 0.5);
    // Twice with each neighbour, wrapping round: specks become clumps.
    for (let pass = 0; pass < 2; pass++) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const src = f;
        f = src.map((v, i) => {
          const x = i % n;
          const y = (i / n) | 0;
          const before = ((y - dy + n) % n) * n + ((x - dx + n) % n);
          const after = ((y + dy) % n) * n + ((x + dx) % n);
          return (src[before] + 2 * v + src[after]) / 4;
        });
      }
    }
    const spread = Math.sqrt(f.reduce((s, v) => s + v * v, 0) / f.length);
    return f.map((v) => v / spread);
  };
  const shared = field();
  const own = [field(), field(), field()];
  const data = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(128 + 20 * (shared[i] + 0.4 * own[c][i]));
    data[i * 4 + 3] = 255;
  }
  return data;
}

let grain: HTMLCanvasElement | null = null;

/** Device pixels per rpx at this point of the drawing. */
function pixelsPerUnit(g: Ctx) {
  const t = g.getTransform();
  return Math.hypot(t.a, t.b);
}

/**
 * `size` is rpx per speck on a frame 1080 across. A thumbnail, where clumps are
 * smaller than a pixel, shows less of it.
 */
function drawGrain(g: Ctx, w: number, h: number, size: number, strength: number) {
  grain ??= fromPixels(grainPixels(), GRAIN_SIZE, GRAIN_SIZE);
  const scale = (size * Math.min(w, h)) / SLIDE_W;
  const pattern = g.createPattern(grain, "repeat");
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().scale(scale));
  g.save();
  g.globalCompositeOperation = "overlay";
  g.globalAlpha = strength * Math.min(1, pixelsPerUnit(g) * scale * 1.6);
  g.fillStyle = pattern;
  g.fillRect(0, 0, w, h);
  g.restore();
}

// ----- light leaks -----

/** Smooth noise from a random source. */
function noise(random: () => number) {
  const table = Float32Array.from({ length: 64 * 64 }, random);
  const at = (x: number, y: number) => table[(y & 63) * 64 + (x & 63)];
  return (x: number, y: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = (x - i) ** 2 * (3 - 2 * (x - i));
    const v = (y - j) ** 2 * (3 - 2 * (y - j));
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

/**
 * A small map of light let in from one side of the frame. `seed` names the frame
 * and its photo; `leak` picks another: each one changes the shape and the side.
 */
export function leakPixels(seed: string, leak: number | undefined, w: number, h: number) {
  const n = leak ?? 0;
  const first = seeded(`leak:${seed}`);
  const kind = (Math.floor(first() * 3) + n) % 3;
  const side = (Math.floor(first() * 2) + n) % 2;
  const random = seeded(`leak:${seed}:${n}`);
  const smooth = noise(random);
  const s = 200 / Math.max(w, h);
  const width = Math.max(1, Math.round(w * s));
  const height = Math.max(1, Math.round(h * s));
  const data = new Uint8ClampedArray(width * height * 4);
  const long = Math.max(w, h);
  const horizontal = random() < 0.3;
  const centre = 0.15 + random() * 0.7;
  const spread = 0.22 + random() * 0.4;
  const reach = 0.3 + random() * 0.3;
  const stripe = 0.12 + random() * 0.5;
  const bar = 0.07 + random() * 0.06;
  const strength = 0.72 + random() * 0.3;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const u = i / s;
      const v = j / s;
      const along = horizontal ? u / w : v / h;
      let depth = horizontal ? v : u;
      if (side) depth = (horizontal ? h : w) - depth;
      depth /= long;
      const wobble = smooth((u / long) * 5, (v / long) * 5) - 0.5 + (smooth((u / long) * 13 + 9, (v / long) * 13) - 0.5) * 0.45;
      let light: number;
      if (kind === 0) {
        // A soft patch along one edge.
        light = Math.exp(-(((along - centre + wobble * 0.25) / spread) ** 2)) * Math.max(0, 1 - (depth + wobble * 0.22) / reach);
      } else if (kind === 1) {
        // A flare from a corner.
        const a = ((centre > 0.5 ? 1 - along : along) * (horizontal ? w : h)) / long;
        light = Math.max(0, 1 - (Math.hypot(a * 1.1, depth) + wobble * 0.2) / (reach + 0.22));
      } else {
        // Two soft bars down the film, one fainter, over a thin wash at the edge.
        const band = (at: number, wide: number) => Math.exp(-(((depth - at + wobble * 0.022) / wide) ** 2));
        const patchy = 0.25 + 0.75 * smooth(along * 2.2 + 3, 7.5);
        light = (band(stripe * reach, bar) * 0.6 + band(stripe * reach + bar * 2.6, bar * 0.6) * 0.3) * patchy +
          Math.max(0, 1 - (depth + wobble * 0.1) / 0.14) * 0.75;
      }
      light = Math.min(1, light * strength * (0.82 + 0.36 * smooth((u / long) * 3 + 20, (v / long) * 3)));
      light = light * light * (3 - 2 * light);
      // Red first, then orange, white only at the heart of it.
      data.set([light * 400, 250 * light ** 1.9, 235 * light ** 3.6, 255], (j * width + i) * 4);
    }
  }
  return { data, width, height };
}

/** Bitmaps made once per frame, so panning doesn't make them again. */
const made = new Map<string, HTMLCanvasElement>();
function once(key: string, make: () => HTMLCanvasElement) {
  let bitmap = made.get(key);
  if (!bitmap) {
    bitmap = make();
    made.set(key, bitmap);
    if (made.size > 48) made.delete(made.keys().next().value!);
  }
  return bitmap;
}

function drawLeak(g: Ctx, seed: string, leak: number | undefined, w: number, h: number) {
  const map = once(`leak:${seed}:${leak ?? 0}:${w}:${h}`, () => {
    const { data, width, height } = leakPixels(seed, leak, w, h);
    return fromPixels(data, width, height);
  });
  g.save();
  g.globalCompositeOperation = "screen";
  g.imageSmoothingQuality = "high";
  g.drawImage(map, 0, 0, w, h);
  g.restore();
}

// ----- the rest -----

/** A round gradient about the middle of the frame, reaching its corners at 1. */
function radial(g: Ctx, x: number, y: number, radius: number, stops: [number, string][]) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  return gradient;
}

/**
 * A flash lights what is near and falls away behind. The photo can't be relit,
 * so the surroundings darken in an oval the shape of the frame, with no edge to
 * it. "Soft light" deepens the mid tones and leaves bright scenes bright.
 */
function drawFlash(g: Ctx, w: number, h: number) {
  g.save();
  g.translate(w / 2, h * 0.46);
  g.scale(w / 2, h / 2);
  const layer = (blend: GlobalCompositeOperation, radius: number, stops: [number, string][]) => {
    g.globalCompositeOperation = blend;
    g.fillStyle = radial(g, 0, 0, radius, stops);
    g.fillRect(-2, -2, 4, 4);
  };
  layer("screen", 1.1, [[0, "rgb(34,32,27)"], [0.55, "rgb(14,13,11)"], [1, "rgb(0,0,0)"]]);
  layer("soft-light", 1.5, [[0.25, "rgba(8,10,30,0)"], [0.45, "rgba(8,10,30,0.3)"], [0.65, "rgba(8,10,30,0.72)"], [0.95, "rgba(6,8,24,1)"]]);
  layer("multiply", 1.5, [[0.5, "rgb(255,255,255)"], [0.72, "rgb(222,225,234)"], [1, "rgb(150,154,174)"]]);
  g.restore();
}

/** A soft, uneven black aperture with rounded corners, as a projector's gate. */
function gate(seed: string, w: number, h: number) {
  return once(`gate:${seed}:${w}:${h}`, () => {
    const k = Math.min(1, 720 / Math.max(w, h));
    const c = canvas(Math.ceil(w * k), Math.ceil(h * k));
    const g = c.getContext("2d");
    if (!g) return c;
    const random = seeded(`gate:${seed}`);
    const short = Math.min(w, h);
    const m = short * 0.028;
    const off = () => (random() - 0.5) * short * 0.008;
    g.scale(c.width / w, c.height / h);
    g.filter = `blur(${2.5 * k}px)`;
    g.fillStyle = "#0d0806";
    g.beginPath();
    g.rect(-20, -20, w + 40, h + 40);
    g.roundRect(m + off(), m + off(), w - 2 * m + off(), h - 2 * m + off(), short * 0.085);
    g.fill("evenodd");
    return c;
  });
}

function drawMovie(g: Ctx, seed: string, w: number, h: number, framed: boolean) {
  g.save();
  g.fillStyle = radial(g, w / 2, h / 2, Math.hypot(w, h) / 2, [[0, "rgba(20,8,0,0)"], [0.55, "rgba(20,8,0,0.04)"], [1, "rgba(20,8,0,0.4)"]]);
  g.fillRect(0, 0, w, h);
  drawGrain(g, w, h, 1.9, 0.65);
  const random = seeded(`scratch:${seed}`);
  for (let i = 0; i < 3; i++) {
    const x = random() * w;
    g.strokeStyle = i === 1 ? "rgba(20,10,0,0.35)" : "rgba(255,240,215,0.4)";
    g.lineWidth = 1 + random() * 1.6;
    g.beginPath();
    g.moveTo(x, random() * h * 0.3);
    g.bezierCurveTo(x + 4, h * 0.4, x - 5, h * 0.6, x + (random() - 0.5) * 8, h * (0.65 + random() * 0.35));
    g.stroke();
  }
  g.strokeStyle = "rgba(24,14,6,0.6)";
  g.lineWidth = 1.8;
  g.lineCap = "round";
  g.stroke(new Path2D(dustPath(`${seed}:a`, w, h) + dustPath(`${seed}:b`, w, h)));
  if (framed) g.drawImage(gate(seed, w, h), 0, 0, w, h);
  g.restore();
}

/** How deep the strip's black edges are. */
const band = (w: number, h: number) => Math.min(w, h) * 0.1;

/** The edge of a strip of film along the top and bottom: sprocket holes and frame numbers. */
function drawStripEdges(g: Ctx, seed: string, w: number, h: number) {
  const b = band(w, h);
  const hole = b * 0.34;
  const tall = b * 0.44;
  const pitch = b * 0.62;
  const random = seeded(`strip:${seed}`);
  g.save();
  g.fillStyle = "#0f0d0b";
  g.fillRect(0, 0, w, b);
  g.fillRect(0, h - b, w, b);
  g.fillStyle = "#e9e4d8";
  g.beginPath();
  for (let x = random() * pitch - pitch; x < w; x += pitch) {
    g.roundRect(x, b * 0.14, hole, tall, hole * 0.25);
    g.roundRect(x, h - b * 0.14 - tall, hole, tall, hole * 0.25);
  }
  g.fill();
  g.fillStyle = "#e8a23c";
  g.font = `600 ${b * 0.25}px sans-serif`;
  const number = 1 + Math.floor(random() * 30);
  for (let i = 0, x = w * 0.08; x < w; x += b * 4.5, i++) {
    g.fillText(`${number + i}`, x, b * 0.93);
    g.fillText(`▸ ${number + i}A`, x + b * 2.2, h - b * 0.67);
  }
  g.restore();
}

export type LookDrawing = {
  look: PhotoLook;
  /** The element's id: dust, scratches, gate and frame numbers stay with the frame. */
  id: string;
  /** The photo's id: with the element's, it chooses the light leak. */
  photo: string;
  leak?: number;
  shape: Shape;
  w: number;
  h: number;
};

/** Everything a look draws over a frame. Circles and drawn outlines get no gate or strip edges. */
export function drawLook(g: Ctx, { look, id, photo, leak, shape, w, h }: LookDrawing) {
  const framed = shape === "rect" || shape === "rounded";
  if (look === "film") {
    g.save();
    g.fillStyle = radial(g, w / 2, h / 2, Math.hypot(w, h) / 2, [0, 2, 4].map((i) => [REEL_VIGNETTE[i], REEL_VIGNETTE[i + 1]] as [number, string]));
    g.fillRect(0, 0, w, h);
    const pattern = g.createPattern(reelGrainTile(), "repeat");
    if (pattern) {
      g.fillStyle = pattern;
      g.fillRect(0, 0, w, h);
    }
    g.strokeStyle = REEL_DUST;
    g.lineWidth = 1.8;
    g.lineCap = "round";
    g.stroke(new Path2D(dustPath(id, w, h)));
    g.restore();
  } else if (look === "flash") {
    drawFlash(g, w, h);
    drawGrain(g, w, h, 1.3, 0.5);
  } else if (look === "sunburn") {
    drawLeak(g, `${id}:${photo}`, leak, w, h);
    drawGrain(g, w, h, 1.4, 0.65);
  } else if (look === "movie") {
    drawMovie(g, id, w, h, framed);
  } else {
    drawGrain(g, w, h, 1.2, 0.55);
    if (framed) drawStripEdges(g, id, w, h);
  }
}

// ----- the date stamp -----

/** Our own segment digits. */
const SEGMENTS: Record<string, string> = {
  0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg",
};
/** Each segment's ends, on a digit one wide and two tall. */
const ENDS: Record<string, [number, number, number, number]> = {
  a: [0, 0, 1, 0], b: [1, 0, 1, 1], c: [1, 1, 1, 2], d: [0, 2, 1, 2], e: [0, 1, 0, 2], f: [0, 0, 0, 1], g: [0, 1, 1, 1],
};
/** Width taken by a character, in digit widths. */
const advance = (c: string) => (c === " " ? 0.9 : c === "'" ? 0.55 : 1.45);

/** `'26 12 23`: year, month, day. */
export function dateText(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n % 100).padStart(2, "0");
  return `'${two(d.getFullYear())} ${two(d.getMonth() + 1)} ${two(d.getDate())}`;
}

/**
 * Where the stamp goes, in the frame's coordinates: its bottom right corner,
 * or low in the middle of a circle or drawn outline. Where the cut between two
 * slides would go through it, it moves to one side of the cut.
 */
export function stampLayout(box: Box, shape: Shape, look: PhotoLook | undefined, text: string) {
  const { w, h } = box;
  const short = Math.min(w, h);
  const size = Math.max(26, short * 0.036);
  const width = ([...text].reduce((n, c) => n + advance(c), 0) - 0.45) * size * 0.475;
  const framed = shape === "rect" || shape === "rounded";
  const margin = short * 0.06;
  let x = framed ? w - margin - width : (w - width) / 2;
  let y = framed ? h - margin - size - (look === "strip" ? band(w, h) : 0) : h * 0.8 - size;

  const t = (box.rotation * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const pad = size * 0.35; // the glow
  const xs = [x - pad, x + width + pad].flatMap((u) =>
    [y - pad, y + size + pad].map((v) => box.x + w / 2 + (u - w / 2) * cos - (v - h / 2) * sin),
  );
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  const seam = Math.ceil(min / SLIDE_W) * SLIDE_W;
  if (seam < max) {
    // Move left in the frame, or up in one turned on its side: both lead inwards.
    let dx = 0;
    let dy = 0;
    if (Math.abs(cos) >= Math.abs(sin)) dx = (seam - (cos > 0 ? max + 1 : min - 1)) / cos;
    else dy = ((sin > 0 ? min - 1 : max + 1) - seam) / sin;
    if (x + dx >= 0 && y + dy >= 0) {
      x += dx;
      y += dy;
    }
  }
  return { x, y, width, size };
}

export function drawStamp(g: Ctx, text: string, { x, y, size }: { x: number; y: number; size: number }) {
  const unit = size / 2;
  const wide = unit * 0.95;
  g.save();
  g.translate(x, y);
  g.transform(1, 0, -0.1, 1, size * 0.05, 0);
  g.strokeStyle = "#ff9a2e";
  g.shadowColor = "rgba(255,90,0,0.9)";
  g.shadowBlur = size * 0.28 * pixelsPerUnit(g);
  g.lineWidth = size * 0.12;
  g.lineCap = "round";
  let at = 0;
  for (const c of text) {
    g.beginPath();
    if (c === "'") {
      g.moveTo(at + wide * 0.2, 0);
      g.lineTo(at, size * 0.22);
    }
    for (const segment of SEGMENTS[c] ?? "") {
      const [a, b, p, q] = ENDS[segment];
      // Stop a little short of each corner.
      g.moveTo(at + (a + (p - a) * 0.14) * wide, (b + (q - b) * 0.14) * unit);
      g.lineTo(at + (p - (p - a) * 0.14) * wide, (q - (q - b) * 0.14) * unit);
    }
    g.stroke();
    at += advance(c) * wide;
  }
  g.restore();
}
