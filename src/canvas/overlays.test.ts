import { afterEach, describe, expect, it, vi } from "vitest";
import { SLIDE_W } from "../model/geometry";
import type { Box } from "../model/types";
import type { PhotoLook } from "../photos/looks";
import { dateText, drawLook, dustPath, grainPixels, leakPixels, scratches, stampLayout } from "./overlays";

const hex = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((v) => v.toString(16).padStart(2, "0")).join("").slice(0, 16);

describe("Reel's dust", () => {
  it("stays where it was", async () => {
    expect(await hex(dustPath("photo1", 700, 942))).toBe("497d4f8acaec2f67");
  });
});

describe("grain", () => {
  const data = grainPixels();
  const at = (x: number, y: number, c: number) => data[(y * 256 + x) * 4 + c];
  /** How alike two series are, 1 being the same. */
  const alike = (a: number[], b: number[]) => {
    const mean = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
    const [ma, mb] = [mean(a), mean(b)];
    const dot = (p: number[], mp: number, q: number[], mq: number) => p.reduce((s, n, i) => s + (n - mp) * (q[i] - mq), 0);
    return dot(a, ma, b, mb) / Math.sqrt(dot(a, ma, a, ma) * dot(b, mb, b, mb));
  };
  const row = (dx: number, c: number) => Array.from({ length: 256 * 256 }, (_, i) => at((i + dx) % 256, i >> 8, c));

  it("centres on mid grey, which the overlay blend leaves alone", () => {
    for (let c = 0; c < 3; c++) expect(Math.abs(row(0, c).reduce((s, n) => s + n, 0) / 65536 - 128)).toBeLessThan(1);
  });

  it("comes in clumps that wrap round the tile, with a little colour of its own", () => {
    expect(alike(row(0, 1), row(1, 1))).toBeGreaterThan(0.4);
    expect(alike(row(0, 1), row(8, 1))).toBeLessThan(0.1);
    const colour = alike(row(0, 0), row(0, 2));
    expect(colour).toBeGreaterThan(0.6);
    expect(colour).toBeLessThan(0.97);
  });
});

describe("light leak", () => {
  const map = (seed: string, leak?: number) => String(leakPixels(seed, leak, 1080, 1350).data);

  it("is the same for the same frame and photo, and different otherwise", () => {
    expect(map("photo1:a")).toBe(map("photo1:a"));
    expect(map("photo1:a")).toBe(map("photo1:a", 0));
    expect(new Set([map("photo1:a"), map("photo1:b"), map("photo2:a")]).size).toBe(3);
  });

  it("changes with each new leak", () => {
    expect(new Set([0, 1, 2, 3].map((n) => map("photo1:a", n))).size).toBe(4);
  });

  it("keeps a small map whatever the frame's size", () => {
    const { width, height } = leakPixels("x", 0, 21600, 1350);
    expect([width, height]).toEqual([200, 13]);
  });
});

