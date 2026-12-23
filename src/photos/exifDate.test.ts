import { describe, expect, it } from "vitest";
import { exifDate, takenAt } from "./exifDate";

/** A minimal JPEG whose EXIF block holds one date tag in the Exif directory. */
function jpeg(date: string, { little = true, tag = 0x9003 } = {}): Uint8Array {
  const tiff = new DataView(new ArrayBuffer(64));
  const u16 = (at: number, v: number) => tiff.setUint16(at, v, little);
  const u32 = (at: number, v: number) => tiff.setUint32(at, v, little);
  u16(0, little ? 0x4949 : 0x4d4d);
  u16(2, 42);
  u32(4, 8);
  u16(8, 1); // IFD0: the pointer to the Exif directory
  u16(10, 0x8769); u16(12, 4); u32(14, 1); u32(18, 26);
  u16(26, 1); // Exif directory: the date
  u16(28, tag); u16(30, 2); u32(32, 20); u32(36, 44);
  for (let i = 0; i < 19; i++) tiff.setUint8(44 + i, date.charCodeAt(i) || 0);
  const body = [...new TextEncoder().encode("Exif\0\0"), ...new Uint8Array(tiff.buffer)];
  const length = body.length + 2;
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xe1, length >> 8, length & 255, ...body, 0xff, 0xd9]);
}

const local = (y: number, m: number, d: number, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime();

describe("EXIF capture date", () => {
  it("reads it, whichever way round the numbers are", () => {
    for (const little of [true, false]) {
      expect(exifDate(jpeg("2024:03:09 18:20:05", { little }))).toBe(local(2024, 3, 9, 18, 20, 5));
    }
    expect(exifDate(jpeg("2024:03:09 18:20:05", { tag: 0x9004 }))).toBe(local(2024, 3, 9, 18, 20, 5));
  });

  it("gives nothing for a date that isn't one", () => {
    for (const bad of ["0000:00:00 00:00:00", "2024:13:01 00:00:00", "2024:02:31 00:00:00", "soon", ""]) {
      expect(exifDate(jpeg(bad))).toBeUndefined();
    }
  });

  it("never reads past the end of a damaged file", () => {
    const good = jpeg("2024:03:09 18:20:05");
    for (let n = 0; n < good.length; n++) expect(() => exifDate(good.slice(0, n))).not.toThrow();
    let r = 1;
    const random = () => (r = (r * 48271) % 2147483647);
    for (let n = 0; n < 3000; n++) {
      const bytes = good.slice();
      for (let k = 0; k < 4; k++) bytes[random() % bytes.length] = random() % 256;
      expect(() => exifDate(bytes)).not.toThrow();
    }
    expect(exifDate(new TextEncoder().encode("not a photo"))).toBeUndefined();
  });

  it("falls back to the file's date, then to now", async () => {
    const withDate = new File([jpeg("2024:03:09 18:20:05") as BlobPart], "a.jpg", { lastModified: 5000 });
    expect(await takenAt(withDate)).toBe(local(2024, 3, 9, 18, 20, 5));
    expect(await takenAt(new File(["x"], "a.png", { lastModified: 5000 }))).toBe(5000);
    const before = Date.now();
    expect(await takenAt(new Blob(["x"]))).toBeGreaterThanOrEqual(before);
  });
});
