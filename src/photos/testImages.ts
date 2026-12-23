/** The smallest pictures that have a header, for tests of what reads one. */
export const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const le = (v: number, n: number) => Uint8Array.from({ length: n }, (_, i) => (v / 2 ** (8 * i)) & 255);

export const chunk = (name: string, body: Uint8Array) => join(bytes(name), le(body.length, 4), body, new Uint8Array(body.length % 2));
export const webp = (...chunks: Uint8Array[]) => {
  const body = join(bytes("WEBP"), ...chunks);
  return join(bytes("RIFF"), le(body.length, 4), body);
};
export const vp8 = (w: number, h: number) => chunk("VP8 ", join(bytes("\0\0\0\x9d\x01\x2a"), le(w, 2), le(h, 2), new Uint8Array(4)));
export const vp8l = (w: number, h: number) => chunk("VP8L", join(bytes("\x2f"), le(w - 1 + (h - 1) * 16384, 4), new Uint8Array(3)));
export const vp8x = (w: number, h: number, flags = 0) => chunk("VP8X", join(Uint8Array.of(flags, 0, 0, 0), le(w - 1, 3), le(h - 1, 3)));
export const jpeg = (w: number, h: number) =>
  join(
    bytes("\xff\xd8\xff\xe0\0\x04JF"),
    bytes("\xff\xc0\0\x0b\x08"),
    Uint8Array.of(h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0),
    bytes("\xff\xda\0\x02\xff\xd9"),
  );
