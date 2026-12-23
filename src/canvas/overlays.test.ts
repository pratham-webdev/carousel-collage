import { describe, expect, it } from "vitest";
import { SLIDE_W } from "../model/geometry";
import type { Box } from "../model/types";
import { dateText, dustPath, grainPixels, leakPixels, stampLayout } from "./overlays";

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

  /** Where the stamp's glow reaches across the canvas. */
  const across = (box: Box, s: ReturnType<typeof stampLayout>) => {
    const t = (box.rotation * Math.PI) / 180;
    const pad = s.size * 0.35;
    const xs = [s.x - pad, s.x + s.width + pad].flatMap((u) =>
      [s.y - pad, s.y + s.size + pad].map((v) => box.x + box.w / 2 + (u - box.w / 2) * Math.cos(t) - (v - box.h / 2) * Math.sin(t)),
    );
    return [Math.min(...xs), Math.max(...xs)];
  };
  const cut = ([a, b]: number[]) => Math.ceil(a / SLIDE_W) * SLIDE_W < b;
  const layout = (box: Box, look?: "strip", shape: "rect" | "circle" = "rect") => stampLayout(box, shape, look, "'26 12 23");

  it("sits in the bottom right corner", () => {
    const box = { x: 0, y: 0, w: 1080, h: 1350, rotation: 0 };
    const s = layout(box);
    expect(s.x + s.width).toBeCloseTo(1080 - 64.8, 1);
    expect(s.y + s.size).toBeCloseTo(1350 - 64.8, 1);
  });

  it("is never split by the cut between slides, turned frames included", () => {
    for (const rotation of [0, -10, 10, 90, -90, 180, 45]) {
      for (let x = 0; x < SLIDE_W; x += 20) {
        const box = { x, y: 0, w: 900, h: 900, rotation };
        expect(cut(across(box, layout(box))), `rotation ${rotation} at ${x}`).toBe(false);
      }
    }
  });

  it("stays inside the frame, clear of the strip's edge and a circle's corner", () => {
    const box = { x: 200, y: 0, w: 900, h: 900, rotation: 0 };
    expect(layout(box, "strip").y).toBeLessThan(layout(box).y - 80);
    const round = layout(box, undefined, "circle");
    expect(Math.hypot(round.x + round.width - 450, round.y + round.size - 450)).toBeLessThan(450);
  });
});
