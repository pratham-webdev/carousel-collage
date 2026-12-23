/**
 * What a picture file says about itself, read without decoding it. A template
 * file is untrusted, and a few hundred bytes can decode to a gigabyte, so its
 * size is checked first. Every read is checked against the end of the file.
 */
export type ImageSize = { type: "image/webp" | "image/jpeg"; width: number; height: number };

const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const le = (b: Uint8Array, at: number, n: number) => {
  let v = 0;
  for (let i = n - 1; i >= 0; i--) v = v * 256 + b[at + i];
  return v;
};

type Chunk = { name: string; at: number; size: number };

/** The parts of a WebP, or null when the file is not a whole one. */
function webpChunks(b: Uint8Array): Chunk[] | null {
  if (b.length < 12 || text(b, 0, 4) !== "RIFF" || text(b, 8, 4) !== "WEBP") return null;
  const chunks: Chunk[] = [];
  for (let at = 12; at < b.length; ) {
    if (at + 8 > b.length) return null;
    const size = le(b, at + 4, 4);
    if (at + 8 + size > b.length) return null;
    chunks.push({ name: text(b, at, 4), at, size });
    at += 8 + size + (size % 2);
  }
  return chunks;
}

/** The size of a WebP's one still picture. The header in front of it must agree. */
function webpSize(b: Uint8Array): ImageSize | null {
  let canvas: [number, number] | undefined;
  const pictures: [number, number][] = [];
  const chunks = webpChunks(b);
  if (!chunks) return null;
  for (const { name, at, size } of chunks) {
    const d = at + 8;
    if (name === "ANIM" || name === "ANMF") return null;
    if (name === "VP8X") {
      if (size < 10 || b[d] & 0x02) return null;
      canvas = [le(b, d + 4, 3) + 1, le(b, d + 7, 3) + 1];
    } else if (name === "VP8 ") {
      if (size < 10 || text(b, d + 3, 3) !== "\x9d\x01\x2a") return null;
      pictures.push([le(b, d + 6, 2) & 0x3fff, le(b, d + 8, 2) & 0x3fff]);
    } else if (name === "VP8L") {
      if (size < 5 || b[d] !== 0x2f) return null;
      const bits = le(b, d + 1, 4);
      pictures.push([(bits % 16384) + 1, (Math.floor(bits / 16384) % 16384) + 1]);
    }
  }
  if (pictures.length !== 1) return null;
  const [width, height] = pictures[0];
  if (canvas && (canvas[0] !== width || canvas[1] !== height)) return null;
  return width && height ? { type: "image/webp", width, height } : null;
}

function jpegSize(b: Uint8Array): ImageSize | null {
  let found: ImageSize | null = null;
  for (let at = 2; at + 4 <= b.length; ) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    // The picture itself starts: what was read by now is what will be decoded.
    if (marker === 0xda) return found;
    const length = b[at + 2] * 256 + b[at + 3];
    if (length < 2 || at + 2 + length > b.length) return null;
    // Start of frame: C0 to CF, except the three that are tables.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (found || length < 7) return null;
      const height = b[at + 5] * 256 + b[at + 6];
      const width = b[at + 7] * 256 + b[at + 8];
      if (!width || !height) return null;
      found = { type: "image/jpeg", width, height };
    }
    at += 2 + length;
  }
  return null;
}

export function imageSize(b: Uint8Array): ImageSize | null {
  return b[0] === 0xff && b[1] === 0xd8 ? jpegSize(b) : webpSize(b);
}

/** The parts that are the picture itself. Anything else can carry a place, a date or words. */
const PICTURE = new Set(["VP8X", "VP8 ", "VP8L", "ALPH"]);

/** A WebP with only its picture, byte for byte, or null when it isn't a WebP. */
export function stripWebp(b: Uint8Array): Uint8Array | null {
  const chunks = webpChunks(b);
  if (!chunks) return null;
  const kept = chunks.filter((c) => PICTURE.has(c.name)).map((c) => b.slice(c.at, c.at + 8 + c.size + (c.size % 2)));
  const length = kept.reduce((n, c) => n + c.length, 12);
  const out = new Uint8Array(length);
  out.set(b.subarray(0, 12));
  new DataView(out.buffer).setUint32(4, length - 8, true);
  let at = 12;
  for (const part of kept) {
    out.set(part, at);
    // Only "has see-through parts" stays true of what is left.
    if (text(part, 0, 4) === "VP8X") out[at + 8] &= 0x10;
    at += part.length;
  }
  return out;
}