describe("date stamp", () => {
  it("reads year, month, day", () => {
    expect(dateText(new Date(2026, 0, 5, 23, 59).getTime())).toBe("'26 01 05");
  });

  type Place = NonNullable<ReturnType<typeof stampLayout>>;
  /** Where the stamp's glow reaches across the canvas. */
  const across = (box: Box, s: Place) => {
    const t = (box.rotation * Math.PI) / 180;
    const pad = s.size * 0.35;
    const xs = [s.x - pad, s.x + s.width + pad].flatMap((u) =>
      [s.y - pad, s.y + s.size + pad].map((v) => box.x + box.w / 2 + (u - box.w / 2) * Math.cos(t) - (v - box.h / 2) * Math.sin(t)),
    );
    return [Math.min(...xs), Math.max(...xs)];
  };
  const cut = ([a, b]: number[]) => (Math.floor(a / SLIDE_W) + 1) * SLIDE_W < b;
  const layout = (box: Box, look?: "strip", shape: "rect" | "circle" = "rect") => stampLayout(box, shape, look, "'26 12 23");

  /** Placed, whole, inside its frame and on one slide. */
  const sound = (box: Box, shape: "rect" | "circle", about: string) => {
    const s = layout(box, undefined, shape)!;
    expect(s, about).not.toBeNull();
    expect(cut(across(box, s)), `${about}: cut`).toBe(false);
    expect(s.x >= 0 && s.y >= 0 && s.x + s.width <= box.w && s.y + s.size <= box.h, `${about}: outside`).toBe(true);
  };

  it("sits in the bottom right corner", () => {
    const box = { x: 0, y: 0, w: 1080, h: 1350, rotation: 0 };
    const s = layout(box)!;
    expect(s.x + s.width).toBeCloseTo(1080 - 64.8, 1);
    expect(s.y + s.size).toBeCloseTo(1350 - 64.8, 1);
  });

  it("keeps clear of a border by its width and 8 more", () => {
    const box = { x: 0, y: 0, w: 1080, h: 1350, rotation: 0 };
    const s = stampLayout(box, "rect", undefined, "'26 12 23", undefined, 40)!;
    expect(s.x + s.width).toBeCloseTo(1080 - 64.8 - 48, 1);
    expect(s.y + s.size).toBeCloseTo(1350 - 64.8 - 48, 1);
    expect(s.size).toBe(layout(box)!.size);
    for (const shape of ["rect", "circle"] as const) {
      const small = stampLayout({ x: 0, y: 0, w: 360, h: 360, rotation: 0 }, shape, undefined, "'26 12 23", undefined, 60)!;
      expect(Math.min(small.x, small.y, 360 - small.x - small.width, 360 - small.y - small.size), shape).toBeGreaterThanOrEqual(68);
    }
  });

  it("is never split by the cut between slides, turned frames included", () => {
    for (const rotation of [0, -10, 10, 90, -90, 180, 45]) {
      for (let x = 0; x < SLIDE_W; x += 20) sound({ x, y: 0, w: 900, h: 900, rotation }, "rect", `rotation ${rotation} at ${x}`);
    }
  });

  it("goes past the cut, or gets smaller, in a narrow frame or a circle", () => {
    sound({ x: 943, y: 0, w: 283, h: 276, rotation: 0 }, "rect", "the reviewer's frame");
    for (const shape of ["rect", "circle"] as const) {
      for (const [w, h] of [[220, 220], [283, 276], [360, 900], [700, 500]]) {
        for (const rotation of [0, 6, -17, 90, 180]) {
          for (let x = SLIDE_W - Math.max(w, h); x < SLIDE_W; x += 7) {
            sound({ x, y: 0, w, h, rotation }, shape, `${shape} ${w}×${h} turned ${rotation} at ${x}`);
          }
        }
      }
    }
  });

  it("stays whole in a frame across several cuts", () => {
    for (let x = 0; x < SLIDE_W; x += 13) {
      for (const rotation of [0, -17]) sound({ x, y: 0, w: 2600, h: 900, rotation }, "rect", `wide at ${x}`);
    }
  });

  it("fits a narrow frame, and is left off one too small to read it in", () => {
    for (const w of [100, 110, 120, 134, 148, 160]) {
      const s = layout({ x: 0, y: 0, w, h: w, rotation: 0 });
      if (!s) continue;
      expect(s.size).toBeGreaterThanOrEqual(18);
      expect(s.x, `${w} wide`).toBeGreaterThanOrEqual(0);
      expect(s.x + s.width, `${w} wide`).toBeLessThanOrEqual(w);
    }
    expect(layout({ x: 0, y: 0, w: 134, h: 134, rotation: 0 })).not.toBeNull();
    expect(layout({ x: 0, y: 0, w: 90, h: 400, rotation: 0 })).toBeNull();
    expect(layout({ x: 0, y: 0, w: 400, h: 30, rotation: 0 })).toBeNull();
  });

  it("stays clear of the strip's edge", () => {
    const box = { x: 200, y: 0, w: 900, h: 900, rotation: 0 };
    expect(layout(box, "strip")!.y).toBeLessThan(layout(box)!.y - 80);
  });

  it("is near the lower edge of a circle or drawn outline, inside it", () => {
    const box = { x: 0, y: 0, w: 900, h: 900, rotation: 0 };
    const round = layout(box, undefined, "circle")!;
    expect(round.y + round.size).toBeGreaterThan(900 * 0.88);
    for (const x of [round.x, round.x + round.width]) expect(Math.hypot(x - 450, round.y + round.size - 450)).toBeLessThan(450);
    // A diamond: narrow at the foot, so the stamp sits as low as it fits.
    const diamond = (x: number, y: number) => Math.abs(x - 450) + Math.abs(y - 450) <= 450;
    const s = stampLayout(box, "path", undefined, "'26 12 23", diamond)!;
    expect(diamond(s.x, s.y + s.size) && diamond(s.x + s.width, s.y + s.size)).toBe(true);
    expect(s.y).toBeGreaterThan(450);
    expect(diamond(s.x, s.y + s.size + s.size)).toBe(false);
  });
});

