import { describe, expect, it } from "vitest";
import { imageSize, stripWebp } from "./imageBytes";
import { bytes, chunk, jpeg, vp8, vp8l, vp8x, webp } from "./testImages";

describe("a picture's size, read from its header", () => {
  it("reads each kind of WebP and JPEG", () => {
    expect(imageSize(webp(vp8(640, 480)))).toEqual({ type: "image/webp", width: 640, height: 480 });
    expect(imageSize(webp(vp8l(2048, 1365)))).toEqual({ type: "image/webp", width: 2048, height: 1365 });
    expect(imageSize(webp(vp8x(300, 200), vp8(300, 200)))).toEqual({ type: "image/webp", width: 300, height: 200 });
    expect(imageSize(jpeg(1200, 900))).toEqual({ type: "image/jpeg", width: 1200, height: 900 });
  });

  it("says nothing for anything else", () => {
    const bad = [
      bytes(""), bytes("RIFF"), bytes("GIF89a......"), bytes("\x89PNG\r\n\x1a\n"), webp(), webp(vp8x(10, 10)),
      // A small header in front of a huge picture, two pictures, and an animation.
      webp(vp8x(10, 10), vp8(16000, 16000)), webp(vp8(10, 10), vp8(10, 10)), webp(vp8x(10, 10, 0x02), vp8(10, 10)),
      webp(vp8x(10, 10), chunk("ANMF", bytes("x"))), webp(vp8(10, 10)).slice(0, 18), jpeg(10, 10).slice(0, 8),
      bytes("\xff\xd8\xff\xd9"), jpeg(0, 10),
    ];
    for (const b of bad) expect(imageSize(b)).toBeNull();
  });
});

describe("what goes out with a kept photo", () => {
  it("is the picture alone: no place, date, colour profile or unknown part", () => {
    const hidden = ["EXIF", "XMP ", "ICCP", "junk"].map((name) => chunk(name, bytes("GPS 51.5N 2024:03:09 secret")));
    const file = webp(vp8x(10, 10, 0x2c), hidden[2], vp8(10, 10), hidden[0], hidden[1], hidden[3]);
    const clean = stripWebp(file)!;
    const text = new TextDecoder("latin1").decode(clean);
    expect(text).not.toMatch(/GPS|secret|EXIF|XMP|ICCP|junk/);
    expect(imageSize(clean)).toEqual({ type: "image/webp", width: 10, height: 10 });
    expect(clean[20]).toBe(0); // the flags that said those parts were there
  });

  it("leaves a plain one as it is, and won't guess at another kind", () => {
    const plain = webp(vp8(10, 10));
    expect(stripWebp(plain)).toEqual(plain);
    expect(stripWebp(jpeg(10, 10))).toBeNull();
    expect(stripWebp(bytes("nonsense"))).toBeNull();
  });
});
