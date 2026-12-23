/**
 * Saved carousels store only a look's name, so these names must draw the same
 * pixels for ever. The hashes were made from the code before the colour tables.
 * A new version of a look gets a new name instead.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drawLook } from "../canvas/overlays";
import { filmPixels } from "./film";
import { lookPixels, type GradedLook } from "./grade";

const sha = async (data: ArrayBufferView<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((v) => v.toString(16).padStart(2, "0")).join("");

/** Noise with bright patches, so halation has something to spread. */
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

describe("looks already saved in carousels", () => {
  const w = 193;
  const h = 131;

  it("Reel is as it was", async () => {
    expect(await sha(filmPixels(picture(7, w, h), picture(11, w, h), w, h))).toBe("72b8586e9dbff7fd19c5ac2d44b6a2c98768e5ddd704b52725158ccce397ad12");
  });

  it.each([
    ["flash", "e31e2205ce61a18a87ec6563f0a038a035e43d8a543bcb62457d43be9f875590"],
    ["sunburn", "3bd77b2f80b35f10abbace98415fc5be6c9b710a1e2542cfa93254f2f1c831cd"],
    ["movie", "9e2e3990de265dc6994ce660171436856a17dda59920ececd485adfcf9e50e49"],
    ["strip", "15d5f34de210da0c780182386f9f32d849a9a0f2c834d0037da8ae8a9aa0b5bc"],
  ] satisfies [GradedLook, string][])("%s is as it was", async (look, hash) => {
    expect(await sha(lookPixels(picture(7, w, h), picture(11, w, h), w, h, look))).toBe(hash);
  });

  describe("and so is what they draw over the frame", () => {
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

    it.each([
      ["film", "de6a9ecb053c4ea1a287b2c3efc60f8891a2716c34540e53f43ad6cb60a56ca4"],
      ["flash", "ddfc5ff604b7e910941769a9dd315395d24337339254972b58dae4f4742eed1f"],
      ["sunburn", "915935eb60e855895fa7cd8d371137acf6a07028f665a6be0ac2d4d33afa75cf"],
      ["movie", "d19cfe9d70141c6f3bacd714b48fe8b24dad805ae6a21b0b2ab33c5d752a7c72"],
      ["strip", "c39b96a9e818494cada34182f33fb7c00aec5d41a334ee823596733ea0f8ccba"],
    ] as const)("%s", async (look, hash) => {
      drawn.length = 0;
      drawLook(recorder(drawn), { look, id: "frame1", photo: "photo1", leak: 1, shape: "rect", w: 900, h: 1200 });
      expect(await sha(new TextEncoder().encode(JSON.stringify(drawn)))).toBe(hash);
    });
  });
});
