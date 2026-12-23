/**
 * "film", the first Reel, is in saved carousels, which store only the name, so it
 * must draw the same pixels for ever. A new version of a look gets a new name.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drawLook } from "../canvas/overlays";
import { filmPixels } from "./film";

const sha = async (data: ArrayBufferView<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((v) => v.toString(16).padStart(2, "0")).join("");

/** Noise with bright patches. */
function picture(seed: number, w: number, h: number) {
  let r = seed;
  const random = () => (r = (r * 48271) % 2147483647) % 256;
  return Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => {
    const x = (i >> 2) % w;
    const y = ((i >> 2) / w) | 0;
    const v = random();
    return i % 4 !== 3 && x % 60 > 45 && y % 40 > 28 ? 240 + (v % 16) : v;
  });
}

/** A canvas that writes down everything asked of it. */
function recorder(log: unknown[]) {
  const thing = (name: string): unknown => {
    const set: Record<string | symbol, unknown> = {};
    return new Proxy(set, {
      get: (_, key) => {
        if (key in set) return set[key];
        if (key === "getTransform") return () => ({ a: 1, b: 0 });
        return (...args: unknown[]) => {
          const id = `${name}.${String(key)}`;
          log.push([id, ...args.map((a) => (typeof a === "number" ? Math.round(a * 1000) / 1000 : typeof a === "string" ? a : (a as { id?: string })?.id ?? "?"))]);
          return thing(id);
        };
      },
      set: (_, key, value) => {
        log.push([`${name}.${String(key)}=`, typeof value === "object" ? "object" : value]);
        set[key] = value;
        return true;
      },
    });
  };
  return thing("g") as CanvasRenderingContext2D;
}

describe("Reel as already saved in carousels", () => {
  const w = 193;
  const h = 131;

  it("has the same pixels", async () => {
    expect(await sha(filmPixels(picture(7, w, h), picture(11, w, h), w, h))).toBe("72b8586e9dbff7fd19c5ac2d44b6a2c98768e5ddd704b52725158ccce397ad12");
  });

  describe("and so is what it draws over the frame", () => {
    const drawn: unknown[] = [];
    beforeAll(() => {
      let n = 0;
      vi.stubGlobal("document", {
        createElement: () => {
          const id = `canvas${n++}`;
          return { id, width: 0, height: 0, getContext: () => recorder(drawn) };
        },
      });
      vi.stubGlobal("ImageData", class { constructor(data: Uint8ClampedArray) { drawn.push(["pixels", [...data].reduce((s, v, i) => (Math.imul(s, 31) + v + i) | 0, 0)]); } });
      vi.stubGlobal("DOMMatrix", class { scale(by: number) { return { id: `scale ${Math.round(by * 1000)}` }; } });
      vi.stubGlobal("Path2D", class { id: string; constructor(d: string) { this.id = d; } });
    });
    afterAll(() => vi.unstubAllGlobals());

    it("in the thumbnails", async () => {
      drawLook(recorder(drawn), { look: "film", id: "frame1", photo: "photo1", leak: 1, shape: "rect", w: 900, h: 1200 });
      expect(await sha(new TextEncoder().encode(JSON.stringify(drawn)))).toBe("de6a9ecb053c4ea1a287b2c3efc60f8891a2716c34540e53f43ad6cb60a56ca4");
    });
  });
});
