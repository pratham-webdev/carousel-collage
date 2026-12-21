import { describe, expect, it } from "vitest";
import { clampFill, coverScale, fillPlacement, newFill } from "./photoFit";

/** True if all four frame corners are inside the placed photo (with tolerance). */
function covers(fill: ReturnType<typeof newFill>, fw: number, fh: number, iw: number, ih: number) {
  const p = fillPlacement(fill, fw, fh, iw, ih);
  const t = (p.rotation * Math.PI) / 180;
  const a = (iw * p.scale) / 2 + 1e-6;
  const b = (ih * p.scale) / 2 + 1e-6;
  return [
    [0, 0], [fw, 0], [fw, fh], [0, fh],
  ].every(([x, y]) => {
    const dx = x - p.x;
    const dy = y - p.y;
    const u = dx * Math.cos(t) + dy * Math.sin(t);
    const v = -dx * Math.sin(t) + dy * Math.cos(t);
    return Math.abs(u) <= a && Math.abs(v) <= b;
  });
}

describe("coverScale", () => {
  it("covers a frame with an unrotated photo", () => {
    expect(coverScale(100, 100, 400, 200, 0)).toBeCloseTo(0.5); // height-limited
    expect(coverScale(200, 100, 100, 100, 0)).toBeCloseTo(2); // width-limited
  });

  it("matches the plan's rotated formula", () => {
    const s = coverScale(100, 50, 300, 200, 30);
    const c = Math.cos(Math.PI / 6);
    const sn = Math.sin(Math.PI / 6);
    expect(s).toBeCloseTo(Math.max((100 * c + 50 * sn) / 300, (100 * sn + 50 * c) / 200));
  });
});

describe("clampFill", () => {
  it("leaves a centred fill unchanged", () => {
    const f = newFill("x");
    expect(clampFill(f, 100, 100, 400, 300)).toBe(f);
  });

  it("clamps zoom to at least 1", () => {
    expect(clampFill({ ...newFill("x"), zoom: 0.3 }, 100, 100, 400, 300).zoom).toBe(1);
  });

  it("stops the photo being dragged past the frame edge", () => {
    const f = clampFill({ ...newFill("x"), offsetX: 5, offsetY: -5 }, 100, 100, 400, 200);
    expect(covers(f, 100, 100, 400, 200)).toBe(true);
    // 400×200 at scale 0.5 is 200×100: 50 px of slack horizontally, none vertically.
    expect(f.offsetX).toBeCloseTo(0.5);
    expect(f.offsetY).toBeCloseTo(0);
  });

  it("keeps covering for rotated, zoomed and offset photos", () => {
    const failures: string[] = [];
    for (const rotation of [-37, -12, 0, 8, 45, 90, 133]) {
      for (const zoom of [1, 1.3, 2.5]) {
        for (const [ox, oy] of [[0, 0], [0.9, 0.2], [-2, 3], [0.3, -0.8]]) {
          const f = clampFill({ blobId: "x", zoom, rotation, offsetX: ox, offsetY: oy }, 300, 180, 4000, 3000);
          if (!covers(f, 300, 180, 4000, 3000)) failures.push(`rot ${rotation} zoom ${zoom} off ${ox},${oy}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("does not depend on the image resolution, only its shape", () => {
    const f = { blobId: "x", zoom: 1.7, rotation: 12, offsetX: 0.4, offsetY: -0.3 };
    const preview = clampFill(f, 500, 400, 2048, 1536);
    const original = clampFill(f, 500, 400, 8064, 6048);
    expect(preview.offsetX).toBeCloseTo(original.offsetX, 5);
    expect(preview.offsetY).toBeCloseTo(original.offsetY, 5);
  });
});