describe("Home movie's scratches", () => {
  const at = (seed: string) => scratches(seed, 1080, 1350);

  it("run somewhere else on another photo", () => {
    expect(at("a:one")).toEqual(at("a:one"));
    expect(at("a:one")).not.toEqual(at("a:two"));
  });

  it("are broken and waver, not ruled lines", () => {
    for (const { pieces } of at("a:one")) {
      const gaps = pieces.filter((p, i) => i > 0 && p[1] > pieces[i - 1][3] + 1);
      expect(gaps.length).toBeGreaterThan(2);
      const xs = pieces.map((p) => p[0]);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(3);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(30);
    }
  });
});

describe("light leak's strength", () => {
  it("never reaches full, so a sky keeps its detail under it", () => {
    for (const seed of ["a:1", "b:2", "c:3", "d:4", "e:5"]) {
      for (const leak of [0, 1, 2]) {
        const { data } = leakPixels(seed, leak, 1080, 1350);
        // Screened onto a light grey, 200 of 255, two levels stay apart.
        const screen = (v: number, light: number) => v + light - (v * light) / 255;
        let top = 0;
        for (let i = 0; i < data.length; i += 4) top = Math.max(top, data[i]);
        expect(screen(230, top) - screen(200, top)).toBeGreaterThan(4);
      }
    }
  });

  it("has soft, wide edges", () => {
    let steepest = 0;
    for (const seed of ["a:1", "b:2", "c:3", "d:4", "e:5"]) {
      for (const leak of [0, 1, 2]) {
        const { data, width, height } = leakPixels(seed, leak, 1080, 1350);
        for (let j = 0; j < height; j++) for (let i = 1; i < width; i++) {
          steepest = Math.max(steepest, Math.abs(data[(j * width + i) * 4] - data[(j * width + i - 1) * 4]));
        }
      }
    }
    // Neighbours on the 200px map.
    expect(steepest).toBeLessThan(12);
  });
});

describe("the date stamp", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** What a look does, in order: each blend it sets, and the stamp. */
  const order = (look: PhotoLook) => {
    const done: string[] = [];
    const context = (): CanvasRenderingContext2D => new Proxy({} as Record<string | symbol, unknown>, {
      get: (set, key) => set[key] ?? (key === "getTransform" ? () => ({ a: 1, b: 0 }) : () => context()),
      set: (set, key, value) => {
        if (key === "globalCompositeOperation") done.push(value as string);
        set[key] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: context }) });
    vi.stubGlobal("ImageData", class {});
    vi.stubGlobal("DOMMatrix", class { scale() { return this; } });
    vi.stubGlobal("Path2D", class {});
    drawLook(context(), { look, id: "a", photo: "b", shape: "rect", w: 900, h: 1200, stamp: () => done.push("stamp") });
    return done;
  };

  it.each(["reel", "flash2", "sunburn2", "movie2"] as const)("%s burns it in under the grain", (look) => {
    const done = order(look);
    expect(done.filter((d) => d === "stamp")).toHaveLength(1);
    // Grain is what is drawn with "overlay".
    expect(done.indexOf("stamp")).toBeLessThan(done.indexOf("overlay"));
  });
});
